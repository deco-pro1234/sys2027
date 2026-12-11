'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateLedgerCurrencyMeta } from '@/app/actions/finance'

/** Post-save correction of currency / FX / fund pool. */
export default function LedgerCurrencyMetaField({
  ledgerEntryId,
  currency,
  fxRate,
  fundPool,
  currencyOptions = ['HKD'],
  fundPoolOptions = [],
  baseCurrency = 'HKD',
  canManage,
  multiCurrencyOn = false,
}: {
  ledgerEntryId: string
  currency: string | null | undefined
  fxRate?: number | null
  fundPool?: string | null
  currencyOptions?: string[]
  fundPoolOptions?: string[]
  baseCurrency?: string
  canManage: boolean
  multiCurrencyOn?: boolean
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [draftCurrency, setDraftCurrency] = useState(currency || baseCurrency)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  if (!multiCurrencyOn && fundPoolOptions.length === 0) return null
  if (!canManage && !currency && !fundPool) return null

  if (!editing) {
    return (
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-600">
        <span className="font-semibold text-zinc-500">幣種／資金池</span>
        <span>
          {currency || 'HKD'}
          {fxRate != null && fxRate !== 1 ? ` · 匯率 ${fxRate}` : ''}
          {fundPool ? ` · ${fundPool}` : ''}
        </span>
        {canManage ? (
          <button
            type="button"
            onClick={() => {
              setDraftCurrency(currency || baseCurrency)
              setEditing(true)
              setError('')
            }}
            className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-zinc-700"
          >
            更改
          </button>
        ) : null}
      </div>
    )
  }

  return (
    <form
      className="mt-2 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-2"
      onSubmit={(e) => {
        e.preventDefault()
        void (async () => {
          setPending(true)
          setError('')
          try {
            const fd = new FormData(e.currentTarget)
            await updateLedgerCurrencyMeta(ledgerEntryId, fd)
            setEditing(false)
            router.refresh()
          } catch (err) {
            setError(err instanceof Error ? err.message : '儲存失敗')
          } finally {
            setPending(false)
          }
        })()
      }}
    >
      <div className="text-[11px] font-semibold text-zinc-500">幣種／匯率／資金池（可後改）</div>
      <div className="grid gap-2 sm:grid-cols-2">
        {multiCurrencyOn ? (
          <label className="text-xs">
            <span className="mb-1 block text-zinc-500">幣種</span>
            <select
              name="currency"
              value={draftCurrency}
              onChange={(e) => setDraftCurrency(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-sm"
            >
              {currencyOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <input type="hidden" name="currency" value={currency || 'HKD'} />
        )}
        {multiCurrencyOn && draftCurrency !== baseCurrency ? (
          <label className="text-xs">
            <span className="mb-1 block text-zinc-500">匯率</span>
            <input
              name="fxRate"
              type="number"
              min="0.000001"
              step="any"
              defaultValue={fxRate ?? 1}
              className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-sm"
            />
          </label>
        ) : null}
        {fundPoolOptions.length > 0 ? (
          <label className="text-xs sm:col-span-2">
            <span className="mb-1 block text-zinc-500">資金池</span>
            <select
              name="fundPool"
              defaultValue={fundPool || ''}
              className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-sm"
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
      </div>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
        >
          儲存
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setEditing(false)}
          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700"
        >
          取消
        </button>
      </div>
    </form>
  )
}
