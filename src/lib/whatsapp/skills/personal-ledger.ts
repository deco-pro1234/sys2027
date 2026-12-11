import { appPath } from '@/lib/app-url'
import {
  DEFAULT_BASE_CURRENCY,
  normalizeCurrencyCode,
  resolveCompanyCurrencies,
  resolveEntryFx,
} from '@/lib/currency'
import { formatFxSuggestNote, suggestFxRate } from '@/lib/fx-suggest'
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

async function writePersonalLedger(
  userId: string,
  input: {
    type: 'INCOME' | 'EXPENSE'
    amount: number
    category: string
    note: string
    date: Date
    fundPool: string | null
  },
  fx: { currency: string; fxRate: number; amountBaseFor: (n: number) => number }
) {
  await prisma.personalLedgerEntry.create({
    data: {
      userId,
      type: input.type,
      amount: input.amount,
      currency: fx.currency,
      fxRate: fx.fxRate,
      amountBase: fx.amountBaseFor(input.amount),
      category: input.category || null,
      note: input.note || null,
      fundPool: input.fundPool,
      date: input.date,
    },
  })
}

function successReply(opts: {
  type: 'INCOME' | 'EXPENSE'
  amount: number
  currency: string
  fxRate: number
  baseCurrency: string
  category: string
  note: string
  fundPool: string | null
  date: Date
  fxSuggestNote?: string | null
}) {
  const amountLine = formatFxPreviewLine({
    amount: opts.amount,
    currency: opts.currency,
    fxRate: opts.fxRate,
    baseCurrency: opts.baseCurrency,
    formatMoney,
  })
  return truncateWhatsAppText(
    [
      `【私帳】已記${opts.type === 'INCOME' ? '收入' : '支出'} ${amountLine}`,
      opts.fxSuggestNote || null,
      opts.category ? `類別：${opts.category}` : null,
      opts.fundPool ? `資金池：${opts.fundPool}` : null,
      opts.note ? `備註：${opts.note}` : null,
      `日期：${formatHkDate(opts.date)}`,
      '',
      `（不入公司財務）網頁：${appPath('/personal?tab=ledger')}`,
    ]
      .filter(Boolean)
      .join('\n')
  )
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
    '· M3 支出 100 USD 午餐（可省略匯率；系統會給參考匯率請你確認）',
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

    const fundPool = normalizeFundPoolInput(input.fundPool)
    const userGaveFx = input.fxRate != null && input.fxRate > 0
    let suggestedNote: string | null = null
    let resolvedFxRate: number | string | null = input.fxRate

    const provisionalCurrency = normalizeCurrencyCode(input.currency || baseCurrency)
    const needsSuggest =
      multiCurrencyOn &&
      provisionalCurrency !== normalizeCurrencyCode(baseCurrency) &&
      !userGaveFx

    if (needsSuggest) {
      const suggested = await suggestFxRate(provisionalCurrency, baseCurrency)
      if (!suggested) {
        return {
          ok: false,
          kind: 'need_info',
          replyText: [
            `【私帳】${provisionalCurrency} 需要匯率，但暫時無法取得參考匯率。`,
            `請加上「匯率 x.xx」（1 ${provisionalCurrency} = ? ${baseCurrency}）後重發。`,
            `例：M3 支出 ${input.amount} ${provisionalCurrency} 午餐 匯率 7.8`,
          ].join('\n'),
        }
      }
      resolvedFxRate = suggested.rate
      suggestedNote = formatFxSuggestNote(suggested)
    }

    let fx
    try {
      fx = resolveEntryFx({
        multiCurrencyOn,
        rawCurrency: input.currency || baseCurrency,
        rawFxRate: resolvedFxRate,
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

    // Auto-suggested FX → confirm before write. User-supplied / base currency → immediate.
    if (needsSuggest) {
      const amountLine = formatFxPreviewLine({
        amount: input.amount,
        currency: fx.currency,
        fxRate: fx.fxRate,
        baseCurrency,
        formatMoney,
      })
      const dateYmd = input.date.toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' })
      return {
        ok: true,
        intent: 'personal_ledger',
        payload: {
          type: input.type,
          amount: input.amount,
          currency: fx.currency,
          fxRate: fx.fxRate,
          category: input.category || null,
          note: input.note || null,
          fundPool,
          date: dateYmd,
          baseCurrency,
          fxSuggestNote: suggestedNote,
          fxAuto: true,
        },
        previewText: [
          '將記私帳（參考匯率，請確認）：',
          `${input.type === 'INCOME' ? '收入' : '支出'} ${amountLine}`,
          suggestedNote,
          input.category ? `類別：${input.category}` : null,
          fundPool ? `資金池：${fundPool}` : null,
          input.note ? `備註：${input.note}` : null,
          `日期：${formatHkDate(input.date)}`,
          '',
          '回「確認」入帳（不改匯率＝採用上方參考匯率），回「取消」作廢。',
          `若要改匯率：取消後加上「匯率 x.xx」重發（1 ${fx.currency} = ? ${baseCurrency}）。`,
        ]
          .filter(Boolean)
          .join('\n'),
      }
    }

    await writePersonalLedger(
      actor.userId,
      {
        type: input.type,
        amount: input.amount,
        category: input.category,
        note: input.note,
        date: input.date,
        fundPool,
      },
      fx
    )

    return {
      ok: true,
      immediate: true,
      replyText: successReply({
        type: input.type,
        amount: input.amount,
        currency: fx.currency,
        fxRate: fx.fxRate,
        baseCurrency,
        category: input.category,
        note: input.note,
        fundPool,
        date: input.date,
      }),
    }
  },

  async execute(actor, payload) {
    const access = await requirePersonalWhatsAppAccess(actor)
    if (!access.ok) {
      return { ok: false, replyText: access.replyText }
    }

    const typeRaw = String(payload.type || 'EXPENSE').toUpperCase()
    const type: 'INCOME' | 'EXPENSE' = typeRaw === 'INCOME' ? 'INCOME' : 'EXPENSE'
    const amount = Number(payload.amount)
    if (!(amount > 0)) return { ok: false, replyText: '金額無效，請重新發送。' }

    const multiCurrencyOn = await isModuleActive('multi-currency')
    const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
    const { baseCurrency, allowed } = resolveCompanyCurrencies(company)

    let fx
    try {
      fx = resolveEntryFx({
        multiCurrencyOn,
        rawCurrency: payload.currency || baseCurrency,
        rawFxRate: payload.fxRate,
        allowed,
        baseCurrency,
      })
    } catch (err) {
      return { ok: false, replyText: err instanceof Error ? err.message : '幣種／匯率無效' }
    }

    let date = new Date()
    const dateRaw = String(payload.date || '').trim()
    if (dateRaw) {
      try {
        date = parseHkDateInput(dateRaw) || new Date()
      } catch {
        date = new Date()
      }
    }

    const category = String(payload.category || '').trim()
    const note = String(payload.note || '').trim()
    const fundPool = normalizeFundPoolInput(payload.fundPool)

    await writePersonalLedger(
      actor.userId,
      { type, amount, category, note, date, fundPool },
      fx
    )

    return {
      ok: true,
      replyText: successReply({
        type,
        amount,
        currency: fx.currency,
        fxRate: fx.fxRate,
        baseCurrency: String(payload.baseCurrency || baseCurrency),
        category,
        note,
        fundPool,
        date,
        fxSuggestNote: payload.fxSuggestNote ? String(payload.fxSuggestNote) : null,
      }),
    }
  },
}
