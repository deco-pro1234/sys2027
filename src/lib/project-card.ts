import { formatHkDate } from '@/lib/working-days'

/** Headline: 日期／報價標題 */
export function projectCardHeadline(
  title: string,
  date: Date | null | undefined
) {
  const dateLabel = formatHkDate(date)
  return dateLabel !== '—' ? `${dateLabel}／${title}` : title
}

/** Fine print line: 公司名 · 聯絡人 */
export function projectCardPartyLine(
  companyName?: string | null,
  customerName?: string | null
) {
  const parts = [companyName, customerName].filter(Boolean)
  return parts.length ? parts.join(' · ') : null
}

/** Fine print line: 項目編號 · 負責人 */
export function projectCardRefLine(code: string, ownerName?: string | null) {
  return [code, ownerName ? `負責人 ${ownerName}` : null].filter(Boolean).join(' · ')
}
