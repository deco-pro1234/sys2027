'use client'

import { useEffect, useId, useRef, useState } from 'react'

type SuggestOk = {
  ok: true
  rate: number
  asOf: string
  source: string
  from: string
  to: string
  note: string
}

/**
 * FX input with live mid-market reference.
 * Create: auto-fill suggested rate (leave unchanged = accept).
 * Edit: keep `initialRate` until user switches currency or clicks adopt.
 */
export default function FxRateField({
  currency,
  baseCurrency = 'HKD',
  name = 'fxRate',
  initialRate,
  className = 'w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm',
  labelClassName = 'block text-xs',
}: {
  currency: string
  baseCurrency?: string
  name?: string
  initialRate?: number | null
  className?: string
  labelClassName?: string
}) {
  const inputId = useId()
  const hasInitial = initialRate != null && Number(initialRate) > 0
  const [value, setValue] = useState(hasInitial ? String(initialRate) : '')
  const [suggest, setSuggest] = useState<SuggestOk | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const userEdited = useRef(false)
  const prevCurrency = useRef(currency)

  useEffect(() => {
    const from = String(currency || '').toUpperCase()
    const to = String(baseCurrency || 'HKD').toUpperCase()
    const currencyChanged = prevCurrency.current !== currency
    prevCurrency.current = currency

    if (currencyChanged) {
      userEdited.current = false
    }

    if (!from || from === to) {
      setValue('1')
      setSuggest(null)
      setError('')
      setLoading(false)
      return
    }

    const ac = new AbortController()
    setLoading(true)
    setError('')

    void (async () => {
      try {
        const res = await fetch(
          `/api/finance/fx-suggest?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
          { signal: ac.signal, cache: 'no-store' }
        )
        const data = (await res.json()) as SuggestOk | { ok: false; error?: string }
        if (!res.ok || !data.ok) {
          throw new Error(
            !data.ok && 'error' in data ? data.error || '無法取得匯率' : '無法取得匯率'
          )
        }
        setSuggest(data)
        const shouldAutoFill =
          !userEdited.current && (!hasInitial || currencyChanged)
        if (shouldAutoFill) {
          setValue(String(data.rate))
        }
        setError('')
      } catch (err) {
        if (ac.signal.aborted) return
        setSuggest(null)
        setError(err instanceof Error ? err.message : '無法取得參考匯率')
        if (!hasInitial && !userEdited.current) setValue('')
      } finally {
        if (!ac.signal.aborted) setLoading(false)
      }
    })()

    return () => ac.abort()
  }, [currency, baseCurrency, hasInitial])

  const adopted =
    suggest && value !== '' && Number(value) === Number(suggest.rate)

  return (
    <label className={labelClassName} htmlFor={inputId}>
      <span className="mb-1 block text-zinc-500">
        匯率（1 {currency} = ? {baseCurrency}）
        {loading ? <span className="ml-1 text-[10px] text-zinc-400">載入中</span> : null}
      </span>
      <input
        id={inputId}
        name={name}
        type="number"
        min="0.000001"
        step="any"
        required
        value={value}
        onChange={(e) => {
          userEdited.current = true
          setValue(e.target.value)
        }}
        placeholder="參考匯率"
        className={className}
      />
      {suggest ? (
        <span className="mt-1 block text-[11px] text-zinc-500">
          {suggest.note}
          {adopted ? (
            <span className="text-zinc-600"> · 不更改即採用</span>
          ) : (
            <>
              {' · '}
              <button
                type="button"
                className="font-semibold text-zinc-800 underline"
                onClick={() => {
                  userEdited.current = false
                  setValue(String(suggest.rate))
                }}
              >
                採用參考匯率
              </button>
            </>
          )}
        </span>
      ) : null}
      {error && !suggest ? (
        <span className="mt-1 block text-[11px] text-amber-700">
          {error}。請手動填寫匯率。
        </span>
      ) : null}
    </label>
  )
}
