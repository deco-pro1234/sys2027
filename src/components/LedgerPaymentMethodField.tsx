'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateLedgerPaymentMethod } from '@/app/actions/finance'

/** Post-save editable payment method (settlement detail — not locked with amount). */
export default function LedgerPaymentMethodField({
  ledgerEntryId,
  value,
  options,
  canManage,
}: {
  ledgerEntryId: string
  value: string | null
  options: string[]
  canManage: boolean
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value || '')
  const [custom, setCustom] = useState(
    value && !options.includes(value) ? value : ''
  )
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const inList = Boolean(value && options.includes(value))

  async function save(next: string | null) {
    setPending(true)
    setError('')
    try {
      const fd = new FormData()
      fd.set('paymentMethod', next || '')
      await updateLedgerPaymentMethod(ledgerEntryId, fd)
      setEditing(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗')
    } finally {
      setPending(false)
    }
  }

  if (!canManage && !value) return null

  if (!editing) {
    return (
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-600">
        <span className="font-semibold text-zinc-500">付款方式</span>
        <span>{value || '尚未填寫'}</span>
        {canManage ? (
          <button
            type="button"
            onClick={() => {
              setDraft(inList ? value || '' : value ? '__custom__' : '')
              setCustom(inList || !value ? '' : value || '')
              setEditing(true)
              setError('')
            }}
            className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-zinc-700"
          >
            {value ? '更改' : '補填'}
          </button>
        ) : null}
      </div>
    )
  }

  const selectValue = draft === '__custom__' || (custom && !options.includes(draft))
    ? '__custom__'
    : draft

  return (
    <div className="mt-2 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-2">
      <div className="text-[11px] font-semibold text-zinc-500">付款方式（可後補／修改）</div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[10rem] flex-1 text-xs">
          <select
            value={selectValue}
            disabled={pending}
            onChange={(e) => {
              const v = e.target.value
              if (v === '__custom__') {
                setDraft('__custom__')
              } else {
                setDraft(v)
                setCustom('')
              }
            }}
            className="w-full rounded-xl border border-zinc-200 px-2 py-1.5 text-sm"
          >
            <option value="">（未指定）</option>
            {options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
            <option value="__custom__">其他（自訂）</option>
          </select>
        </label>
        {selectValue === '__custom__' ? (
          <label className="min-w-[8rem] flex-1 text-xs">
            <input
              value={custom}
              disabled={pending}
              onChange={(e) => {
                setCustom(e.target.value)
                setDraft('__custom__')
              }}
              placeholder="自訂方式"
              maxLength={40}
              className="w-full rounded-xl border border-zinc-200 px-2 py-1.5 text-sm"
            />
          </label>
        ) : null}
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            void save(selectValue === '__custom__' ? custom.trim() || null : draft.trim() || null)
          }
          className="rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          {pending ? '…' : '儲存'}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setEditing(false)}
          className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700"
        >
          取消
        </button>
      </div>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  )
}

/** Select for mark-paid / collection forms (not on locked create-ledger form). */
export function PaymentMethodSelect({
  name = 'paymentMethod',
  options,
  defaultValue = '',
  required = false,
  label = '付款方式',
}: {
  name?: string
  options: string[]
  defaultValue?: string
  required?: boolean
  label?: string
}) {
  const initial = useMemo(() => {
    if (!defaultValue) return { mode: 'list' as const, list: '', custom: '' }
    if (options.includes(defaultValue)) {
      return { mode: 'list' as const, list: defaultValue, custom: '' }
    }
    return { mode: 'custom' as const, list: '__custom__', custom: defaultValue }
  }, [defaultValue, options])

  const [mode, setMode] = useState<'list' | 'custom'>(initial.mode)
  const [listValue, setListValue] = useState(initial.list)
  const [custom, setCustom] = useState(initial.custom)

  const submitted =
    mode === 'custom' ? custom.trim() : listValue === '__custom__' ? custom.trim() : listValue

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={submitted} />
      <label className="block text-xs">
        <span className="mb-1 block text-zinc-500">{label}</span>
        <select
          value={mode === 'custom' ? '__custom__' : listValue}
          required={required && mode !== 'custom'}
          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          onChange={(e) => {
            const v = e.target.value
            if (v === '__custom__') {
              setMode('custom')
              setListValue('__custom__')
            } else {
              setMode('list')
              setListValue(v)
              setCustom('')
            }
          }}
        >
          <option value="">{required ? '選擇付款方式' : '（未指定）'}</option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
          <option value="__custom__">其他（自訂）</option>
        </select>
      </label>
      {mode === 'custom' ? (
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          required={required}
          maxLength={40}
          placeholder="自訂付款方式"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
        />
      ) : null}
    </div>
  )
}
