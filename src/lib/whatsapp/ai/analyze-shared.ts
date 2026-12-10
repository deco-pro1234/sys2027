/** Shared WhatsApp analyze helpers (intents, field extractors). */
import type { WhatsAppIntent } from '../skills/types'

export const VALID_INTENTS: WhatsAppIntent[] = [
  'create_contact',
  'record_payment',
  'add_project_update',
  'query_receivables',
  'query_overdue',
  'payment_notice',
  'remind_receivables',
  'list_projects',
  'list_quotes',
  'open_schedule',
  'project_finance_report',
  'company_finance_report',
  'entity_finance_report',
  'list_entity_contacts',
  'global_search',
  'personal_menu',
  'personal_note',
  'list_personal_notes',
  'personal_ledger',
  'list_personal_ledger',
  'pull_menu',
  'upload_menu',
  'open_ledger_entry',
  'reset_password',
  'help',
  'unknown',
]

export function pickIntent(raw: unknown): WhatsAppIntent {
  const s = String(raw || '')
  return (VALID_INTENTS.includes(s as WhatsAppIntent) ? s : 'unknown') as WhatsAppIntent
}

/**
 * Strip colloquial「搵／找／搜尋…」wrappers; leftover is the search keyword.
 * Returns '' when the message is only the wrapper (need_info / search page).
 */
export function extractGlobalSearchQuery(text: string): string {
  let q = String(text || '').trim()
  if (!q) return ''
  q = q
    .replace(/^(幫我|唔該|麻煩|請|可唔可以|可否|想|我想要?)\s*/i, '')
    .replace(
      /^(全局\s*)?(搜尋|搜索|查找|找尋|搵|揾|找|查)\s*(吓|下|一下|一吓|一搵)?\s*(吓|下)?\s*/i,
      ''
    )
    .replace(/^(有冇|有没有|邊個|哪个|邊度|哪里)\s*/i, '')
    .replace(/^(關於|关于|同|跟|同埋)\s*/i, '')
    // Only drop deictic fillers; keep 項目／報價／實體 as useful keywords
    .replace(/(嗰個|那個|个)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  // Avoid eating bare short codes / menus
  if (/^(P11|P|U|M|H|\?)$/i.test(q)) return ''
  return q
}

/** Match "標籤：值" on a single line so "新建聯絡人：\\n公司名…" is not eaten as name. */
export function lineField(text: string, labels: string[]) {
  const lines = text.split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    for (const label of labels) {
      const re = new RegExp(`^${label}\\s*[:：]?\\s*(.*)$`, 'i')
      const m = trimmed.match(re)
      if (!m) continue
      const value = (m[1] || '').trim()
      // Bare "聯絡人：" / "我想新建聯絡人" headers without a value — skip.
      if (!value) continue
      if (/^(幫我|我想|請|怎樣|如何|點)/.test(trimmed) && /新建|新增/.test(trimmed)) continue
      return value
    }
  }
  // Same-line fallback: "聯絡人alex曾" not starting a dedicated label-only header.
  for (const label of labels) {
    const re = new RegExp(`(?:^|[\\s　])${label}\\s*[:：]?\\s*([^\\n]+)`, 'i')
    const m = text.match(re)
    if (m?.[1]?.trim() && !/新建|新增/.test(m[0])) return m[1].trim()
  }
  return ''
}

export function looksLikeProjectCode(raw: string): boolean {
  const v = raw.trim()
  if (!v || v.length > 48) return false
  if (
    /^(財報|財務|報表|盈虧|報告|通知|項目|查詢|生成|付款|應收|應付|清單|列表|PDF|pdf)$/i.test(v)
  ) {
    return false
  }
  // Prefer real codes (digit / P-… style); reject pure CJK.
  if (/^[\u4e00-\u9fff]+$/.test(v)) return false
  return /[A-Za-z0-9]/.test(v) && (/\d/.test(v) || /[A-Za-z]/.test(v))
}

export function extractProjectKey(text: string): string {
  const labeled = lineField(text, ['項目編號', '項目', '編號', 'project', 'code'])
  if (labeled) {
    const cleaned = labeled
      .replace(/^(付款通知|財務報告|財務報表|項目盈虧|盈虧|生成|查詢|查)\s*/i, '')
      .trim()
    if (looksLikeProjectCode(cleaned)) return cleaned
  }
  const codeLike = text.match(/\b([A-Z]{1,5}-?\d{2,}[\w\-]*)\b/)
  if (codeLike?.[1] && !/^Q-/i.test(codeLike[1])) return codeLike[1]
  return ''
}

export function extractQuoteKey(text: string): string {
  const labeled = lineField(text, ['報價單', '報價編號', '報價號', 'quote'])
  if (labeled) return labeled.replace(/^(PDF|pdf|列印)\s*/i, '').trim()
  const after = text.match(
    /(?:報價單|報價\s*PDF|quote\s*pdf|下載\s*報價)\s*[:：]?\s*(Q-?[\w\-./]+)/i
  )
  if (after?.[1]) return after[1].trim()

  const q = text.match(/\b(Q-\d{4}-\d+)\b/i)
  if (q?.[1]) return q[1]
  return ''
}
