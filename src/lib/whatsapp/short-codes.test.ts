import { describe, expect, it } from 'vitest'
import { matchShortCodeIntent } from './short-codes'

describe('matchShortCodeIntent', () => {
  it('maps P1 / P2 / P9 / P10 / P11', () => {
    expect(matchShortCodeIntent('P1')?.intent).toBe('company_finance_report')
    expect(matchShortCodeIntent('P2 P-2026-001')?.intent).toBe('project_finance_report')
    expect(matchShortCodeIntent('P9 ABC公司 本月')?.intent).toBe('entity_finance_report')
    expect(matchShortCodeIntent('P10 ABC公司')?.intent).toBe('list_entity_contacts')
    expect(matchShortCodeIntent('P11 九龍')?.intent).toBe('global_search')
  })

  it('does not treat P10 as P1', () => {
    const hit = matchShortCodeIntent('P10 ABC')
    expect(hit?.intent).toBe('list_entity_contacts')
    expect(hit?.notes).toMatch(/P10/i)
  })

  it('does not treat P11 as P1', () => {
    const hit = matchShortCodeIntent('P11 ABC')
    expect(hit?.intent).toBe('global_search')
    expect(hit?.fields.query).toBe('ABC')
  })

  it('extracts entityQuery for P10', () => {
    const hit = matchShortCodeIntent('P10 ABC公司')
    expect(hit?.fields.entityQuery).toBeTruthy()
    expect(String(hit?.fields.entityQuery)).toContain('ABC')
  })

  it('returns null for plain chat', () => {
    expect(matchShortCodeIntent('今日天氣點')).toBeNull()
  })

  it('maps personal M1–M4 and Chinese aliases', () => {
    expect(matchShortCodeIntent('個人')?.intent).toBe('personal_menu')
    expect(matchShortCodeIntent('個人記事 買禮物')?.intent).toBe('personal_note')
    expect(matchShortCodeIntent('M1 明天交租')?.fields.title).toMatch(/交租/)
    expect(matchShortCodeIntent('M2')?.intent).toBe('list_personal_notes')
    const ledger = matchShortCodeIntent('M3 支出 88 午餐')
    expect(ledger?.intent).toBe('personal_ledger')
    expect(Number(ledger?.fields.amount)).toBe(88)
    expect(matchShortCodeIntent('M4')?.intent).toBe('list_personal_ledger')

    const usd = matchShortCodeIntent('M3 支出 100 USD 午餐')
    expect(usd?.fields.currency).toBe('USD')
    expect(Number(usd?.fields.amount)).toBe(100)

    const pay = matchShortCodeIntent('U3 P-2026-001 訂金 金額 7800 幣種 USD 匯率 7.8')
    expect(pay?.intent).toBe('record_payment')
    expect(pay?.fields.currency).toBe('USD')
    expect(String(pay?.fields.fxRate)).toBe('7.8')
  })
})
