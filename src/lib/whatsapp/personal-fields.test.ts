import { describe, expect, it } from 'vitest'
import {
  extractPersonalDueAt,
  extractPersonalLedgerFields,
  extractRemindBeforeMinutes,
  stripDuePhrasesFromTitle,
} from './personal-fields'

describe('personal-fields', () => {
  it('parses relative due dates/times and strips them from titles', () => {
    const due = extractPersonalDueAt('明天 15:00 交租')
    expect(due).toBeTruthy()
    expect(due!.getHours() === 15 || due!.toISOString().includes('07:00')).toBeTruthy()
    expect(stripDuePhrasesFromTitle('明天 15:00 交租 提前1小時')).toBe('交租')
  })

  it('parses remind-before minutes', () => {
    expect(extractRemindBeforeMinutes('提前1小時')).toBe(60)
    expect(extractRemindBeforeMinutes('提前 2 日')).toBe(2880)
    expect(extractRemindBeforeMinutes('提前30分鐘')).toBe(30)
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

  it('parses personal ledger currency fx and fund pool', () => {
    const usd = extractPersonalLedgerFields('支出 100 USD 午餐')
    expect(usd.amount).toBe(100)
    expect(usd.currency).toBe('USD')
    expect(usd.category).toMatch(/午餐/)
    expect(usd.category).not.toMatch(/USD|美金/i)

    const cny = extractPersonalLedgerFields('支 500 人民幣 交通 匯率 1.08')
    expect(cny.amount).toBe(500)
    expect(cny.currency).toBe('CNY')
    expect(cny.fxRate).toBe(1.08)

    const income = extractPersonalLedgerFields('收咗 2000 美金入私人銀行')
    expect(income.type).toBe('INCOME')
    expect(income.amount).toBe(2000)
    expect(income.currency).toBe('USD')
    expect(income.fundPool).toBe('私人銀行')
  })
})
