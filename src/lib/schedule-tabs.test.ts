import { describe, expect, it } from 'vitest'
import {
  classifyScheduleItemStatus,
  countScheduleItemsByStatus,
  filterScheduleItemsByStatus,
  parseScheduleStatusTab,
  scheduleTodayStart,
} from './schedule-tabs'

describe('schedule-tabs', () => {
  const today = scheduleTodayStart(new Date('2026-12-12T04:00:00+08:00'))

  it('parses status tab with open default', () => {
    expect(parseScheduleStatusTab(undefined)).toBe('open')
    expect(parseScheduleStatusTab('overdue')).toBe('overdue')
    expect(parseScheduleStatusTab('nope')).toBe('open')
  })

  it('classifies completed / overdue / open', () => {
    expect(
      classifyScheduleItemStatus(
        { completedAt: '2026-12-01T00:00:00Z', startsAt: '2026-12-01T00:00:00+08:00' },
        today
      )
    ).toBe('completed')
    expect(
      classifyScheduleItemStatus(
        { completedAt: null, startsAt: '2026-12-01T00:00:00+08:00' },
        today
      )
    ).toBe('overdue')
    expect(
      classifyScheduleItemStatus(
        { completedAt: null, startsAt: '2026-12-20T00:00:00+08:00' },
        today
      )
    ).toBe('open')
  })

  it('filters and counts by status', () => {
    const items = [
      { id: '1', completedAt: null, startsAt: '2026-12-01T00:00:00+08:00' },
      { id: '2', completedAt: null, startsAt: '2026-12-20T00:00:00+08:00' },
      { id: '3', completedAt: '2026-12-10T00:00:00Z', startsAt: '2026-12-05T00:00:00+08:00' },
    ]
    expect(filterScheduleItemsByStatus(items, 'overdue', today)).toHaveLength(1)
    expect(filterScheduleItemsByStatus(items, 'open', today)).toHaveLength(1)
    expect(filterScheduleItemsByStatus(items, 'completed', today)).toHaveLength(1)
    expect(countScheduleItemsByStatus(items, today)).toEqual({
      open: 1,
      overdue: 1,
      completed: 1,
      all: 3,
    })
  })
})
