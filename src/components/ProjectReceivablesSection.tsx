'use client'

import Link from 'next/link'
import { useState } from 'react'
import { updateReceivableDueDate } from '@/app/actions/finance'
import { formatHkd } from '@/lib/money'
import { formatHkDate } from '@/lib/working-days'

export type ReceivableRow = {
  id: string
  label: string
  status: string
  amount: number
  paidAmount: number
  dueDate: string | null
}

function toDateInput(iso: string | null) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' })
}

export default function ProjectReceivablesSection({
  projectId,
  items,
  canEditDueDates,
}: {
  projectId: string
  items: ReceivableRow[]
  canEditDueDates: boolean
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)

  async function saveDue(id: string, value: string) {
    setPending(true)
    setError('')
    try {
      await updateReceivableDueDate(projectId, id, value || null)
      setEditingId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">應收帳（依報價期數）</h2>
          <p className="mt-1 text-xs text-zinc-500">
            各期應付日期用於生成付款通知（對比發出日：已到期未付／未到期餘數）。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/projects/${projectId}/finance-report/print`}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-800"
          >
            財務報告
          </Link>
          <Link
            href={`/projects/${projectId}/payment-notice/print`}
            className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white"
          >
            付款通知 PDF
          </Link>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="mt-2 text-sm text-zinc-500">尚無應收</p>
      ) : (
        <ul className="mt-3 divide-y divide-zinc-100 text-sm">
          {items.map((r) => {
            const remaining = Math.max(0, r.amount - r.paidAmount)
            const editing = editingId === r.id
            return (
              <li key={r.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-zinc-900">{r.label}</div>
                    <div className="mt-0.5 text-xs text-zinc-500">
                      狀態 {r.status} · 已付 {formatHkd(r.paidAmount)}／應收 {formatHkd(r.amount)} ·
                      尚欠 {formatHkd(remaining)}
                    </div>
                    <div className="mt-1 text-xs text-zinc-600">
                      應付日期 Due：{' '}
                      {r.dueDate ? formatHkDate(new Date(r.dueDate)) : '未設定'}
                    </div>
                  </div>
                  {canEditDueDates ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => setEditingId(editing ? null : r.id)}
                      className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200"
                    >
                      {editing ? '取消' : '改應付日'}
                    </button>
                  ) : null}
                </div>
                {editing && canEditDueDates ? (
                  <form
                    className="flex flex-wrap items-end gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const fd = new FormData(e.currentTarget)
                      void saveDue(r.id, String(fd.get('dueDate') || ''))
                    }}
                  >
                    <label className="text-xs">
                      <span className="mb-1 block text-zinc-500">應付日期（香港）</span>
                      <input
                        type="date"
                        name="dueDate"
                        defaultValue={toDateInput(r.dueDate)}
                        className="rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={pending}
                      className="rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      儲存
                    </button>
                  </form>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
    </section>
  )
}
