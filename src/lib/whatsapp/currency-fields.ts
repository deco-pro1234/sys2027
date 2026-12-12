import { DEFAULT_BASE_CURRENCY, normalizeCurrencyCode } from '@/lib/currency'
import { DEFAULT_LEDGER_FUND_POOLS } from '@/lib/ledger-fund-pools'

/** Colloquial / ISO aliases → ISO code. Longer phrases first. */
const CURRENCY_ALIAS: Array<{ re: RegExp; code: string }> = [
  { re: /美金|美元|美紙|\bUSD\b/i, code: 'USD' },
  { re: /人民幣|人仔|人民幣元|\bCNY\b|\bRMB\b/i, code: 'CNY' },
  { re: /歐羅|歐元|\bEUR\b/i, code: 'EUR' },
  { re: /英鎊|\bGBP\b/i, code: 'GBP' },
  { re: /日圓|日元|\bJPY\b/i, code: 'JPY' },
  { re: /新加坡元|新幣|\bSGD\b/i, code: 'SGD' },
  { re: /港紙|港幣|港元|\bHKD\b/i, code: 'HKD' },
]

const CN_DIGIT: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
}

/** 「七個八／七點八」→ 7.8 */
export function parseCantoneseTenths(text: string): number | null {
  const m = String(text || '').match(
    /([零一二兩三四五六七八九])\s*(?:個|点|點)\s*([零一二兩三四五六七八九])/
  )
  if (!m) return null
  const a = CN_DIGIT[m[1]]
  const b = CN_DIGIT[m[2]]
  if (a == null || b == null) return null
  return a + b / 10
}

export function extractCurrencyCode(text: string): string | null {
  const t = String(text || '')
  const labeled = t.match(/(?:幣種|货币|currency)\s*[:：]?\s*([A-Za-z]{3}|[^\s，,。]+)/i)?.[1]
  if (labeled) {
    const iso = labeled.trim().toUpperCase()
    if (/^[A-Z]{3}$/.test(iso)) return iso
    for (const { re, code } of CURRENCY_ALIAS) {
      if (re.test(labeled)) return code
    }
  }
  for (const { re, code } of CURRENCY_ALIAS) {
    if (re.test(t)) return code
  }
  return null
}

export function extractFxRate(text: string): number | null {
  const t = String(text || '')
  const labeled =
    t.match(/(?:匯率|汇率|fx\s*rate|rate)\s*[:：=]?\s*(\d+(?:\.\d+)?)/i)?.[1] ||
    t.match(/1\s*(?:USD|美金|美元)\s*[=＝]\s*(\d+(?:\.\d+)?)/i)?.[1] ||
    t.match(/(?:HKD|港幣|港紙)?\s*(\d+(?:\.\d+)?)\s*(?:兑|兌|換)\s*1/i)?.[1]
  if (labeled) {
    const n = Number(labeled)
    if (n > 0) return n
  }
  const canto = parseCantoneseTenths(t)
  if (
    canto != null &&
    /匯率|汇率|美金|美元|USD|換|兑|兌/i.test(t)
  ) {
    return canto
  }
  return null
}

export function extractFundPoolHint(
  text: string,
  pools: readonly string[] = DEFAULT_LEDGER_FUND_POOLS
): string | null {
  const t = String(text || '')
  const labeled = t.match(/(?:資金池|资金池|fund\s*pool)\s*[:：]?\s*([^\n]+)/i)?.[1]?.trim()
  if (labeled) {
    const hit = pools.find((p) => labeled === p || labeled.includes(p) || p.includes(labeled))
    if (hit) return hit
    return labeled.slice(0, 40)
  }
  for (const p of pools) {
    if (p && t.includes(p)) return p
  }
  return null
}

/**
 * Strip currency / fx / fund-pool phrases so leftover becomes category/note cleanly.
 */
export function stripCurrencyPhrases(text: string): string {
  return String(text || '')
    .replace(/(?:幣種|货币|currency)\s*[:：]?\s*(?:[A-Za-z]{3}|[^\s，,。]+)/gi, ' ')
    .replace(/(?:匯率|汇率|fx\s*rate|rate)\s*[:：=]?\s*\d+(?:\.\d+)?/gi, ' ')
    .replace(/1\s*(?:USD|美金|美元)\s*[=＝]\s*\d+(?:\.\d+)?/gi, ' ')
    .replace(/([零一二兩三四五六七八九])\s*(?:個|点|點)\s*([零一二兩三四五六七八九])/g, ' ')
    .replace(/(?:資金池|资金池|fund\s*pool)\s*[:：]?\s*[^\n]+/gi, ' ')
    .replace(/美金|美元|美紙|人民幣|人仔|歐羅|歐元|英鎊|日圓|日元|新加坡元|新幣|港紙|港幣|港元/gi, ' ')
    .replace(/\b(?:USD|CNY|RMB|EUR|GBP|JPY|SGD|HKD)\b/gi, ' ')
    .replace(
      new RegExp(
        DEFAULT_LEDGER_FUND_POOLS.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
        'g'
      ),
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim()
}

export type ExtractedCurrencyFields = {
  currency: string | null
  fxRate: number | null
  fundPool: string | null
}

export function extractCurrencyFields(text: string): ExtractedCurrencyFields {
  return {
    currency: extractCurrencyCode(text),
    fxRate: extractFxRate(text),
    fundPool: extractFundPoolHint(text),
  }
}

/** Human line for WA confirm: original + optional base approx. */
export function formatFxPreviewLine(opts: {
  amount: number
  currency: string
  fxRate: number
  baseCurrency?: string
  formatMoney: (n: number, c?: string) => string
}): string {
  const base = opts.baseCurrency || DEFAULT_BASE_CURRENCY
  const cur = normalizeCurrencyCode(opts.currency)
  const money = opts.formatMoney(opts.amount, cur)
  if (cur === normalizeCurrencyCode(base) || !(opts.fxRate > 0) || opts.fxRate === 1) {
    return money
  }
  const baseAmt = Math.round((opts.amount * opts.fxRate + Number.EPSILON) * 100) / 100
  return `${money}（約 ${opts.formatMoney(baseAmt, base)}／匯率 ${opts.fxRate}）`
}
