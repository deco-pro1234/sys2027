'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { saveLedgerCategories } from '@/app/actions/company'
import {
  DEFAULT_LEDGER_EXPENSE_CATEGORIES,
  DEFAULT_LEDGER_INCOME_CATEGORIES,
  RECEIVABLE_INCOME_CATEGORY,
  formatCategoryLines,
  parseCategoryLines,
} from '@/lib/ledger-categories'

function CategoryEditor({
  title,
  hint,
  items,
  onChange,
  warnMissing,
}: {
  title: string
  hint: string
  items: string[]
  onChange: (next: string[]) => void
  warnMissing?: string | null
}) {
  const [draft, setDraft] = useState('')
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [editValue, setEditValue] = useState('')

  function addItem() {
    const s = draft.trim()
    if (!s) return
    if (items.includes(s)) {
      setDraft('')
      return
    }
    onChange([...items, s])
    setDraft('')
  }

  function startEdit(i: number) {
    setEditingIndex(i)
    setEditValue(items[i] || '')
  }

  function commitEdit() {
    if (editingIndex == null) return
    const s = editValue.trim()
    if (!s) {
      setEditingIndex(null)
      return
    }
    const next = [...items]
    if (next.some((x, idx) => idx !== editingIndex && x === s)) {
      setEditingIndex(null)
      return
    }
    next[editingIndex] = s
    onChange(next)
    setEditingIndex(null)
  }

  function removeAt(i: number) {
    onChange(items.filter((_, idx) => idx !== i))
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= items.length) return
    const next = [...items]
    const tmp = next[i]
    next[i] = next[j]
    next[j] = tmp
    onChange(next)
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-zinc-900">{title}</h2>
      <p className="mt-1 text-xs text-zinc-500">{hint}</p>

      {warnMissing ? (
        <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {warnMissing}
        </p>
      ) : null}

      <ul className="mt-3 divide-y divide-zinc-100 text-sm">
        {items.length === 0 ? (
          <li className="py-2 text-zinc-500">尚無分類（儲存前請至少新增一項）</li>
        ) : (
          items.map((item, i) => (
            <li key={`${item}-${i}`} className="flex flex-wrap items-center gap-2 py-2">
              {editingIndex === i ? (
                <>
                  <input
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-2"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        commitEdit()
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={commitEdit}
                    className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white"
                  >
                    儲存
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingIndex(null)}
                    className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold"
                  >
                    取消
                  </button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 font-medium text-zinc-900">{item}</span>
                  <button
                    type="button"
                    onClick={() => move(i, -1)}
                    className="rounded-lg border border-zinc-200 px-2 py-1 text-xs"
                    aria-label="上移"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    className="rounded-lg border border-zinc-200 px-2 py-1 text-xs"
                    aria-label="下移"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(i)}
                    className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold"
                  >
                    編輯
                  </button>
                  <button
                    type="button"
                    onClick={() => removeAt(i)}
                    className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700"
                  >
                    刪除
                  </button>
                </>
              )}
            </li>
          ))
        )}
      </ul>

      <div className="mt-3 flex flex-wrap gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="新增分類名稱"
          className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addItem()
            }
          }}
        />
        <button
          type="button"
          onClick={addItem}
          className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white"
        >
          新增
        </button>
      </div>
    </section>
  )
}

export default function FinanceCategorySettingsForm({
  initialIncome,
  initialExpense,
}: {
  initialIncome: string[]
  initialExpense: string[]
}) {
  const router = useRouter()
  const [income, setIncome] = useState(initialIncome)
  const [expense, setExpense] = useState(initialExpense)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')

  const incomeWarn = useMemo(() => {
    if (income.includes(RECEIVABLE_INCOME_CATEGORY)) return null
    return `建議保留「${RECEIVABLE_INCOME_CATEGORY}」，否則沖減應收入帳需人手勾選。`
  }, [income])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError('')
    setOk('')
    try {
      const fd = new FormData()
      fd.set('ledgerIncomeCategories', formatCategoryLines(income))
      fd.set('ledgerExpenseCategories', formatCategoryLines(expense))
      await saveLedgerCategories(fd)
      setOk('已儲存分類設置')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗')
    } finally {
      setPending(false)
    }
  }

  function resetDefaults() {
    setIncome([...DEFAULT_LEDGER_INCOME_CATEGORIES])
    setExpense([...DEFAULT_LEDGER_EXPENSE_CATEGORIES])
    setOk('')
    setError('')
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm text-zinc-500">
          收入與支出分類分開管理；入帳時只顯示對應清單。留空儲存會改回系統預設。
        </p>
        <button
          type="button"
          onClick={resetDefaults}
          className="rounded-xl border border-zinc-200 px-3 py-2 text-sm font-semibold text-zinc-800"
        >
          還原預設
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CategoryEditor
          title="收入分類"
          hint="入帳選「收入」時顯示。可增刪、改名、調整順序。"
          items={income}
          onChange={setIncome}
          warnMissing={incomeWarn}
        />
        <CategoryEditor
          title="支出分類"
          hint="入帳選「支出」時顯示。與收入分類完全獨立。"
          items={expense}
          onChange={setExpense}
        />
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-700">{ok}</p> : null}

      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '儲存中…' : '儲存分類設置'}
      </button>
    </form>
  )
}

/** Build initial lists from DB (custom or defaults). */
export function resolveInitialCategoryLists(
  incomeRaw: string | null | undefined,
  expenseRaw: string | null | undefined
) {
  const income = parseCategoryLines(incomeRaw)
  const expense = parseCategoryLines(expenseRaw)
  return {
    income: income.length > 0 ? income : [...DEFAULT_LEDGER_INCOME_CATEGORIES],
    expense: expense.length > 0 ? expense : [...DEFAULT_LEDGER_EXPENSE_CATEGORIES],
  }
}
