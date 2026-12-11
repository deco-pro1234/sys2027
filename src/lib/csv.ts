/** Minimal CSV helpers (Excel-friendly UTF-8 BOM). */

export function stripBom(text: string) {
  return text.replace(/^\uFEFF/, '')
}

/** Parse one CSV line with RFC4180-ish quotes. */
export function parseCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cur += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
      continue
    }
    if (ch === ',') {
      out.push(cur)
      cur = ''
      continue
    }
    cur += ch
  }
  out.push(cur)
  return out.map((c) => c.trim())
}

export function splitCsvRows(text: string): string[] {
  const normalized = stripBom(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const rows: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i]
    if (ch === '"') {
      inQuotes = !inQuotes
      cur += ch
      continue
    }
    if (ch === '\n' && !inQuotes) {
      if (cur.trim() !== '') rows.push(cur)
      cur = ''
      continue
    }
    cur += ch
  }
  if (cur.trim() !== '') rows.push(cur)
  return rows
}

export function parseCsv(text: string): { headers: string[]; rows: string[][] } {
  const lines = splitCsvRows(text)
  if (!lines.length) return { headers: [], rows: [] }
  const headers = parseCsvLine(lines[0]).map((h) => h.trim())
  const rows = lines.slice(1).map(parseCsvLine)
  return { headers, rows }
}

export function csvEscape(value: string | number | null | undefined) {
  const s = value == null ? '' : String(value)
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function toCsvWithBom(headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((r) => r.map(csvEscape).join(',')),
  ]
  return `\uFEFF${lines.join('\n')}\n`
}

export function normalizeHeaderKey(raw: string) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[／/]/g, '')
}
