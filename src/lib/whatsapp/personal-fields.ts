import { parseHkDateInput, hkTodayYmd } from '@/lib/hk-date-input'
import { hkStartOfDay } from '@/lib/working-days'

/** Extract optional due date from natural text (HK calendar). */
export function extractPersonalDueAt(text: string, now = new Date()): Date | null {
  const raw = String(text || '')
  const ymd = raw.match(/\b(20\d{2}-\d{2}-\d{2})\b/)
  if (ymd?.[1]) {
    try {
      return parseHkDateInput(ymd[1])
    } catch {
      return null
    }
  }
  const today = hkStartOfDay(now)
  if (/今天|今日/.test(raw)) return today
  if (/明天|聽日|听日/.test(raw)) return new Date(today.getTime() + 24 * 60 * 60 * 1000)
  if (/後日|后天/.test(raw)) return new Date(today.getTime() + 2 * 24 * 60 * 60 * 1000)
  return null
}

/** Strip relative/absolute due markers from a note title. */
export function stripDuePhrasesFromTitle(title: string): string {
  return String(title || '')
    .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, ' ')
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
  missing: string[]
} {
  const t = String(text || '').trim()
  const type: 'INCOME' | 'EXPENSE' = /收入|入息|salary|income/i.test(t)
    ? 'INCOME'
    : 'EXPENSE'
  const amountRaw =
    t.match(
      /(?:HK\$|HKD|\$)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?:元|蚊)?/i
    )?.[1] || ''
  const amountNum = amountRaw ? Number(amountRaw.replace(/,/g, '')) : NaN
  const amount = Number(amountNum) > 0 ? amountNum : null

  const labeledCategory = t.match(/(?:類別|分類|category)\s*[:：]?\s*([^\n]+)/i)?.[1]?.trim() || ''
  const labeledNote = t.match(/(?:備註|备注|note)\s*[:：]?\s*([^\n]+)/i)?.[1]?.trim() || ''
  const date = extractPersonalDueAt(t)

  let leftover = t
    .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, ' ')
    .replace(/(?:HK\$|HKD|\$)?\s*\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:元|蚊)?/gi, ' ')
    .replace(/收入|入息|支出|expense|income|salary|私帳|私人帳|個人帳/gi, ' ')
    .replace(/(?:類別|分類|category)\s*[:：]?\s*[^\n]+/gi, ' ')
    .replace(/(?:備註|备注|note)\s*[:：]?\s*[^\n]+/gi, ' ')
    .replace(/今天|今日|明天|聽日|听日|後日|后天/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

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
    missing: amount ? [] : ['amount'],
  }
}
