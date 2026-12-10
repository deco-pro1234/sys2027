import { appPath } from '@/lib/app-url'
import { parseHkDateInput } from '@/lib/hk-date-input'
import { prisma } from '@/lib/prisma'
import { formatHkDate } from '@/lib/working-days'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import { requirePersonalWhatsAppAccess } from '@/lib/whatsapp/personal-access'
import { extractPersonalLedgerFields } from '@/lib/whatsapp/personal-fields'
import type { AnalyzeResult, WhatsAppSkill } from './types'
import { fieldsFor } from './intent-fields'

function formatHkd(n: number) {
  return `HK$${n.toFixed(2)}`
}

function coalesceLedgerInput(analysis: AnalyzeResult) {
  const fields = fieldsFor(analysis, 'personal_ledger')
  const typedAmount =
    fields.amount != null && Number(fields.amount) > 0 ? Number(fields.amount) : null
  const typedTypeRaw = String(fields.type || '').toUpperCase()
  const typedType: 'INCOME' | 'EXPENSE' | null =
    typedTypeRaw === 'INCOME' || typedTypeRaw === 'EXPENSE'
      ? typedTypeRaw
      : null
  const typedCategory = String(fields.category || '').trim()
  const typedNote = String(fields.note || fields.body || '').trim()
  const typedDateRaw = String(fields.date || '').trim()

  if (typedAmount) {
    let date: Date | null = null
    if (typedDateRaw) {
      try {
        const ymd = typedDateRaw.match(/\d{4}-\d{2}-\d{2}/)?.[0]
        date = ymd ? parseHkDateInput(ymd) : extractPersonalLedgerFields(typedDateRaw).date
      } catch {
        date = null
      }
    }
    return {
      type: typedType || 'EXPENSE',
      amount: typedAmount,
      category: typedCategory,
      note: typedNote,
      date: date || new Date(),
    }
  }

  const freeText = [
    fields.type,
    fields.amount,
    fields.category,
    fields.note,
    fields.body,
    fields.date,
    fields.query,
  ]
    .filter((x) => x != null && String(x).trim())
    .map(String)
    .join(' ')

  const parsed = extractPersonalLedgerFields(freeText)
  return {
    type: typedType || parsed.type,
    amount: parsed.amount,
    category: typedCategory || parsed.category,
    note: typedNote || parsed.note,
    date: parsed.date || new Date(),
  }
}

export const personalLedgerSkill: WhatsAppSkill = {
  intent: 'personal_ledger',
  pillar: 'personal',
  capability: null,
  label: '記私帳',
  shortCodes: ['M3', '私帳'],
  requiresConfirm: false,
  helpText: [
    '【記私帳】短代號 M3（不入公司財務）。例：',
    '· M3 支出 88 午餐',
    '· 私帳 收入 5000',
    '· M3 支出 120 交通 2026-12-11',
    '',
    '公事入帳請用 U1（公司 Ledger）。',
  ].join('\n'),

  async prepare(actor, analysis: AnalyzeResult) {
    const access = await requirePersonalWhatsAppAccess(actor)
    if (!access.ok) {
      return { ok: false, kind: access.kind, replyText: access.replyText }
    }

    const input = coalesceLedgerInput(analysis)
    if (!input.amount) {
      return {
        ok: true,
        immediate: true,
        replyText: [
          '【私帳】請加上金額。例：',
          '· M3 支出 88 午餐',
          '· 私帳 收入 5000',
          '',
          `網頁：${appPath('/personal?tab=ledger')}`,
        ].join('\n'),
      }
    }

    await prisma.personalLedgerEntry.create({
      data: {
        userId: actor.userId,
        type: input.type,
        amount: input.amount,
        category: input.category || null,
        note: input.note || null,
        date: input.date,
      },
    })

    return {
      ok: true,
      immediate: true,
      replyText: truncateWhatsAppText(
        [
          `【私帳】已記${input.type === 'INCOME' ? '收入' : '支出'} ${formatHkd(input.amount)}`,
          input.category ? `類別：${input.category}` : null,
          input.note ? `備註：${input.note}` : null,
          `日期：${formatHkDate(input.date)}`,
          '',
          `（不入公司財務）網頁：${appPath('/personal?tab=ledger')}`,
        ]
          .filter(Boolean)
          .join('\n')
      ),
    }
  },

  async execute() {
    return { ok: false, replyText: '私帳已直接寫入，無需確認。' }
  },
}
