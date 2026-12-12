import { describe, expect, it } from 'vitest'
import { parseHkDatetimeLocal } from './schedule'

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
})
