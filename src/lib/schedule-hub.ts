import { prisma } from '@/lib/prisma'
import { scheduleKindLabel } from '@/lib/schedule'

export type ScheduleHubMode = 'month' | 'range' | 'ahead'

export type ScheduleHubItem = {
  id: string
  kind: string
  kindLabel: string
  title: string
  location: string | null
  notes: string | null
  startsAt: Date
  endsAt: Date | null
  completedAt: Date | null
  attachmentCount: number
  project: {
    id: string
    code: string
    title: string
    status: string
  } | null
}

function hkParts(d: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00'
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')),
    minute: Number(get('minute')),
  }
}

/** Start of calendar day in HKT as UTC Date. */
export function hkDayStart(year: number, month: number, day: number) {
  return new Date(
    `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T00:00:00+08:00`
  )
}

export function hkMonthRange(year: number, month: number) {
  const from = hkDayStart(year, month, 1)
  const nextMonth = month === 12 ? 1 : month + 1
  const nextYear = month === 12 ? year + 1 : year
  const to = hkDayStart(nextYear, nextMonth, 1)
  return { from, to }
}

export function parseYmd(raw: string | null | undefined) {
  const m = String(raw || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
}

export function resolveScheduleHubRange(opts: {
  mode: ScheduleHubMode
  month?: string | null // YYYY-MM
  from?: string | null
  to?: string | null
  monthsAhead?: number
  now?: Date
}) {
  const now = opts.now || new Date()
  const today = hkParts(now)

  if (opts.mode === 'month') {
    const ym = String(opts.month || '').match(/^(\d{4})-(\d{2})$/)
    const year = ym ? Number(ym[1]) : today.year
    const month = ym ? Number(ym[2]) : today.month
    const { from, to } = hkMonthRange(year, month)
    return {
      mode: 'month' as const,
      from,
      to,
      label: `${year}年${month}月`,
      year,
      month,
    }
  }

  if (opts.mode === 'range') {
    const a = parseYmd(opts.from) || { year: today.year, month: today.month, day: today.day }
    const b = parseYmd(opts.to) || a
    let from = hkDayStart(a.year, a.month, a.day)
    let toExclusive = hkDayStart(b.year, b.month, b.day)
    // inclusive end day → next day start
    toExclusive = new Date(toExclusive.getTime() + 24 * 60 * 60 * 1000)
    if (toExclusive <= from) {
      toExclusive = new Date(from.getTime() + 24 * 60 * 60 * 1000)
    }
    return {
      mode: 'range' as const,
      from,
      to: toExclusive,
      label: `${opts.from || ''} ~ ${opts.to || ''}`,
      year: a.year,
      month: a.month,
    }
  }

  const n = Math.min(24, Math.max(1, Number(opts.monthsAhead) || 3))
  const from = hkDayStart(today.year, today.month, today.day)
  const endMonth = today.month + n
  const endYear = today.year + Math.floor((endMonth - 1) / 12)
  const month = ((endMonth - 1) % 12) + 1
  const to = hkDayStart(endYear, month, 1)
  return {
    mode: 'ahead' as const,
    from,
    to,
    label: `今日起未來 ${n} 個月`,
    year: today.year,
    month: today.month,
    monthsAhead: n,
  }
}

/**
 * Interval overlap with [from, to):
 * - with endsAt: startsAt < to AND endsAt >= from
 * - without endsAt: startsAt in [from, to)
 *
 * Important: do NOT filter only by startsAt — multi-day / overlapping slots that
 * started earlier (or have a wrong early start) would vanish from the hub.
 */
export function scheduleHubOverlapWhere(from: Date, to: Date) {
  return {
    AND: [
      { startsAt: { lt: to } },
      {
        OR: [
          { endsAt: { gte: from } },
          { AND: [{ endsAt: null }, { startsAt: { gte: from } }] },
        ],
      },
    ],
  }
}

export async function listScheduleHubItems(from: Date, to: Date): Promise<ScheduleHubItem[]> {
  const rows = await prisma.scheduleItem.findMany({
    where: scheduleHubOverlapWhere(from, to),
    include: {
      project: { select: { id: true, code: true, title: true, status: true } },
      _count: { select: { attachments: true } },
    },
    orderBy: [{ startsAt: 'asc' }, { sortOrder: 'asc' }],
  })

  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    kindLabel: scheduleKindLabel(row.kind),
    title: row.title,
    location: row.location,
    notes: row.notes,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    completedAt: row.completedAt,
    attachmentCount: row._count.attachments,
    project: row.project,
  }))
}

function hkDateKey(d: Date) {
  const p = hkParts(d)
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

/** Add one HKT calendar day (via noon anchor to avoid DST edge cases; HKT has none). */
function addHkCalendarDays(year: number, month: number, day: number, delta: number) {
  const noon = new Date(
    `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T12:00:00+08:00`
  )
  noon.setTime(noon.getTime() + delta * 24 * 60 * 60 * 1000)
  return hkParts(noon)
}

/**
 * Group items onto every HKT day they overlap (not only startsAt day).
 * Optional clipRange limits expansion (e.g. visible calendar month) so
 * corrupt multi-year spans still show on days inside the view.
 */
export function groupScheduleByHkDay<T extends ScheduleHubItem>(
  items: T[],
  clipRange?: { from: Date; to: Date }
) {
  const map = new Map<string, T[]>()
  const clipFromKey = clipRange ? hkDateKey(clipRange.from) : null
  const clipToExclusiveKey = clipRange
    ? hkDateKey(new Date(clipRange.to.getTime() - 1))
    : null

  for (const item of items) {
    const startP = hkParts(item.startsAt)
    const endP = item.endsAt ? hkParts(item.endsAt) : startP
    let y = startP.year
    let m = startP.month
    let d = startP.day
    if (clipRange) {
      const clipStart = hkParts(clipRange.from)
      const startKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      const clipKey = `${clipStart.year}-${String(clipStart.month).padStart(2, '0')}-${String(clipStart.day).padStart(2, '0')}`
      if (startKey < clipKey) {
        y = clipStart.year
        m = clipStart.month
        d = clipStart.day
      }
    }
    for (let i = 0; i < 400; i++) {
      const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      if (clipFromKey && key < clipFromKey) {
        const next = addHkCalendarDays(y, m, d, 1)
        y = next.year
        m = next.month
        d = next.day
        continue
      }
      if (clipToExclusiveKey && key > clipToExclusiveKey) break
      const endKey = `${endP.year}-${String(endP.month).padStart(2, '0')}-${String(endP.day).padStart(2, '0')}`
      if (key > endKey) break

      const list = map.get(key) || []
      if (!list.some((x) => x.id === item.id)) list.push(item)
      map.set(key, list)

      if (key === endKey) break
      const next = addHkCalendarDays(y, m, d, 1)
      y = next.year
      m = next.month
      d = next.day
    }
  }
  return map
}

export function scheduleItemStartDayKey(item: { startsAt: Date }) {
  return hkDateKey(item.startsAt)
}

export function calendarCellsForMonth(year: number, month: number) {
  const first = hkDayStart(year, month, 1)
  const sun0 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Hong_Kong', weekday: 'short' }).format(first)
  )
  const startPad = sun0 < 0 ? 0 : sun0
  const next = month === 12 ? hkDayStart(year + 1, 1, 1) : hkDayStart(year, month + 1, 1)
  const dim = Math.round((next.getTime() - first.getTime()) / (24 * 60 * 60 * 1000))

  const cells: Array<{ date: string | null; day: number | null }> = []
  for (let i = 0; i < startPad; i++) cells.push({ date: null, day: null })
  for (let d = 1; d <= dim; d++) {
    cells.push({
      day: d,
      date: `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    })
  }
  while (cells.length % 7 !== 0) cells.push({ date: null, day: null })
  return cells
}

export { hkParts }
