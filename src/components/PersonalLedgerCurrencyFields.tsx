'use client'

import { useState } from 'react'
import FxRateField from '@/components/FxRateField'

/** Currency + live FX for personal ledger create/edit forms. */
export default function PersonalLedgerCurrencyFields({
  multiCurrencyOn = false,
  currencyOptions = ['HKD'],
  baseCurrency = 'HKD',
  defaultCurrency,
  defaultFxRate,
  compact = false,
}: {
  multiCurrencyOn?: boolean
  currencyOptions?: string[]
  baseCurrency?: string
  defaultCurrency?: string
  defaultFxRate?: number | null
  compact?: boolean
}) {
  const [currency, setCurrency] = useState(defaultCurrency || baseCurrency)
  const selectClass = compact
    ? 'rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm'
    : 'rounded-xl border border-zinc-200 px-3 py-2.5 text-sm'
  const fxClass = compact
    ? 'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm'
    : 'w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm'

  if (!multiCurrencyOn) {
    return <input type="hidden" name="currency" value={baseCurrency || 'HKD'} />
  }

  return (
    <>
      <select
        name="currency"
        value={currency}
        onChange={(e) => setCurrency(e.target.value)}
        className={selectClass}
      >
        {currencyOptions.map((c) => (
          <option key={c} value={c}>
            {c}
            {c === baseCurrency ? '（本位）' : ''}
          </option>
        ))}
      </select>
      {currency !== baseCurrency ? (
        <FxRateField
          currency={currency}
          baseCurrency={baseCurrency}
          initialRate={defaultFxRate}
          className={fxClass}
          labelClassName={compact ? 'block text-xs sm:col-span-2' : 'block text-xs sm:col-span-2'}
        />
      ) : null}
    </>
  )
}
