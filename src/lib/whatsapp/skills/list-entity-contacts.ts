import { can } from '@/lib/roles'
import { isModuleActive } from '@/lib/modules'
import { assertEntityAccess } from '@/lib/entities'
import { appPath } from '@/lib/app-url'
import { prisma } from '@/lib/prisma'
import { buildEntityDetailTabHref } from '@/lib/entity-detail-tabs'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import { resolveEntityForActor } from '@/lib/whatsapp/resolve-entity'
import type { AnalyzeResult, WhatsAppSkill } from './types'

function formatEntityLabel(e: { name: string; code: string | null }) {
  return e.code ? `${e.name}（${e.code}）` : e.name
}

function formatContactLine(
  index: number,
  row: {
    roleLabel: string | null
    note: string | null
    customer: {
      name: string
      companyName: string | null
      title: string | null
      phone: string | null
      email: string | null
    }
  }
) {
  const c = row.customer
  const titleBits = [c.title, row.roleLabel].filter(Boolean)
  const head = titleBits.length
    ? `${c.name}（${titleBits.join(' · ')}）`
    : c.name
  const detail: string[] = []
  if (c.companyName) detail.push(c.companyName)
  if (c.phone) detail.push(c.phone)
  if (c.email) detail.push(c.email)
  if (row.note) detail.push(`備註：${row.note}`)
  return detail.length
    ? `${index}. ${head}\n   ${detail.join(' · ')}`
    : `${index}. ${head}`
}

export const listEntityContactsSkill: WhatsAppSkill = {
  intent: 'list_entity_contacts',
  pillar: 'pull',
  capability: 'viewEntities',
  label: '實體通訊錄',
  shortCodes: ['P10'],
  requiresConfirm: false,
  helpText: [
    '【實體通訊錄】短代號 P10。例：',
    '· P10 ABC公司',
    '· 實體通訊錄 ABC',
    '· 查ABC公司聯絡人',
    '',
    '用實體名稱／短碼搜尋（需有權限）；回覆掛在該實體下的聯絡人摘要＋網頁連結。',
  ].join('\n'),

  async prepare(actor, analysis: AnalyzeResult) {
    if (!can(actor, 'viewEntities')) {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: '你的帳號無權查閱實體通訊錄。',
      }
    }
    if (!(await isModuleActive('entities'))) {
      return {
        ok: false,
        kind: 'unsupported',
        replyText: '實體板塊未開通，暫無法查實體通訊錄。',
      }
    }

    const entityQuery = String(
      analysis.fields.entityQuery ||
        analysis.fields.entityName ||
        analysis.fields.entity ||
        analysis.fields.entityCode ||
        ''
    ).trim()

    if (!entityQuery) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: [
          '明白，你想睇【實體通訊錄】。',
          '請回覆實體名稱或短碼，例如：',
          '· P10 ABC公司',
          '· 實體通訊錄 甲公司',
          '',
          '也可用自然句：「查ABC公司聯絡人」。',
        ].join('\n'),
      }
    }

    const resolved = await resolveEntityForActor(actor, entityQuery)
    if (resolved.kind === 'none') {
      return {
        ok: false,
        kind: 'need_info',
        replyText: `找不到你有權限的實體「${entityQuery}」。可改用短碼，或到網頁「實體」確認名稱。`,
      }
    }
    if (resolved.kind === 'many') {
      return {
        ok: false,
        kind: 'need_info',
        replyText: [
          `找到多個實體，請回更完整名稱／短碼（或 P10 + 名稱）：`,
          ...resolved.entities.map((e) => `· ${formatEntityLabel(e)}`),
        ].join('\n'),
      }
    }

    const entity = resolved.entity
    try {
      await assertEntityAccess(actor, entity.id, 'VIEW')
    } catch {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: `無權限查閱實體「${formatEntityLabel(entity)}」。`,
      }
    }

    const nameFilter = String(analysis.fields.contactQuery || '').trim()
    const rows = await prisma.entityContact.findMany({
      where: {
        entityId: entity.id,
        ...(nameFilter
          ? {
              OR: [
                { customer: { name: { contains: nameFilter, mode: 'insensitive' } } },
                {
                  customer: {
                    companyName: { contains: nameFilter, mode: 'insensitive' },
                  },
                },
                { roleLabel: { contains: nameFilter, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        customer: {
          select: {
            name: true,
            companyName: true,
            title: true,
            phone: true,
            email: true,
          },
        },
      },
    })

    const label = formatEntityLabel(entity)
    const webPath = buildEntityDetailTabHref(entity.id, 'contacts')

    if (!rows.length) {
      return {
        ok: true,
        immediate: true,
        replyText: truncateWhatsAppText(
          [
            `【實體通訊錄】${label}`,
            nameFilter
              ? `沒有符合「${nameFilter}」的聯絡人。`
              : '目前尚未掛入聯絡人。',
            '',
            `網頁：${appPath(webPath)}`,
          ].join('\n')
        ),
      }
    }

    const lines = [
      `【實體通訊錄】${label} · 共 ${rows.length} 位（最多顯示 30）`,
      nameFilter ? `篩選：${nameFilter}` : '',
      '',
      ...rows.map((row, i) => formatContactLine(i + 1, row)),
      '',
      `網頁：${appPath(webPath)}`,
    ].filter((x) => x !== '')

    return {
      ok: true,
      immediate: true,
      replyText: truncateWhatsAppText(lines.join('\n')),
    }
  },

  async execute() {
    return { ok: false, replyText: '實體通訊錄查詢無需確認。' }
  },
}
