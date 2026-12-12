import { describe, expect, it } from 'vitest'
import {
  assertScheduleStartsNotAfterEnds,
  parseHkDatetimeLocal,
  scheduleDatetimeOrderError,
  SCHEDULE_START_AFTER_END_MESSAGE,
} from './schedule'

describe('parseHkDatetimeLocal', () => {
  it('parses standard datetime-local without seconds', () => {
    const d = parseHkDatetimeLocal('2026-12-16T12:00')
    expect(d.toISOString()).toBe(new Date('2026-12-16T12:00:00+08:00').toISOString())
  })

  it('parses iOS/Safari values with seconds', () => {
    const d = parseHkDatetimeLocal('2026-12-16T12:00:00')
    expect(d.toISOString()).toBe(new Date('2026-12-16T12:00:00+08:00').toISOString())
  })

  it('parses fractional seconds', () => {
    const d = parseHkDatetimeLocal('2026-12-16T12:00:00.000')
    expect(d.toISOString()).toBe(new Date('2026-12-16T12:00:00+08:00').toISOString())
  })

  it('rejects invalid input', () => {
    expect(() => parseHkDatetimeLocal('not-a-date')).toThrow('請填寫有效的日期時間')
  })

  it('enforces start not after end', () => {
    const start = parseHkDatetimeLocal('2026-12-16T18:00')
    const end = parseHkDatetimeLocal('2026-12-16T12:00')
    expect(() => assertScheduleStartsNotAfterEnds(start, end)).toThrow(
      SCHEDULE_START_AFTER_END_MESSAGE
    )
    expect(assertScheduleStartsNotAfterEnds(start, null)).toBeUndefined()
    expect(
      scheduleDatetimeOrderError('2026-12-16T18:00', '2026-12-16T12:00')
    ).toBe(SCHEDULE_START_AFTER_END_MESSAGE)
    expect(scheduleDatetimeOrderError('2026-12-16T12:00', '2026-12-16T18:00')).toBeNull()
  })
})
