import { can } from '@/lib/roles'
import {
  DEFAULT_BASE_CURRENCY,
  normalizeCurrencyCode,
  resolveCompanyCurrencies,
  resolveEntryFx,
} from '@/lib/currency'
import { formatFxSuggestNote, suggestFxRate } from '@/lib/fx-suggest'
import { prisma } from '@/lib/prisma'
import { formatHkd, formatMoney, roundMoney } from '@/lib/money'
import { hkTodayYmd } from '@/lib/hk-date-input'
import { isModuleActive } from '@/lib/modules'
import { normalizeFundPoolInput } from '@/lib/ledger-fund-pools'
import { recordPaymentForActor } from '@/lib/receivable-payments'
import { extractCurrencyFields, formatFxPreviewLine } from '@/lib/whatsapp/currency-fields'
import type { AnalyzeResult, WhatsAppSkill } from './types'
import { fieldsFor, projectCodeFromFields } from './intent-fields'

async function resolveProject(raw: string) {
  const q = raw.trim()
  if (!q) return null
  const byCode = await prisma.project.findFirst({
    where: { code: { equals: q, mode: 'insensitive' } },
    select: { id: true, code: true, title: true },
  })
  if (byCode) return byCode

  const matches = await prisma.project.findMany({
    where: {
      OR: [
        { code: { contains: q, mode: 'insensitive' } },
        { title: { contains: q, mode: 'insensitive' } },
      ],
    },
    select: { id: true, code: true, title: true },
    take: 5,
  })
  if (matches.length === 1) return matches[0]
  return matches
}

function openRemaining(amount: number, paidAmount: number) {
  return roundMoney(Math.max(0, amount - paidAmount))
}

export const recordPaymentSkill: WhatsAppSkill = {
  intent: 'record_payment',
  pillar: 'upload',
  capability: 'manageFinance',
  label: '登記收款',
  shortCodes: ['U3'],
  helpText: [
    '【登記收款】短代號 U3。例：',
    'U3',
    '項目：P-2026-001',
    '期數：訂金',
    '金額：10000',
    '',
    '外幣（需開 multi-currency）：金額為沖減應收之數；幣種／匯率寫入 Ledger。',
    '可省略匯率：系統會給參考匯率，回「確認」後才入帳。',
    '例：U3 P-2026-001 訂金 金額 7800 幣種 USD',
    '例：U3 P-2026-001 訂金 金額 7800 幣種 USD 匯率 7.8',
    '',
    '系統會先回摘要，回「確認」才入帳（同步寫 Payment＋Ledger）。',
    '期數可省略：若該項目只有一筆尚欠會自動選取。',
  ].join('\n'),

  async prepare(actor, analysis: AnalyzeResult) {
    if (!can(actor, 'manageFinance')) {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: '你的帳號無權登記收款（需要財務員／管理員）。',
      }
    }

    const fields = fieldsFor(analysis, 'record_payment')
    const projectKey = projectCodeFromFields(fields)
    if (!projectKey) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: `${recordPaymentSkill.helpText}\n\n（尚缺：項目編號）`,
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

    const amountRaw = fields.amount
    const amount = roundMoney(Number(amountRaw))
    if (!(amount > 0)) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: `${recordPaymentSkill.helpText}\n\n（尚缺／無效：金額）`,
      }
    }

    const labelHint = String(
      fields.receivableLabel || fields.label || fields.installment || ''
    ).trim()

    const receivables = await prisma.receivable.findMany({
      where: {
        projectId: resolved.id,
        status: { notIn: ['PAID', 'WAIVED'] },
      },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
    })
    const open = receivables
      .map((r) => ({ ...r, remaining: openRemaining(r.amount, r.paidAmount) }))
      .filter((r) => r.remaining > 0)

    if (!open.length) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: `項目 ${resolved.code} 目前沒有尚欠應收可入帳。`,
      }
    }

    let chosen = open[0]
    if (labelHint) {
      const hit = open.find(
        (r) =>
          r.label === labelHint ||
          r.label.includes(labelHint) ||
          labelHint.includes(r.label)
      )
      if (!hit) {
        const list = open
          .map((r) => `· ${r.label} 尚欠 ${formatHkd(r.remaining)}`)
          .join('\n')
        return {
          ok: false,
          kind: 'need_info',
          replyText: `找不到期數「${labelHint}」。可選：\n${list}`,
        }
      }
      chosen = hit
    } else if (open.length > 1) {
      const list = open
        .map((r) => `· ${r.label} 尚欠 ${formatHkd(r.remaining)}`)
        .join('\n')
      return {
        ok: false,
        kind: 'need_info',
        replyText: `請指定期數（尚有多筆未收）：\n${list}\n\n例：期數：${open[0].label}`,
      }
    }

    if (amount > chosen.remaining + 0.009) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: `金額 ${formatHkd(amount)} 超過「${chosen.label}」尚欠 ${formatHkd(chosen.remaining)}。`,
      }
    }

    const paidAt = String(fields.paidAt || fields.date || '').trim() || hkTodayYmd()
    const method = String(fields.method || '').trim() || null
    const note = String(fields.note || fields.remark || '').trim() || null

    const freeBits = [fields.currency, fields.fxRate, fields.fundPool, fields.note, fields.method]
      .filter((x) => x != null && String(x).trim())
      .map(String)
      .join(' ')
    const colloquial = extractCurrencyFields(freeBits)
    const currencyRaw =
      String(fields.currency || '').trim() || colloquial.currency || null
    const fxRaw =
      fields.fxRate != null && String(fields.fxRate).trim() !== ''
        ? fields.fxRate
        : colloquial.fxRate
    const fundPoolRaw =
      String(fields.fundPool || '').trim() || colloquial.fundPool || null

    const multiCurrencyOn = await isModuleActive('multi-currency')
    const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
    const { baseCurrency, allowed } = resolveCompanyCurrencies(company)
    const currencyHint = currencyRaw ? normalizeCurrencyCode(currencyRaw) : null

    if (
      !multiCurrencyOn &&
      currencyHint &&
      currencyHint !== DEFAULT_BASE_CURRENCY &&
      currencyHint !== normalizeCurrencyCode(baseCurrency)
    ) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: [
          `偵測到幣種 ${currencyHint}，但尚未啟用「多貨幣」模組。`,
          '請先開啟模組，或以本位金額入帳。',
        ].join('\n'),
      }
    }

    const provisionalCurrency = normalizeCurrencyCode(currencyRaw || baseCurrency)
    const userGaveFx =
      fxRaw != null && String(fxRaw).trim() !== '' && Number(fxRaw) > 0
    let resolvedFxRate: number | string | null | undefined = fxRaw
    let suggestedNote: string | null = null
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
            `幣種 ${provisionalCurrency} 需要匯率，但暫時無法取得參考匯率。`,
            `請加上「匯率 x.xx」（1 ${provisionalCurrency} = ? ${baseCurrency}）後重發。`,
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
        rawCurrency: currencyRaw || baseCurrency,
        rawFxRate: resolvedFxRate,
        allowed,
        baseCurrency,
      })
    } catch (err) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: err instanceof Error ? err.message : '幣種／匯率無效',
      }
    }
    const fundPool = normalizeFundPoolInput(fundPoolRaw)

    const amountLine = formatFxPreviewLine({
      amount,
      currency: fx.currency,
      fxRate: fx.fxRate,
      baseCurrency,
      formatMoney,
    })

    const payload = {
      projectId: resolved.id,
      receivableId: chosen.id,
      amount,
      paidAt,
      method,
      note,
      currency: fx.currency,
      fxRate: fx.fxRate,
      fundPool,
      projectCode: resolved.code,
      projectTitle: resolved.title,
      receivableLabel: chosen.label,
      baseCurrency,
      fxSuggestNote: suggestedNote,
      fxAuto: needsSuggest,
    }

    return {
      ok: true,
      intent: 'record_payment',
      payload,
      previewText: [
        needsSuggest ? '將登記收款（參考匯率，請確認）：' : '將登記收款：',
        `項目：${resolved.code} ${resolved.title}`,
        `期數：${chosen.label}`,
        `金額：${amountLine}（尚欠 ${formatHkd(chosen.remaining)}）`,
        suggestedNote,
        fundPool ? `資金池：${fundPool}` : null,
        `日期：${paidAt}`,
        `方法：${method || '（無）'}`,
        `備註：${note || '（無）'}`,
        '',
        needsSuggest
          ? '回「確認」入帳（不改匯率＝採用上方參考匯率），回「取消」作廢。'
          : '回「確認」入帳，回「取消」作廢。',
        needsSuggest
          ? `若要改匯率：取消後加上「匯率 x.xx」重發（1 ${fx.currency} = ? ${baseCurrency}）。`
          : null,
      ]
        .filter(Boolean)
        .join('\n'),
    }
  },

  async execute(actor, payload) {
    try {
      const result = await recordPaymentForActor(actor, {
        projectId: String(payload.projectId || ''),
        receivableId: String(payload.receivableId || ''),
        amount: Number(payload.amount),
        paidAt: String(payload.paidAt || ''),
        method: payload.method == null ? null : String(payload.method),
        note: payload.note == null ? null : String(payload.note),
        currency: payload.currency == null ? null : String(payload.currency),
        fxRate:
          payload.fxRate == null || payload.fxRate === ''
            ? null
            : Number(payload.fxRate),
        fundPool: payload.fundPool == null ? null : String(payload.fundPool),
      })
      const cur = String(payload.currency || 'HKD')
      const fxRate = Number(payload.fxRate) > 0 ? Number(payload.fxRate) : 1
      const baseCurrency = String(payload.baseCurrency || 'HKD')
      const amountLine = formatFxPreviewLine({
        amount: result.amount,
        currency: cur,
        fxRate,
        baseCurrency,
        formatMoney,
      })
      return {
        ok: true,
        replyText: [
          `已登記收款 ${amountLine}`,
          `項目 ${String(payload.projectCode || '')} · ${result.receivable.label}`,
          `累計已付 ${formatHkd(result.nextPaid)}（${result.nextStatus}）`,
        ].join('\n'),
      }
    } catch (err) {
      return {
        ok: false,
        replyText: err instanceof Error ? err.message : '登記收款失敗',
      }
    }
  },
}
