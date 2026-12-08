import { can, canViewProjectReceivables } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'
import { appPath } from '@/lib/app-url'
import { buildPaymentNoticeDocument } from '@/lib/payment-notice'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import type { AnalyzeResult, WhatsAppSkill } from './types'

async function resolveProject(raw: string) {
  const q = raw.trim()
  if (!q) return null

  const byCode = await prisma.project.findFirst({
    where: { code: { equals: q, mode: 'insensitive' } },
    include: {
      customer: { select: { name: true, companyName: true } },
      receivables: { orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] },
    },
  })
  if (byCode) return byCode

  const matches = await prisma.project.findMany({
    where: {
      OR: [
        { code: { contains: q, mode: 'insensitive' } },
        { title: { contains: q, mode: 'insensitive' } },
      ],
    },
    include: {
      customer: { select: { name: true, companyName: true } },
      receivables: { orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] },
    },
    take: 5,
  })
  if (matches.length === 1) return matches[0]
  return matches
}

export const paymentNoticeSkill: WhatsAppSkill = {
  intent: 'payment_notice',
  pillar: 'pull',
  capability: 'viewReceivables',
  label: '付款通知／PDF 連結',
  requiresConfirm: false,
  helpText: [
    '【付款通知】例：',
    '· 付款通知 P-2026-001',
    '· 生成付款通知 項目編號 XXX',
    '· payment notice ABC',
    '',
    '回覆逾期／未到期摘要，並附網頁連結（開啟後可下載 PDF）。',
    'WhatsApp Gateway 目前只送文字，PDF 需用連結開啟。',
  ].join('\n'),

  async prepare(actor, analysis: AnalyzeResult) {
    if (!can(actor, 'viewReceivables') && !can(actor, 'viewFinance')) {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: '你的帳號無權產生付款通知（需要財務員／管理員，或業務員且為該項目負責人）。',
      }
    }

    const projectKey = String(
      analysis.fields.projectCode || analysis.fields.project || analysis.fields.code || ''
    ).trim()
    if (!projectKey) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: `${paymentNoticeSkill.helpText}\n\n（請加上項目編號或名稱）`,
      }
    }

    const resolved = await resolveProject(projectKey)
    if (!resolved) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: `找不到項目「${projectKey}」。請確認編號後再試。`,
      }
    }
    if (Array.isArray(resolved)) {
      if (!resolved.length) {
        return {
          ok: false,
          kind: 'need_info',
          replyText: `找不到項目「${projectKey}」。請確認編號後再試。`,
        }
      }
      const list = resolved.map((p) => `· ${p.code} ${p.title}`).join('\n')
      return {
        ok: false,
        kind: 'need_info',
        replyText: `找到多個項目，請用完整編號指定：\n${list}`,
      }
    }

    if (!canViewProjectReceivables(actor, resolved.ownerId)) {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: `你不是項目 ${resolved.code} 的負責人，無法產生該項目付款通知。`,
      }
    }

    const company = await prisma.companyProfile.findFirst()
    const doc = buildPaymentNoticeDocument({
      project: { id: resolved.id, code: resolved.code, title: resolved.title },
      customer: resolved.customer,
      company,
      receivables: resolved.receivables,
    })

    const overdueLines = doc.overdue.slice(0, 8).map((l, i) => {
      return `${i + 1}. ${l.label} · ${l.dueDateLabel} · ${formatHkd(l.remaining)}`
    })
    const upcomingLines = doc.upcoming.slice(0, 8).map((l, i) => {
      return `${i + 1}. ${l.label} · ${l.dueDateLabel} · ${formatHkd(l.remaining)}`
    })

    const pdfUrl = appPath(`/projects/${resolved.id}/payment-notice/print`)
    const replyText = truncateWhatsAppText(
      [
        `【付款通知】${resolved.code} ${resolved.title}`,
        `客戶：${doc.customer?.companyName || doc.customer?.name || '—'}`,
        `尚欠合計：${formatHkd(doc.grandRemaining)}`,
        `請於 ${doc.payByLabel} 前付款（${doc.workingDays} 個工作日）`,
        '',
        `已到期未付（${doc.overdue.length}）：${formatHkd(doc.overdueTotal)}`,
        ...(overdueLines.length ? overdueLines : ['（無）']),
        '',
        `未到期餘數（${doc.upcoming.length}）：${formatHkd(doc.upcomingTotal)}`,
        ...(upcomingLines.length ? upcomingLines : ['（無）']),
        '',
        `開啟／下載 PDF：`,
        pdfUrl,
      ].join('\n')
    )

    return { ok: true, immediate: true, replyText }
  },

  async execute() {
    return { ok: false, replyText: '付款通知查詢無需確認。' }
  },
}
