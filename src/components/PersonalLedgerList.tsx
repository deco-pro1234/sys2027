'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  deletePersonalLedgerEntry,
  updatePersonalLedgerEntry,
} from '@/app/actions/personal'
import { formatMoney } from '@/lib/money'

export type PersonalLedgerListItem = {
  id: string
  type: 'INCOME' | 'EXPENSE'
  amount: number
  currency: string
  category: string | null
  note: string | null
  fundPool: string | null
  dateInput: string
  dateLabel: string
  fundPoolOptions?: string[]
  multiCurrencyOn?: boolean
  currencyOptions?: string[]
  baseCurrency?: string
}

function LedgerRow({
  entry,
  fundPoolOptions = [],
  multiCurrencyOn = false,
  currencyOptions = ['HKD'],
  baseCurrency = 'HKD',
}: {
  entry: PersonalLedgerListItem
  fundPoolOptions?: string[]
  multiCurrencyOn?: boolean
  currencyOptions?: string[]
  baseCurrency?: string
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')

  return (
    <li className="py-3 text-sm">
      {!editing ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-medium text-zinc-900">
              {entry.type === 'INCOME' ? '收入' : '支出'}{' '}
              {formatMoney(entry.amount, entry.currency || 'HKD')}
              <span className="ml-1 text-xs font-semibold text-zinc-500">
                {entry.currency || 'HKD'}
              </span>
            </div>
            <div className="text-xs text-zinc-500">
              {entry.dateLabel}
              {entry.fundPool ? ` · 資金池 ${entry.fundPool}` : ''}
              {entry.category ? ` · ${entry.category}` : ''}
              {entry.note ? ` · ${entry.note}` : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setError('')
              setEditing(true)
            }}
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-800"
          >
            編輯
          </button>
        </div>
      ) : (
        <form
          className="grid gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 sm:grid-cols-2"
          action={(formData) => {
            startTransition(async () => {
              setError('')
              try {
                await updatePersonalLedgerEntry(entry.id, formData)
                setEditing(false)
                router.refresh()
              } catch (e) {
                setError(e instanceof Error ? e.message : '儲存失敗')
              }
            })
          }}
        >
          <select
            name="type"
            defaultValue={entry.type}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
          >
            <option value="EXPENSE">支出</option>
            <option value="INCOME">收入</option>
          </select>
          <input
            name="amount"
            required
            inputMode="decimal"
            defaultValue={entry.amount}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
          />
          {multiCurrencyOn ? (
            <select
              name="currency"
              defaultValue={entry.currency || baseCurrency}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
            >
              {currencyOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          ) : (
            <input type="hidden" name="currency" value={entry.currency || 'HKD'} />
          )}
          <input
            name="category"
            defaultValue={entry.category || ''}
            placeholder="分類（可選）"
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
          />
          <input
            type="date"
            name="date"
            required
            defaultValue={entry.dateInput}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
          />
          {fundPoolOptions.length > 0 ? (
            <select
              name="fundPool"
              defaultValue={entry.fundPool || ''}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
            >
              <option value="">資金池（可選）</option>
              {fundPoolOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          ) : null}
          <input
            name="note"
            defaultValue={entry.note || ''}
            placeholder="備註（可選）"
            className="sm:col-span-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
          />
          {error ? <p className="sm:col-span-2 text-xs text-red-600">{error}</p> : null}
          <div className="sm:col-span-2 flex flex-wrap gap-2">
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
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (
                  !confirm(
                    `刪除這筆${entry.type === 'INCOME' ? '收入' : '支出'} ${formatMoney(entry.amount, entry.currency || 'HKD')}？`
                  )
                ) {
                  return
                }
                startTransition(async () => {
                  await deletePersonalLedgerEntry(entry.id)
                  router.refresh()
                })
              }}
              className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700"
            >
              刪除
            </button>
          </div>
        </form>
      )}
    </li>
  )
}

export default function PersonalLedgerList({
  entries,
  fundPoolOptions = [],
  multiCurrencyOn = false,
  currencyOptions = ['HKD'],
  baseCurrency = 'HKD',
}: {
  entries: PersonalLedgerListItem[]
  fundPoolOptions?: string[]
  multiCurrencyOn?: boolean
  currencyOptions?: string[]
  baseCurrency?: string
}) {
  if (!entries.length) return <p className="text-sm text-zinc-500">尚無私帳</p>
  return (
    <ul className="divide-y divide-zinc-100">
      {entries.map((e) => (
        <LedgerRow
          key={e.id}
          entry={e}
          fundPoolOptions={fundPoolOptions}
          multiCurrencyOn={multiCurrencyOn}
          currencyOptions={currencyOptions}
          baseCurrency={baseCurrency}
        />
      ))}
    </ul>
  )
}
