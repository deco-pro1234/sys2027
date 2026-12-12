import { describe, expect, it } from 'vitest'
import { parseCsv, toCsvWithBom } from '@/lib/csv'
import { parseLedgerCsvText, parseLedgerType } from '@/lib/ledger-csv-import'

describe('csv', () => {
  it('parses quoted commas and BOM', () => {
    const text = '\uFEFF日期,備註\n2026-01-01,"a,b"\n'
    const { headers, rows } = parseCsv(text)
    expect(headers).toEqual(['日期', '備註'])
    expect(rows[0]).toEqual(['2026-01-01', 'a,b'])
  })

  it('writes BOM for Excel', () => {
    const out = toCsvWithBom(['a'], [['1']])
    expect(out.startsWith('\uFEFF')).toBe(true)
  })
})

describe('ledger csv import', () => {
  it('parses personal rows', () => {
    const text = [
      '日期,類型,金額,分類,備註',
      '2026-12-01,支出,88,午餐,堂食',
      '2026-12-02,INCOME,500,,',
    ].join('\n')
    const { rows, errors } = parseLedgerCsvText(text)
    expect(errors).toEqual([])
    expect(rows).toHaveLength(2)
    expect(rows[0].type).toBe('EXPENSE')
    expect(rows[0].amount).toBe(88)
    expect(rows[1].type).toBe('INCOME')
  })

  it('parses currency fundPool fxRate', () => {
    const text = [
      '日期,類型,金額,幣種,匯率,資金池,分類',
      '2026-12-01,支出,100,USD,7.8,公司銀行,行政',
    ].join('\n')
    const { rows, errors } = parseLedgerCsvText(text)
    expect(errors).toEqual([])
    expect(rows[0].currency).toBe('USD')
    expect(rows[0].fxRate).toBe(7.8)
    expect(rows[0].fundPool).toBe('公司銀行')
  })

  it('requires category for company mode', () => {
    const text = '日期,類型,金額\n2026-12-01,支出,10\n'
    const { errors } = parseLedgerCsvText(text, { requireCategory: true })
    expect(errors[0]?.message).toMatch(/分類/)
  })

  it('maps type aliases', () => {
    expect(parseLedgerType('收入')).toBe('INCOME')
    expect(parseLedgerType('expense')).toBe('EXPENSE')
  })
})
