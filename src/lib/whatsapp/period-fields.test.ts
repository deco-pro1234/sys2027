import { describe, expect, it } from 'vitest'
import {
  companyPeriodPrintQuery,
  extractCompanyPeriodFields,
  extractMonthFields,
  resolveCompanyPeriodFromFields,
} from './period-fields'

describe('extractMonthFields', () => {
  it('parses YYYY-MM style', () => {
    expect(extractMonthFields('查 2026-12 報表')).toEqual({ month: '2026-12' })
  })

  it('parses Chinese month with year', () => {
    expect(extractMonthFields('2026年十二月財務報表')).toEqual({ month: '2026-12' })
  })

  it('parses relative months', () => {
    expect(extractMonthFields('本月')).toEqual({ monthOffset: 0 })
    expect(extractMonthFields('上月')).toEqual({ monthOffset: -1 })
    expect(extractMonthFields('下月')).toEqual({ monthOffset: 1 })
  })
})

describe('extractCompanyPeriodFields', () => {
  it('detects year mode', () => {
    expect(extractCompanyPeriodFields('2026年財務報表')).toMatchObject({
      mode: 'year',
      year: 2026,
    })
  })

  it('defaults to month mode for 本月', () => {
    expect(extractCompanyPeriodFields('本月財務報表')).toMatchObject({
      mode: 'month',
      monthOffset: 0,
    })
  })
})

describe('resolveCompanyPeriodFromFields / printQuery', () => {
  it('resolves explicit month field', () => {
    const period = resolveCompanyPeriodFromFields({ mode: 'month', month: '2026-03' })
    expect(period.label).toContain('2026')
    expect(period.label).toContain('3')
    expect(period.from.getTime()).toBeLessThan(period.to.getTime())
    expect(companyPeriodPrintQuery({ mode: 'month', month: '2026-03' })).toBe(
      'mode=month&year=2026&month=3'
    )
  })

  it('resolves year mode', () => {
    const period = resolveCompanyPeriodFromFields({ mode: 'year', year: 2026 })
    expect(period.label).toBe('2026 年')
    expect(companyPeriodPrintQuery({ mode: 'year', year: 2026 })).toBe('mode=year&year=2026')
  })
})
