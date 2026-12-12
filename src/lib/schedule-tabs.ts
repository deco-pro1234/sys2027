import { hkDayStart, hkParts } from '@/lib/schedule-hub'

/** Schedule hub status tabs (match project/finance style). */
export const SCHEDULE_STATUS_TABS = ['open', 'overdue', 'completed', 'all'] as const

export type ScheduleStatusTab = (typeof SCHEDULE_STATUS_TABS)[number]

export const SCHEDULE_STATUS_TAB_LABELS: Record<ScheduleStatusTab, string> = {
  open: '進行中',
  overdue: '已逾期',
  completed: '已完成',
  all: '全部',
}

export type ScheduleItemStatus = 'open' | 'overdue' | 'completed'

export function parseScheduleStatusTab(
  raw: string | null | undefined
): ScheduleStatusTab {
  const v = String(raw || '').trim()
  if (v === 'overdue' || v === 'completed' || v === 'all' || v === 'open') return v
  return 'open'
}

/** Start of today in Asia/Hong_Kong as a Date. */
export function scheduleTodayStart(now = new Date()) {
  const t = hkParts(now)
  return hkDayStart(t.year, t.month, t.day)
}

export function classifyScheduleItemStatus(
  item: {
    completedAt: Date | string | null
    startsAt: Date | string
    endsAt?: Date | string | null
  },
  todayStart: Date = scheduleTodayStart()
): ScheduleItemStatus {
  if (item.completedAt) return 'completed'
  const start =
    item.startsAt instanceof Date ? item.startsAt : new Date(item.startsAt)
  if (Number.isNaN(start.getTime())) return 'open'
  const endRaw = item.endsAt
  const end = endRaw
    ? endRaw instanceof Date
      ? endRaw
      : new Date(endRaw)
    : null
  // Still running / upcoming if the effective end is today or later.
  // (Previously: startsAt < today ⇒ 逾期, which hid multi-day overlapping work.)
  const effectiveEnd =
    end && !Number.isNaN(end.getTime()) ? end : start
  if (effectiveEnd.getTime() < todayStart.getTime()) return 'overdue'
  return 'open'
}

export function filterScheduleItemsByStatus<
  T extends {
    completedAt: Date | string | null
    startsAt: Date | string
    endsAt?: Date | string | null
  },
>(items: T[], tab: ScheduleStatusTab, todayStart: Date = scheduleTodayStart()): T[] {
  if (tab === 'all') return items
  return items.filter((item) => classifyScheduleItemStatus(item, todayStart) === tab)
}

export function countScheduleItemsByStatus<
  T extends {
    completedAt: Date | string | null
    startsAt: Date | string
    endsAt?: Date | string | null
  },
>(items: T[], todayStart: Date = scheduleTodayStart()): Record<ScheduleStatusTab, number> {
  const counts: Record<ScheduleStatusTab, number> = {
    open: 0,
    overdue: 0,
    completed: 0,
    all: items.length,
  }
  for (const item of items) {
    counts[classifyScheduleItemStatus(item, todayStart)] += 1
  }
  return counts
}

export function scheduleStatusLabel(status: ScheduleItemStatus) {
  if (status === 'completed') return '已完成'
  if (status === 'overdue') return '已逾期'
  return '進行中'
}

/** Build /schedule href preserving range/view query while switching status tab. */
export function buildScheduleStatusHref(
  tab: ScheduleStatusTab,
  params: {
    view?: string
    mode?: string
    month?: string
    from?: string
    to?: string
    months?: string | number
  }
) {
  const qs = new URLSearchParams()
  const view = params.view === 'calendar' ? 'calendar' : 'list'
  const mode = params.mode === 'range' || params.mode === 'ahead' ? params.mode : 'month'
  qs.set('view', view)
  qs.set('mode', mode)
  if (mode === 'month' && params.month) qs.set('month', params.month)
  if (mode === 'range') {
    if (params.from) qs.set('from', params.from)
    if (params.to) qs.set('to', params.to)
  }
  if (mode === 'ahead' && params.months != null) qs.set('months', String(params.months))
  if (tab !== 'open') qs.set('status', tab)
  return `/schedule?${qs.toString()}`
}
