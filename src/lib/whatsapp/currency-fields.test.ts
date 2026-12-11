import { describe, expect, it } from 'vitest'
import {
  extractCurrencyFields,
  formatFxPreviewLine,
  parseCantoneseTenths,
  stripCurrencyPhrases,
} from './currency-fields'

describe('currency-fields', () => {
  it('maps colloquial currency words to ISO', () => {
    expect(extractCurrencyFields('支出 100 美金 午餐').currency).toBe('USD')
    expect(extractCurrencyFields('收入 500 人民幣').currency).toBe('CNY')
    expect(extractCurrencyFields('幣種 USD').currency).toBe('USD')
    expect(extractCurrencyFields('港紙 200').currency).toBe('HKD')
  })

  it('parses fx rate including 七個八', () => {
    expect(extractCurrencyFields('匯率 7.8').fxRate).toBe(7.8)
    expect(parseCantoneseTenths('七個八')).toBe(7.8)
    expect(extractCurrencyFields('美金 匯率七個八').fxRate).toBe(7.8)
    expect(extractCurrencyFields('1 USD = 7.75').fxRate).toBe(7.75)
  })

  it('detects fund pools', () => {
    expect(extractCurrencyFields('收咗 2000 入私人銀行').fundPool).toBe('私人銀行')
    expect(extractCurrencyFields('資金池：公司現金').fundPool).toBe('公司現金')
  })

  it('strips currency phrases from leftover text', () => {
    const left = stripCurrencyPhrases('午餐 美金 匯率 7.8 私人銀行')
    expect(left).toMatch(/午餐/)
    expect(left).not.toMatch(/美金|匯率|私人銀行/)
  })

  it('formats preview with base approx', () => {
    const line = formatFxPreviewLine({
      amount: 100,
      currency: 'USD',
      fxRate: 7.8,
      baseCurrency: 'HKD',
      formatMoney: (n, c) => `${c || 'HKD'} ${n.toFixed(2)}`,
    })
    expect(line).toContain('USD 100.00')
    expect(line).toContain('HKD 780.00')
  })
})
