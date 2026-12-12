/**
 * Quote title convention (AI OCR / auto-fill):
 * 施工日期（簡寫 D/M）/ 施工地點 / 聯絡人 / 工程簡述
 * e.g. 16/12 / AWE Hall / AT - 威哥 / Pipe & Darpe 工程
 */

/** YYYY-MM-DD → D/M without leading zeros (HK day-first short form). */
export function formatQuoteTitleDate(isoDate: string | null | undefined): string {
  const s = String(isoDate || '').trim()
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return ''
  const day = Number(m[3])
  const month = Number(m[2])
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return ''
  return `${day}/${month}`
}

export function buildQuoteTitle(parts: {
  workDate?: string | null
  location?: string | null
  contactName?: string | null
  projectBrief?: string | null
}): string {
  const bits = [
    formatQuoteTitleDate(parts.workDate),
    String(parts.location || '').trim(),
    String(parts.contactName || '').trim(),
    String(parts.projectBrief || '').trim(),
  ]
    .map((b) => b.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  return bits.join(' / ').slice(0, 120)
}

/** Prefer explicit brief; else strip known date/location/contact noise from a freeform title. */
export function inferProjectBrief(opts: {
  projectBrief?: string | null
  title?: string | null
  location?: string | null
  contactName?: string | null
}): string {
  const explicit = String(opts.projectBrief || '').trim()
  if (explicit) return explicit.slice(0, 80)

  let t = String(opts.title || '').trim()
  if (!t) return ''
  // Drop already-structured titles so we don't nest them.
  if (t.includes(' / ')) {
    const segs = t.split(/\s*\/\s*/).map((s) => s.trim()).filter(Boolean)
    if (segs.length >= 2) {
      const last = segs[segs.length - 1]
      if (last && !/^\d{1,2}\/\d{1,2}$/.test(last)) return last.slice(0, 80)
    }
  }
  const loc = String(opts.location || '').trim()
  const contact = String(opts.contactName || '').trim()
  if (loc) t = t.replace(loc, ' ').trim()
  if (contact) t = t.replace(contact, ' ').trim()
  return t.replace(/\s+/g, ' ').trim().slice(0, 80)
}
