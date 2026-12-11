import { describe, expect, it } from 'vitest'
import {
  buildQuoteTitle,
  formatQuoteTitleDate,
  inferProjectBrief,
} from '@/lib/quote-title'

describe('quote-title', () => {
  it('formats YYYY-MM-DD as D/M', () => {
    expect(formatQuoteTitleDate('2023-12-16')).toBe('16/12')
    expect(formatQuoteTitleDate('2026-02-03')).toBe('3/2')
    expect(formatQuoteTitleDate('')).toBe('')
  })

  it('builds title parts with slash separators', () => {
    expect(
      buildQuoteTitle({
        workDate: '2023-12-16',
        location: 'AWE Hall',
        contactName: 'AT - 威哥',
        projectBrief: 'Pipe & Darpe 工程',
      })
    ).toBe('16/12 / AWE Hall / AT - 威哥 / Pipe & Darpe 工程')
  })

  it('skips empty parts', () => {
    expect(
      buildQuoteTitle({
        workDate: '2023-12-16',
        location: 'AWE Hall',
        contactName: '',
        projectBrief: 'Pipe & Darpe 工程',
      })
    ).toBe('16/12 / AWE Hall / Pipe & Darpe 工程')
  })

  it('infers brief from freeform title', () => {
    expect(
      inferProjectBrief({
        title: 'AWE Hall AT-威哥 Pipe & Darpe 工程',
        location: 'AWE Hall',
        contactName: 'AT-威哥',
      })
    ).toBe('Pipe & Darpe 工程')
  })
})
