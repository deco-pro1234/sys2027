import { describe, expect, it } from 'vitest'
import { matchShortCodeIntent } from './short-codes'

describe('matchShortCodeIntent', () => {
  it('maps P1 / P2 / P9 / P10', () => {
    expect(matchShortCodeIntent('P1')?.intent).toBe('company_finance_report')
    expect(matchShortCodeIntent('P2 P-2026-001')?.intent).toBe('project_finance_report')
    expect(matchShortCodeIntent('P9 ABC公司 本月')?.intent).toBe('entity_finance_report')
    expect(matchShortCodeIntent('P10 ABC公司')?.intent).toBe('list_entity_contacts')
  })

  it('does not treat P10 as P1', () => {
    const hit = matchShortCodeIntent('P10 ABC')
    expect(hit?.intent).toBe('list_entity_contacts')
    expect(hit?.notes).toMatch(/P10/i)
  })

  it('extracts entityQuery for P10', () => {
    const hit = matchShortCodeIntent('P10 ABC公司')
    expect(hit?.fields.entityQuery).toBeTruthy()
    expect(String(hit?.fields.entityQuery)).toContain('ABC')
  })

  it('returns null for plain chat', () => {
    expect(matchShortCodeIntent('今日天氣點')).toBeNull()
  })
})
