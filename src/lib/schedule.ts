export const SCHEDULE_KINDS = [
  { value: 'SET', label: 'Set／進場搭建' },
  { value: 'STRIKE', label: '拆卸／離場' },
  { value: 'SHOW', label: '演出／活動進行' },
  { value: 'DELIVERY', label: '送貨／物料' },
  { value: 'OTHER', label: '其他工作' },
] as const

export type ScheduleKind = (typeof SCHEDULE_KINDS)[number]['value']

export function scheduleKindLabel(kind: string) {
  return SCHEDULE_KINDS.find((k) => k.value === kind)?.label || kind || '其他工作'
}

/**
 * Parse datetime-local as Asia/Hong_Kong wall time.
 * Accepts `YYYY-MM-DDTHH:mm` and iOS/Safari variants with seconds / fractional seconds.
 */
export function parseHkDatetimeLocal(raw: string): Date {
  const value = String(raw || '').trim()
  const m = value.match(
    /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/
  )
  if (!m) throw new Error('請填寫有效的日期時間')
  const sec = m[6] || '00'
  return new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${sec}+08:00`)
}

/** Rule: 開始時間不能晚於結束時間（可相等；結束可留空）. */
export const SCHEDULE_START_AFTER_END_MESSAGE = '開始時間不能晚於結束時間'

export function assertScheduleStartsNotAfterEnds(
  startsAt: Date,
  endsAt: Date | null | undefined
) {
  if (endsAt && startsAt.getTime() > endsAt.getTime()) {
    throw new Error(SCHEDULE_START_AFTER_END_MESSAGE)
  }
}

/** Client-side check for datetime-local string values (YYYY-MM-DDTHH:mm…). */
export function scheduleDatetimeOrderError(
  startsRaw: string,
  endsRaw: string
): string | null {
  const starts = String(startsRaw || '').trim()
  const ends = String(endsRaw || '').trim()
  if (!starts || !ends) return null
  try {
    assertScheduleStartsNotAfterEnds(
      parseHkDatetimeLocal(starts),
      parseHkDatetimeLocal(ends)
    )
    return null
  } catch (err) {
    return err instanceof Error ? err.message : SCHEDULE_START_AFTER_END_MESSAGE
  }
}

export function toHkDatetimeLocal(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00'
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}

export function formatHkRange(startsAt: Date, endsAt: Date | null) {
  const opts: Intl.DateTimeFormatOptions = {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }
  const start = startsAt.toLocaleString('zh-HK', opts)
  if (!endsAt) return start
  const sameDay =
    toHkDatetimeLocal(startsAt).slice(0, 10) === toHkDatetimeLocal(endsAt).slice(0, 10)
  if (sameDay) {
    const endTime = endsAt.toLocaleString('zh-HK', {
      timeZone: 'Asia/Hong_Kong',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    return `${start} – ${endTime}`
  }
  return `${start} – ${endsAt.toLocaleString('zh-HK', opts)}`
}
