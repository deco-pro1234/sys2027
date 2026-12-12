import { parseHkDateInput, hkTodayYmd } from '@/lib/hk-date-input'
import { parseHkDatetimeLocal } from '@/lib/schedule'
import { hkStartOfDay } from '@/lib/working-days'
import {
  extractCurrencyFields,
  stripCurrencyPhrases,
} from '@/lib/whatsapp/currency-fields'

/** Extract HH:mm from natural text if present. */
export function extractClockHm(text: string): string | null {
  const raw = String(text || '')
  const colon = raw.match(/\b([01]?\d|2[0-3])[:：]([0-5]\d)\b/)
  if (colon) return `${colon[1].padStart(2, '0')}:${colon[2]}`
  const cn = raw.match(/(上午|下午|早上|晚上|中午)?\s*(\d{1,2})\s*點(?:\s*(\d{1,2})\s*分)?/)
  if (cn) {
    let h = Number(cn[2])
    const m = cn[3] != null ? Number(cn[3]) : 0
    const period = cn[1] || ''
    if (/下午|晚上/.test(period) && h < 12) h += 12
    if (/中午/.test(period) && h < 12) h = 12
    if (/上午|早上/.test(period) && h === 12) h = 0
    if (h > 23 || m > 59) return null
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
  return null
}

/** Extract optional due datetime from natural text (HK calendar). */
export function extractPersonalDueAt(text: string, now = new Date()): Date | null {
  const raw = String(text || '')
  const full = raw.match(/\b(20\d{2}-\d{2}-\d{2})[ T]?([01]?\d|2[0-3])[:：]([0-5]\d)\b/)
  if (full) {
    try {
      return parseHkDatetimeLocal(
        `${full[1]}T${full[2].padStart(2, '0')}:${full[3]}`
      )
    } catch {
      /* fall through */
    }
  }
  const ymd = raw.match(/\b(20\d{2}-\d{2}-\d{2})\b/)
  const hm = extractClockHm(raw)
  const today = hkStartOfDay(now)
  let day: Date | null = null
  if (ymd?.[1]) {
    try {
      day = parseHkDateInput(ymd[1])
    } catch {
      day = null
    }
  } else if (/今天|今日/.test(raw)) {
    day = today
  } else if (/明天|聽日|听日/.test(raw)) {
    day = new Date(today.getTime() + 24 * 60 * 60 * 1000)
  } else if (/後日|后天/.test(raw)) {
    day = new Date(today.getTime() + 2 * 24 * 60 * 60 * 1000)
  }
  if (!day) return null
  if (!hm) return day
  const y = day.toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' })
  try {
    return parseHkDatetimeLocal(`${y}T${hm}`)
  } catch {
    return day
  }
}

/** 「提前 1 小時／2 日／30 分鐘」→ minutes. */
export function extractRemindBeforeMinutes(text: string): number | null {
  const raw = String(text || '')
  const m = raw.match(/提前\s*(\d+)\s*(小時|个?鐘|小時|hr|hours?|日|天|天日|分鐘|分|min)/i)
  if (!m) return null
  const n = Number(m[1])
  if (!(n > 0)) return null
  const unit = m[2]
  if (/日|天/.test(unit)) return n * 24 * 60
  if (/分/.test(unit) || /min/i.test(unit)) return n
  return n * 60
}

/** Strip relative/absolute due + remind markers from a note title. */
export function stripDuePhrasesFromTitle(title: string): string {
  return String(title || '')
    .replace(/\b20\d{2}-\d{2}-\d{2}([ T]\d{1,2}[:：]\d{2})?\b/g, ' ')
    .replace(/(上午|下午|早上|晚上|中午)?\s*\d{1,2}\s*點(?:\s*\d{1,2}\s*分)?/g, ' ')
    .replace(/\b([01]?\d|2[0-3])[:：]([0-5]\d)\b/g, ' ')
    .replace(/提前\s*\d+\s*(小時|个?鐘|小時|hr|hours?|日|天|天日|分鐘|分|min)/gi, ' ')
    .replace(/(到期|截止|due)\s*[:：]?\s*/gi, ' ')
    .replace(/今天|今日|明天|聽日|听日|後日|后天/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function extractPersonalLedgerFields(text: string): {
  type: 'INCOME' | 'EXPENSE'
  amount: number | null
  category: string
  note: string
  date: Date | null
  currency: string | null
  fxRate: number | null
  fundPool: string | null
  missing: string[]
} {
  const t = String(text || '').trim()
  const type: 'INCOME' | 'EXPENSE' = /收入|入息|收咗|收了|salary|income/i.test(t)
    ? 'INCOME'
    : 'EXPENSE'
  const fxMeta = extractCurrencyFields(t)
  const amountRaw =
    t.match(
      /(?:HK\$|HKD|USD|CNY|EUR|\$)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*[kK]?(?:\s*(?:元|蚊))?/i
    )?.[1] ||
    t.match(
      /(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*[kK]?\s*(?:美金|美元|人民幣|人仔|歐羅|港紙|港幣|USD|CNY|EUR|HKD)?/i
    )?.[1] ||
    ''
  let amountNum = amountRaw ? Number(amountRaw.replace(/,/g, '')) : NaN
  if (/(\d+(?:\.\d+)?)\s*[kK]\b/.test(t) && Number(amountNum) > 0 && Number(amountNum) < 1000) {
    const k = t.match(/(\d+(?:\.\d+)?)\s*[kK]\b/)?.[1]
    if (k && Number(k) === amountNum) amountNum = amountNum * 1000
  }
  const amount = Number(amountNum) > 0 ? amountNum : null

  const labeledCategory = t.match(/(?:類別|分類|category)\s*[:：]?\s*([^\n]+)/i)?.[1]?.trim() || ''
  const labeledNote = t.match(/(?:備註|备注|note)\s*[:：]?\s*([^\n]+)/i)?.[1]?.trim() || ''
  const date = extractPersonalDueAt(t)

  const leftover = stripCurrencyPhrases(
    t
      .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, ' ')
      .replace(
        /(?:HK\$|HKD|USD|CNY|EUR|\$)?\s*\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?\s*[kK]?(?:\s*(?:元|蚊))?/gi,
        ' '
      )
      .replace(/收入|入息|支出|expense|income|salary|私帳|私人帳|個人帳|收咗|收了|記私帳|私人記帳/gi, ' ')
      .replace(/(?:類別|分類|category)\s*[:：]?\s*[^\n]+/gi, ' ')
      .replace(/(?:備註|备注|note)\s*[:：]?\s*[^\n]+/gi, ' ')
      .replace(/今天|今日|明天|聽日|听日|後日|后天/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  )

  const category = labeledCategory || leftover
  const note = labeledNote
  const resolvedDate =
    date ||
    (amount
      ? (() => {
          try {
            return parseHkDateInput(hkTodayYmd())
          } catch {
            return new Date()
          }
        })()
      : null)

  return {
    type,
    amount,
    category,
    note,
    date: resolvedDate,
    currency: fxMeta.currency,
    fxRate: fxMeta.fxRate,
    fundPool: fxMeta.fundPool,
    missing: amount ? [] : ['amount'],
  }
}

export const REMIND_BEFORE_PRESETS: Array<{ label: string; minutes: number | null }> = [
  { label: '不提前提醒', minutes: null },
  { label: '提前 15 分鐘', minutes: 15 },
  { label: '提前 1 小時', minutes: 60 },
  { label: '提前 3 小時', minutes: 180 },
  { label: '提前 1 日', minutes: 1440 },
  { label: '提前 2 日', minutes: 2880 },
]
