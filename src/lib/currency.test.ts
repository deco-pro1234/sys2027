import { describe, expect, it } from 'vitest'
import {
  computeAmountBase,
  ledgerBaseAmount,
  resolveEntryFx,
  normalizeCurrencyCode,
} from '@/lib/currency'

describe('currency helpers', () => {
  it('forces HKD when module off', () => {
    const fx = resolveEntryFx({
      multiCurrencyOn: false,
      rawCurrency: 'USD',
      rawFxRate: '7.8',
      allowed: ['HKD', 'USD'],
      baseCurrency: 'HKD',
    })
    expect(fx.currency).toBe('HKD')
    expect(fx.fxRate).toBe(1)
    expect(fx.amountBaseFor(100)).toBe(100)
  })

  it('applies fx when module on', () => {
    const fx = resolveEntryFx({
      multiCurrencyOn: true,
      rawCurrency: 'USD',
      rawFxRate: '7.8',
      allowed: ['HKD', 'USD'],
      baseCurrency: 'HKD',
    })
    expect(fx.currency).toBe('USD')
    expect(computeAmountBase(100, fx.fxRate)).toBe(780)
  })

  it('rejects unknown currency', () => {
    expect(() =>
      resolveEntryFx({
        multiCurrencyOn: true,
        rawCurrency: 'XYZ',
        rawFxRate: '1',
        allowed: ['HKD'],
        baseCurrency: 'HKD',
      })
    ).toThrow(/允許/)
  })

  it('normalizes codes', () => {
    expect(normalizeCurrencyCode('usd')).toBe('USD')
    expect(ledgerBaseAmount({ amount: 10, amountBase: null })).toBe(10)
    expect(ledgerBaseAmount({ amount: 10, amountBase: 78 })).toBe(78)
  })
})
