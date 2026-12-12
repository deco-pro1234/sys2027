import { describe, expect, it } from 'vitest'
import {
  buildLedgerQueryWhere,
  ledgerQuerySearchParams,
  normalizeLedgerQueryFilters,
} from './ledger-query-report'

describe('ledger-query-report filters', () => {
  it('normalizes empty and typed filters', () => {
    const f = normalizeLedgerQueryFilters({
      from: '2026-01-01',
      to: '2026-01-31',
      type: 'EXPENSE',
      paymentMethod: 'FPS',
      fundPool: '公司銀行',
      category: '材料',
      q: '九龍',
    })
    expect(f.type).toBe('EXPENSE')
    expect(f.paymentMethod).toBe('FPS')
    expect(f.q).toBe('九龍')
    expect(ledgerQuerySearchParams(f).get('category')).toBe('材料')
  })

  it('builds where with paymentMethod fundPool category and fuzzy q', () => {
    const f = normalizeLedgerQueryFilters({
      paymentMethod: '銀行轉賬',
      fundPool: '公司現金',
      category: '材料',
      q: 'ABC',
      type: 'INCOME',
    })
    const where = buildLedgerQueryWhere(f)
    expect(where.AND).toBeTruthy()
    const and = where.AND as object[]
    expect(JSON.stringify(and)).toContain('銀行轉賬')
    expect(JSON.stringify(and)).toContain('公司現金')
    expect(JSON.stringify(and)).toContain('材料')
    expect(JSON.stringify(and)).toContain('ABC')
    expect(JSON.stringify(and)).toContain('INCOME')
  })

  it('supports empty paymentMethod / fundPool sentinel', () => {
    const f = normalizeLedgerQueryFilters({
      paymentMethod: '__EMPTY__',
      fundPool: '__EMPTY__',
    })
    const where = buildLedgerQueryWhere(f)
    expect(JSON.stringify(where)).toContain('paymentMethod')
    expect(JSON.stringify(where)).toContain('fundPool')
  })

  it('AND-merges entity scope extraAnd', () => {
    const f = normalizeLedgerQueryFilters({ paymentMethod: 'FPS' })
    const where = buildLedgerQueryWhere(f, {
      extraAnd: [{ OR: [{ entityId: { in: ['e1', 'e2'] } }] }],
    })
    const s = JSON.stringify(where)
    expect(s).toContain('e1')
    expect(s).toContain('FPS')
  })
})
