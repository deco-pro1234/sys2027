import { hkStartOfDay } from '@/lib/working-days'

/** List urgency bands relative to Hong Kong calendar day. */
export type DueUrgency = 'overdue' | 'within3' | 'within15'

const MS_DAY = 24 * 60 * 60 * 1000

function asDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Whole HKT calendar days from todayStart to due day's start (can be negative). */
export function hkCalendarDaysUntil(
  dueAt: Date | string | null | undefined,
  now: Date = new Date()
): number | null {
  const due = asDate(dueAt)
  if (!due) return null
  const today = hkStartOfDay(now).getTime()
  const dueDay = hkStartOfDay(due).getTime()
  return Math.round((dueDay - today) / MS_DAY)
}

/**
 * - overdue: before today
 * - within3 (紅): today .. today+3
 * - within15 (藍): today+4 .. today+15
 * - null: no due date, or more than 15 days out, or skipped (e.g. completed)
 */
export function classifyDueUrgency(
  dueAt: Date | string | null | undefined,
  opts?: { now?: Date; skip?: boolean }
): DueUrgency | null {
  if (opts?.skip) return null
  const days = hkCalendarDaysUntil(dueAt, opts?.now)
  if (days == null) return null
  if (days < 0) return 'overdue'
  if (days <= 3) return 'within3'
  if (days <= 15) return 'within15'
  return null
}

/** Full-row / card chrome for list items. */
export function dueUrgencyRowClass(urgency: DueUrgency | null | undefined): string {
  if (urgency === 'overdue') return 'bg-zinc-900 text-white'
  if (urgency === 'within3') return 'bg-red-50 text-red-900'
  if (urgency === 'within15') return 'bg-blue-50 text-blue-900'
  return ''
}

/** Title / primary text when not using full-row paint. */
export function dueUrgencyTitleClass(urgency: DueUrgency | null | undefined): string {
  if (urgency === 'overdue') return 'text-white'
  if (urgency === 'within3') return 'text-red-800'
  if (urgency === 'within15') return 'text-blue-800'
  return 'text-zinc-900'
}

/** Secondary meta text under urgency paint. */
export function dueUrgencyMetaClass(urgency: DueUrgency | null | undefined): string {
  if (urgency === 'overdue') return 'text-zinc-300'
  if (urgency === 'within3') return 'text-red-700/80'
  if (urgency === 'within15') return 'text-blue-700/80'
  return 'text-zinc-500'
}

export function dueUrgencyLabel(urgency: DueUrgency | null | undefined): string | null {
  if (urgency === 'overdue') return '已逾期'
  if (urgency === 'within3') return '即日／3 天內'
  if (urgency === 'within15') return '15 天內'
  return null
}
