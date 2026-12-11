'use client'

import { useMemo, useState, type FormEvent } from 'react'
import EntitySelect from '@/components/EntitySelect'
import { PaymentMethodSelect } from '@/components/LedgerPaymentMethodField'
import { createLedgerRecurringRule } from '@/app/actions/ledger-recurring'
import {
  CATEGORY_PATH_SEP,
  MAX_CATEGORY_DEPTH,
  childrenAtPath,
  joinCategoryPath,
  type LedgerCategoryNode,
} from '@/lib/ledger-categories'
import { todayHkInput } from '@/components/finance-recurring-dates'

export default function FinanceRecurringRuleForm({
  projects,
  incomeCategoryTree,
  expenseCategoryTree,
  paymentMethodOptions,
  fundPoolOptions = [],
  entityOptions = [],
  multiCurrencyOn = false,
  currencyOptions = ['HKD'],
  baseCurrency = 'HKD',
  onCreated,
}: {
  projects: Array<{ id: string; code: string; title: string }>
  incomeCategoryTree: LedgerCategoryNode[]
  expenseCategoryTree: LedgerCategoryNode[]
  paymentMethodOptions: string[]
  fundPoolOptions?: string[]
  entityOptions?: Array<{ id: string; label: string; depth: number }>
  multiCurrencyOn?: boolean
  currencyOptions?: string[]
  baseCurrency?: string
  onCreated?: () => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE')
  const [pathParts, setPathParts] = useState<string[]>([])
  const [linkProject, setLinkProject] = useState(false)
  const [isPayable, setIsPayable] = useState(false)
  const [currency, setCurrency] = useState(baseCurrency)

  const tree = useMemo(
    () => (type === 'INCOME' ? incomeCategoryTree : expenseCategoryTree),
    [type, incomeCategoryTree, expenseCategoryTree]
  )
  const category = joinCategoryPath(pathParts)
  const selectedNodeChildren = childrenAtPath(tree, pathParts)
  const atLeaf =
    pathParts.length > 0 &&
    (selectedNodeChildren.length === 0 || pathParts.length >= MAX_CATEGORY_DEPTH)

  function levelOptions(levelIndex: number): LedgerCategoryNode[] {
    if (levelIndex === 0) return tree
    return childrenAtPath(tree, pathParts.slice(0, levelIndex))
  }

  function onLevelChange(levelIndex: number, value: string) {
    const next = pathParts.slice(0, levelIndex)
    if (value) next.push(value)
    setPathParts(next)
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setPending(true)
    setError('')
    try {
      if (!atLeaf) throw new Error('請選至末端分類')
      const fd = new FormData(form)
      fd.set('type', type)
      fd.set('category', category)
      fd.set('linkProject', linkProject ? '1' : '0')
      fd.set('isPayable', type === 'EXPENSE' && isPayable ? '1' : '0')
      await createLedgerRecurringRule(fd)
      form.reset()
      setType('EXPENSE')
      setPathParts([])
      setLinkProject(false)
      setIsPayable(false)
      setCurrency(baseCurrency)
      onCreated?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-3 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">類型</span>
          <select
            value={type}
            onChange={(e) => {
              setType(e.target.value as 'INCOME' | 'EXPENSE')
              setPathParts([])
              setIsPayable(false)
            }}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          >
            <option value="EXPENSE">支出</option>
            <option value="INCOME">收入</option>
          </select>
        </label>
        {multiCurrencyOn ? (
          <label className="block">
            <span className="mb-1 block text-xs text-zinc-500">幣種</span>
            <select
              name="currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
            >
              {currencyOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                  {c === baseCurrency ? '（本位）' : ''}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <input type="hidden" name="currency" value={baseCurrency || 'HKD'} />
        )}
      </div>

      {multiCurrencyOn && currency !== baseCurrency ? (
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">
            匯率（1 {currency} = ? {baseCurrency}）
          </span>
          <input
            name="fxRate"
            type="number"
            min="0.000001"
            step="any"
            placeholder="1"
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          />
        </label>
      ) : null}

      <label className="block">
        <span className="mb-1 block text-xs text-zinc-500">
          金額{multiCurrencyOn ? `（${currency}）` : '（HKD）'}
        </span>
        <input
          name="amount"
          type="number"
          min="0.01"
          step="0.01"
          required
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
        />
      </label>

      <div>
        <span className="mb-1 block text-xs text-zinc-500">分類（末端）</span>
        <div className="space-y-2">
          {Array.from({ length: MAX_CATEGORY_DEPTH }).map((_, levelIndex) => {
            const options = levelOptions(levelIndex)
            const show =
              levelIndex === 0 ||
              (pathParts.length >= levelIndex &&
                childrenAtPath(tree, pathParts.slice(0, levelIndex)).length > 0)
            if (!show || options.length === 0) return null
            return (
              <select
                key={`rec-cat-${levelIndex}`}
                value={pathParts[levelIndex] || ''}
                onChange={(e) => onLevelChange(levelIndex, e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
                required={levelIndex === 0}
              >
                <option value="">{`選擇第 ${levelIndex + 1} 層`}</option>
                {options.map((opt) => (
                  <option key={opt.name} value={opt.name}>
                    {opt.name}
                    {(opt.children || []).length > 0 ? ' ›' : ''}
                  </option>
                ))}
              </select>
            )
          })}
        </div>
        {pathParts.length > 0 ? (
          <p className="mt-1 text-[11px] text-zinc-500">
            已選：{pathParts.join(CATEGORY_PATH_SEP)}
            {!atLeaf ? '（請繼續選至末端）' : ''}
          </p>
        ) : null}
      </div>

      <label className="block">
        <span className="mb-1 block text-xs text-zinc-500">內容（簡述）</span>
        <input
          name="content"
          maxLength={40}
          placeholder="例如：辦公室租金、薪金"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">每</span>
          <input
            name="intervalCount"
            type="number"
            min={1}
            defaultValue={1}
            required
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">單位</span>
          <select
            name="intervalUnit"
            defaultValue="MONTH"
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          >
            <option value="DAY">日</option>
            <option value="WEEK">週</option>
            <option value="MONTH">月</option>
            <option value="YEAR">年</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">提前幾日提醒</span>
          <input
            name="remindDaysBefore"
            type="number"
            min={0}
            defaultValue={3}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">首次到期日</span>
          <input
            name="startDate"
            type="date"
            required
            defaultValue={todayHkInput()}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">結束日（可空＝持續）</span>
          <input
            name="endDate"
            type="date"
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          />
        </label>
      </div>

      <EntitySelect
        options={entityOptions}
        hint="選填。確認入帳時會帶入實體關聯。"
      />

      <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={linkProject}
            onChange={(e) => setLinkProject(e.target.checked)}
          />
          關聯項目（不勾＝公司恆常）
        </label>
        {linkProject ? (
          <select
            name="projectId"
            required
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          >
            <option value="">選擇項目</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.title}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {type === 'EXPENSE' ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isPayable}
            onChange={(e) => setIsPayable(e.target.checked)}
          />
          確認入帳時預設標記為應付款
        </label>
      ) : null}

      {fundPoolOptions.length > 0 ? (
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">資金池（可選）</span>
          <select
            name="fundPool"
            defaultValue=""
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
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

      <PaymentMethodSelect options={paymentMethodOptions} label="預設付款方式（可選）" />

      <label className="block">
        <span className="mb-1 block text-xs text-zinc-500">備註（可選）</span>
        <input name="note" className="w-full rounded-xl border border-zinc-200 px-3 py-2.5" />
      </label>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '儲存中…' : '建立規則'}
      </button>
    </form>
  )
}

