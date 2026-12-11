import { appPath } from '@/lib/app-url'
import {
  DEFAULT_BASE_CURRENCY,
  normalizeCurrencyCode,
  resolveCompanyCurrencies,
  resolveEntryFx,
} from '@/lib/currency'
import { parseHkDateInput } from '@/lib/hk-date-input'
import { normalizeFundPoolInput } from '@/lib/ledger-fund-pools'
import { formatMoney } from '@/lib/money'
import { isModuleActive } from '@/lib/modules'
import { prisma } from '@/lib/prisma'
import { formatHkDate } from '@/lib/working-days'
import { formatFxPreviewLine } from '@/lib/whatsapp/currency-fields'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import { requirePersonalWhatsAppAccess } from '@/lib/whatsapp/personal-access'
import { extractPersonalLedgerFields } from '@/lib/whatsapp/personal-fields'
import type { AnalyzeResult, WhatsAppSkill } from './types'
import { fieldsFor } from './intent-fields'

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
  const typedCurrency = String(fields.currency || '').trim() || null
  const typedFx =
    fields.fxRate != null && String(fields.fxRate).trim() !== ''
      ? Number(fields.fxRate)
      : null
  const typedFundPool = String(fields.fundPool || '').trim() || null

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
      currency: typedCurrency,
      fxRate: typedFx != null && typedFx > 0 ? typedFx : null,
      fundPool: typedFundPool,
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
    fields.currency,
    fields.fxRate,
    fields.fundPool,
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
    currency: typedCurrency || parsed.currency,
    fxRate:
      typedFx != null && typedFx > 0
        ? typedFx
        : parsed.fxRate != null && parsed.fxRate > 0
          ? parsed.fxRate
          : null,
    fundPool: typedFundPool || parsed.fundPool,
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
    '· M3 支出 100 USD 午餐',
    '· M3 支出 500 人民幣 交通 匯率 1.08',
    '· M3 支出 120 交通 2026-12-11',
    '',
    '公事入帳請用 U1（公司 Ledger）。多貨幣需開模組 multi-currency。',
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
          '· M3 支出 100 USD 午餐',
          '· 私帳 收入 5000',
          '',
          `網頁：${appPath('/personal?tab=ledger')}`,
        ].join('\n'),
      }
    }

    const multiCurrencyOn = await isModuleActive('multi-currency')
    const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
    const { baseCurrency, allowed } = resolveCompanyCurrencies(company)
    const currencyHint = input.currency
      ? normalizeCurrencyCode(input.currency)
      : null

    if (
      !multiCurrencyOn &&
      currencyHint &&
      currencyHint !== DEFAULT_BASE_CURRENCY &&
      currencyHint !== normalizeCurrencyCode(baseCurrency)
    ) {
      return {
        ok: true,
        immediate: true,
        replyText: [
          `【私帳】偵測到幣種 ${currencyHint}，但公司尚未啟用「多貨幣」模組。`,
          '請先在設定開啟 multi-currency，或以本位幣金額入帳。',
          '',
          `網頁：${appPath('/personal?tab=ledger')}`,
        ].join('\n'),
      }
    }

    let fx
    try {
      fx = resolveEntryFx({
        multiCurrencyOn,
        rawCurrency: input.currency || baseCurrency,
        rawFxRate: input.fxRate,
        allowed,
        baseCurrency,
      })
    } catch (err) {
      return {
        ok: true,
        immediate: true,
        replyText: err instanceof Error ? err.message : '幣種／匯率無效',
      }
    }

    const fundPool = normalizeFundPoolInput(input.fundPool)
    const amountBase = fx.amountBaseFor(input.amount)

    await prisma.personalLedgerEntry.create({
      data: {
        userId: actor.userId,
        type: input.type,
        amount: input.amount,
        currency: fx.currency,
        fxRate: fx.fxRate,
        amountBase,
        category: input.category || null,
        note: input.note || null,
        fundPool,
        date: input.date,
      },
    })

    const amountLine = formatFxPreviewLine({
      amount: input.amount,
      currency: fx.currency,
      fxRate: fx.fxRate,
      baseCurrency,
      formatMoney,
    })

    return {
      ok: true,
      immediate: true,
      replyText: truncateWhatsAppText(
        [
          `【私帳】已記${input.type === 'INCOME' ? '收入' : '支出'} ${amountLine}`,
          input.category ? `類別：${input.category}` : null,
          fundPool ? `資金池：${fundPool}` : null,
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
