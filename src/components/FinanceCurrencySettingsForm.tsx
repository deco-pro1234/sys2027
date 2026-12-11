'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { saveLedgerCurrencySettings } from '@/app/actions/company'
import {
  CURRENCY_PRESETS,
  DEFAULT_BASE_CURRENCY,
  serializeAllowedCurrencies,
} from '@/lib/currency'

export default function FinanceCurrencySettingsForm({
  initialBase,
  initialAllowed,
}: {
  initialBase: string
  initialAllowed: string[]
}) {
  const router = useRouter()
  const [base, setBase] = useState(initialBase || DEFAULT_BASE_CURRENCY)
  const [text, setText] = useState(
    (initialAllowed.length ? initialAllowed : [DEFAULT_BASE_CURRENCY, 'USD', 'CNY']).join(
      '\n'
    )
  )
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError('')
    setOk(false)
    try {
      const fd = new FormData()
      fd.set('baseCurrency', base)
      fd.set('ledgerAllowedCurrencies', serializeAllowedCurrencies(text.split(/\r?\n/)))
      await saveLedgerCurrencySettings(fd)
      setOk(true)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div>
        <h2 className="text-sm font-semibold text-zinc-900">多幣種設定</h2>
        <p className="mt-1 text-xs text-zinc-500">
          需開通「多幣記帳／結算」板塊。本位幣用於合計／綜合結算；允許清單為入帳可選幣種（ISO，每行一個）。
        </p>
      </div>
      <form onSubmit={(e) => void onSubmit(e)} className="mt-3 space-y-3">
        <label className="block text-xs text-zinc-600">
          本位幣
          <select
            value={base}
            onChange={(e) => setBase(e.target.value)}
            className="mt-1 w-full max-w-xs rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          >
            {CURRENCY_PRESETS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-zinc-600">
          允許幣種
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2.5 font-mono text-sm"
            placeholder={CURRENCY_PRESETS.join('\n')}
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {pending ? '儲存中…' : '儲存多幣設定'}
          </button>
          {ok ? <span className="text-xs text-emerald-700">已儲存</span> : null}
          {error ? <span className="text-xs text-red-600">{error}</span> : null}
        </div>
      </form>
    </section>
  )
}
