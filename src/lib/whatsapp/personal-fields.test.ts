import { describe, expect, it } from 'vitest'
import {
  extractPersonalDueAt,
  extractPersonalLedgerFields,
  stripDuePhrasesFromTitle,
} from './personal-fields'

describe('personal-fields', () => {
  it('parses relative due dates and strips them from titles', () => {
    const due = extractPersonalDueAt('明天交租')
    expect(due).toBeTruthy()
    expect(stripDuePhrasesFromTitle('明天交租')).toBe('交租')
  })

  it('parses personal ledger amount/type/category', () => {
    const r = extractPersonalLedgerFields('支出 88 午餐')
    expect(r.type).toBe('EXPENSE')
    expect(r.amount).toBe(88)
    expect(r.category).toMatch(/午餐/)
    expect(r.missing).toEqual([])

    const income = extractPersonalLedgerFields('收入 5000')
    expect(income.type).toBe('INCOME')
    expect(income.amount).toBe(5000)
  })
})
