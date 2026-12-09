'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { saveLedgerCategories } from '@/app/actions/company'
import {
  MAX_CATEGORY_DEPTH,
  RECEIVABLE_INCOME_CATEGORY,
  defaultExpenseTree,
  defaultIncomeTree,
  serializeCategoryTree,
  type LedgerCategoryNode,
} from '@/lib/ledger-categories'
import {
  CategoryTreeEditor,
  type EntityBindOption,
  type EntityL1BindingView,
} from '@/components/FinanceCategoryTreeEditor'
import { cloneTree } from '@/components/finance-category-tree-utils'

export type { EntityBindOption, EntityL1BindingView }

export default function FinanceCategorySettingsForm({
  initialIncome,
  initialExpense,
  entityOptions = [],
  entityBindings = [],
  canBindEntity = false,
}: {
  initialIncome: LedgerCategoryNode[]
  initialExpense: LedgerCategoryNode[]
  entityOptions?: EntityBindOption[]
  entityBindings?: EntityL1BindingView[]
  canBindEntity?: boolean
}) {
  const router = useRouter()
  const [income, setIncome] = useState(() => cloneTree(initialIncome))
  const [expense, setExpense] = useState(() => cloneTree(initialExpense))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')

  const incomeWarn = useMemo(() => {
    const flat = JSON.stringify(income)
    if (flat.includes(`"${RECEIVABLE_INCOME_CATEGORY}"`)) return null
    return `建議保留「${RECEIVABLE_INCOME_CATEGORY}」作為收入末端分類，否則沖減應收入帳需人手勾選。`
  }, [income])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError('')
    setOk('')
    try {
      const fd = new FormData()
      fd.set('ledgerIncomeCategories', serializeCategoryTree(income))
      fd.set('ledgerExpenseCategories', serializeCategoryTree(expense))
      await saveLedgerCategories(fd)
      setOk('已儲存多層分類設置')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗')
    } finally {
      setPending(false)
    }
  }

  function resetDefaults() {
    setIncome(defaultIncomeTree())
    setExpense(defaultExpenseTree())
    setOk('')
    setError('')
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm text-zinc-500">
          支援最多 {MAX_CATEGORY_DEPTH}{' '}
          層（例如：支出 → 材料 → 木材 → 進口）。有子分類的節點只作分組；真正入帳選末端分類。預設只顯示
          L1 名稱；↑↓ 調整同層順序（儲存後生效）；點 ▸ 展開子層，按「編輯」後才可改名／刪除／加子層。實體請在入帳時選。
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
        <CategoryTreeEditor
          title="收入分類（多層）"
          hint="入帳選「收入」時逐級選擇。可加子層至 L4。↑↓ 自訂同層排序；預設摺起，按「編輯」才可改。舊 L1 掛鉤僅過渡。"
          tree={income}
          onChange={setIncome}
          warnMissing={incomeWarn}
          ledgerType="INCOME"
          entityOptions={entityOptions}
          bindings={entityBindings}
          canBindEntity={canBindEntity}
        />
        <CategoryTreeEditor
          title="支出分類（多層）"
          hint="入帳選「支出」時逐級選擇。與收入分類完全獨立。↑↓ 自訂同層排序；預設摺起，按「編輯」才可改。舊 L1 掛鉤僅過渡。"
          tree={expense}
          onChange={setExpense}
          ledgerType="EXPENSE"
          entityOptions={entityOptions}
          bindings={entityBindings}
          canBindEntity={canBindEntity}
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
