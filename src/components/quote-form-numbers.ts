/** Avoid sticky leading 0 in controlled numeric fields (e.g. 024000). */
export function displayNumber(value: number, emptyWhenZero = true) {
  if (!Number.isFinite(value)) return ''
  if (emptyWhenZero && value === 0) return ''
  return String(value)
}

export function parseNumberInput(raw: string) {
  const cleaned = raw.replace(/[^\d.]/g, '')
  if (!cleaned || cleaned === '.') return 0
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : 0
}
