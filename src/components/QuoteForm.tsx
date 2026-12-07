'use client'

import { useMemo, useState, useTransition } from 'react'
import { isRedirectError } from 'next/dist/client/components/redirect-error'
import { formatHkd } from '@/lib/money'

export type QuoteFormLine = {
  description: string
  quantity: number
  unitPrice: number
}

type Props = {
  action: (formData: FormData) => Promise<void>
  submitLabel: string
  initial?: {
    title?: string
    notes?: string | null
    customerId?: string | null
    customerName?: string
    customerPhone?: string
    lines?: QuoteFormLine[]
  }
  customers?: Array<{ id: string; name: string; phone: string | null }>
}

export default function QuoteForm({ action, submitLabel, initial, customers = [] }: Props) {
  const [title, setTitle] = useState(initial?.title || '')
  const [notes, setNotes] = useState(initial?.notes || '')
  const [customerId, setCustomerId] = useState(initial?.customerId || '')
  const [customerName, setCustomerName] = useState(initial?.customerName || '')
  const [customerPhone, setCustomerPhone] = useState(initial?.customerPhone || '')
  const [lines, setLines] = useState<QuoteFormLine[]>(
    initial?.lines?.length
      ? initial.lines
      : [{ description: '', quantity: 1, unitPrice: 0 }]
  )
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const total = useMemo(
    () => lines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0), 0),
    [lines]
  )

  function updateLine(index: number, patch: Partial<QuoteFormLine>) {
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }

  function onCustomerPick(id: string) {
    setCustomerId(id)
    const found = customers.find((c) => c.id === id)
    if (found) {
      setCustomerName(found.name)
      setCustomerPhone(found.phone || '')
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    const formData = new FormData(e.currentTarget)
    formData.set('linesJson', JSON.stringify(lines))
    startTransition(async () => {
      try {
        await action(formData)
      } catch (err) {
        if (isRedirectError(err)) throw err
        setError(err instanceof Error ? err.message : '儲存失敗')
      }
    })
  }

  const inputClass =
    'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-zinc-900'

  return (
    <form onSubmit={onSubmit} className="space-y-6 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            報價標題
          </label>
          <input
            name="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={inputClass}
            required
            placeholder="例如：旺角舖位裝修工程"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            既有客戶（可選）
          </label>
          <select
            value={customerId}
            onChange={(e) => onCustomerPick(e.target.value)}
            className={inputClass}
          >
            <option value="">新客戶／手填</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input type="hidden" name="customerId" value={customerId} />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            客戶電話
          </label>
          <input
            name="customerPhone"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            className={inputClass}
            placeholder="8529xxxxxxx"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            客戶名稱
          </label>
          <input
            name="customerName"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className={inputClass}
            placeholder="公司或聯絡人"
          />
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">明細行</label>
          <button
            type="button"
            onClick={() => setLines((prev) => [...prev, { description: '', quantity: 1, unitPrice: 0 }])}
            className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-700"
          >
            加一行
          </button>
        </div>
        <div className="space-y-3">
          {lines.map((line, index) => (
            <div key={index} className="grid gap-2 rounded-xl border border-zinc-100 bg-zinc-50 p-3 sm:grid-cols-12">
              <input
                value={line.description}
                onChange={(e) => updateLine(index, { description: e.target.value })}
                className={`${inputClass} sm:col-span-6`}
                placeholder="工作項目說明"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={line.quantity}
                onChange={(e) => updateLine(index, { quantity: Number(e.target.value) })}
                className={`${inputClass} sm:col-span-2`}
                placeholder="數量"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={line.unitPrice}
                onChange={(e) => updateLine(index, { unitPrice: Number(e.target.value) })}
                className={`${inputClass} sm:col-span-3`}
                placeholder="單價"
              />
              <button
                type="button"
                onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                className="rounded-lg text-xs font-semibold text-red-600 sm:col-span-1"
                disabled={lines.length <= 1}
              >
                刪
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3 text-right text-sm font-semibold text-zinc-900">合計 {formatHkd(total)}</div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">備註</label>
        <textarea
          name="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className={inputClass}
          placeholder="條款、工期、注意事項"
        />
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '儲存中…' : submitLabel}
      </button>
    </form>
  )
}
