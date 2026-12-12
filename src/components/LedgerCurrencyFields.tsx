'use client'

import { useState } from 'react'

/** Compact currency + optional FX + fund pool fields for payment / meta forms. */
export default function LedgerCurrencyFields({
  multiCurrencyOn = false,
  currencyOptions = ['HKD'],
  baseCurrency = 'HKD',
  fundPoolOptions = [],
  defaultCurrency,
  defaultFundPool = '',
}: {
  multiCurrencyOn?: boolean
  currencyOptions?: string[]
  baseCurrency?: string
  fundPoolOptions?: string[]
  defaultCurrency?: string
  defaultFundPool?: string
}) {
  const [currency, setCurrency] = useState(defaultCurrency || baseCurrency)

  if (!multiCurrencyOn && fundPoolOptions.length === 0) return null

  return (
    <>
      {multiCurrencyOn ? (
        <label className="block text-xs">
          <span className="mb-1 block text-zinc-500">幣種</span>
          <select
            name="currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          >
            {currencyOptions.map((c) => (
              <option key={c} value={c}>
                {c}
                {c === baseCurrency ? '（本位）' : ''}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="currency" value={baseCurrency || 'HKD'} />
      )}
      {multiCurrencyOn && currency !== baseCurrency ? (
        <label className="block text-xs">
          <span className="mb-1 block text-zinc-500">
            匯率（1 {currency} = ? {baseCurrency}）
          </span>
          <input
            name="fxRate"
            type="number"
            min="0.000001"
            step="any"
            placeholder="1"
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          />
        </label>
      ) : null}
      {fundPoolOptions.length > 0 ? (
        <label className="block text-xs">
          <span className="mb-1 block text-zinc-500">資金池（可選）</span>
          <select
            name="fundPool"
            defaultValue={defaultFundPool}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          >
            <option value="">不指定</option>
            {fundPoolOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </>
  )
}
