import { describe, expect, it } from 'vitest'
import {
  groupScheduleByHkDay,
  hkMonthRange,
  scheduleHubOverlapWhere,
  type ScheduleHubItem,
} from './schedule-hub'

function item(
  partial: Partial<ScheduleHubItem> & { id: string; startsAt: Date; endsAt?: Date | null }
): ScheduleHubItem {
  return {
    kind: 'SET',
    kindLabel: 'Set',
    title: partial.id,
    location: null,
    notes: null,
    completedAt: null,
    attachmentCount: 0,
    project: null,
    endsAt: null,
    ...partial,
  }
}

describe('schedule hub overlap', () => {
  it('builds prisma where that includes spans started before the range', () => {
    const from = new Date('2026-12-01T00:00:00+08:00')
    const to = new Date('2027-01-01T00:00:00+08:00')
    const where = scheduleHubOverlapWhere(from, to)
    expect(where.AND[0]).toEqual({ startsAt: { lt: to } })
    expect(JSON.stringify(where)).toContain('endsAt')
  })

  it('places multi-day items on each clipped calendar day', () => {
    const rows = [
      item({
        id: 'span',
        startsAt: new Date('2023-12-16T12:00:00+08:00'),
        endsAt: new Date('2026-12-16T18:00:00+08:00'),
      }),
      item({
        id: 'same-day',
        startsAt: new Date('2026-12-16T09:00:00+08:00'),
        endsAt: new Date('2026-12-16T10:00:00+08:00'),
      }),
    ]
    const month = hkMonthRange(2026, 12)
    const byDay = groupScheduleByHkDay(rows, month)
    const day16 = byDay.get('2026-12-16') || []
    expect(day16.map((x) => x.id).sort()).toEqual(['same-day', 'span'])
    expect(byDay.get('2026-12-01')?.some((x) => x.id === 'span')).toBe(true)
  })
})
