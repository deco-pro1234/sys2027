import { describe, expect, it } from 'vitest'
import { classifyDueUrgency, hkCalendarDaysUntil } from './due-urgency'

describe('due-urgency', () => {
  const now = new Date('2026-12-12T10:00:00+08:00')

  it('counts HKT calendar days until due', () => {
    expect(hkCalendarDaysUntil('2026-12-12T23:59:00+08:00', now)).toBe(0)
    expect(hkCalendarDaysUntil('2026-12-15T09:00:00+08:00', now)).toBe(3)
    expect(hkCalendarDaysUntil('2026-12-27T09:00:00+08:00', now)).toBe(15)
    expect(hkCalendarDaysUntil('2026-12-11T09:00:00+08:00', now)).toBe(-1)
  })

  it('classifies overdue / within3 / within15', () => {
    expect(classifyDueUrgency('2026-12-11T12:00:00+08:00', { now })).toBe('overdue')
    expect(classifyDueUrgency('2026-12-12T12:00:00+08:00', { now })).toBe('within3')
    expect(classifyDueUrgency('2026-12-15T12:00:00+08:00', { now })).toBe('within3')
    expect(classifyDueUrgency('2026-12-16T12:00:00+08:00', { now })).toBe('within15')
    expect(classifyDueUrgency('2026-12-27T12:00:00+08:00', { now })).toBe('within15')
    expect(classifyDueUrgency('2026-12-28T12:00:00+08:00', { now })).toBeNull()
    expect(classifyDueUrgency(null, { now })).toBeNull()
    expect(classifyDueUrgency('2026-12-12T12:00:00+08:00', { now, skip: true })).toBeNull()
  })
})
