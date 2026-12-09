'use client'

import { useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import CollapsibleCreatePanel from '@/components/CollapsibleCreatePanel'
import EntitySelect from '@/components/EntitySelect'
import { PaymentMethodSelect } from '@/components/LedgerPaymentMethodField'
import {
  createLedgerRecurringRule,
  confirmRecurringOccurrence,
  skipRecurringOccurrenceAction,
  snoozeRecurringOccurrenceAction,
  toggleLedgerRecurringRule,
} from '@/app/actions/ledger-recurring'
import {
  CATEGORY_PATH_SEP,
  MAX_CATEGORY_DEPTH,
  childrenAtPath,
  joinCategoryPath,
  type LedgerCategoryNode,
} from '@/lib/ledger-categories'
import { formatHkd } from '@/lib/money'
import type { DueRecurringRow } from '@/lib/ledger-recurring'

export type RecurringRuleView = {
  id: string
  type: 'INCOME' | 'EXPENSE'
  category: string
  content: string | null
  amount: number
  active: boolean
  cadence: string
  nextDueLabel: string
  remindDaysBefore: number
  isPayable: boolean
  paymentMethod: string | null
  project: { id: string; code: string; title: string } | null
  occurrenceCount: number
}

function todayHkInput() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' })
}

function addDaysYmd(days: number) {
  const [y, m, d] = todayHkInput().split('-').map(Number)
  const base = new Date(Date.UTC(y, m - 1, d))
  base.setUTCDate(base.getUTCDate() + days)
  return `${base.getUTCFullYear()}-${String(base.getUTCMonth() + 1).padStart(2, '0')}-${String(
    base.getUTCDate()
  ).padStart(2, '0')}`
}

export default function FinanceRecurringPanel({
  canManage,
  canManageFinance,
  projects,
  incomeCategoryTree,
  expenseCategoryTree,
  paymentMethodOptions,
  dueItems,
  rules,
  entityOptions = [],
}: {
  canManage: boolean
  canManageFinance: boolean
  projects: Array<{ id: string; code: string; title: string }>
  incomeCategoryTree: LedgerCategoryNode[]
  expenseCategoryTree: LedgerCategoryNode[]
  paymentMethodOptions: string[]
  dueItems: DueRecurringRow[]
  rules: RecurringRuleView[]
  entityOptions?: Array<{ id: string; label: string; depth: number }>
}) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(false)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  async function refresh() {
    router.refresh()
  }

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-zinc-900">恆常／重複收支</h2>
        <p className="mt-1 text-xs text-zinc-500">
          設定定期收支規則；到期後在此確認才寫入正式帳目（不會預先入帳）。可用於租金、薪金、訂閱等，避免每月重打，也不會忘記。
        </p>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">待入帳</h3>
            <p className="mt-1 text-xs text-zinc-500">到期、逾期，或已進入提前提醒日的項目。</p>
          </div>
          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-600">
            {dueItems.length} 筆
          </span>
        </div>

        {dueItems.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">目前沒有待入帳的重複收支</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100 text-sm">
            {dueItems.map((item) => {
              const open = confirmId === item.id
              return (
                <li key={item.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-zinc-900">
                        {item.type === 'INCOME' ? '收入' : '支出'} · {item.category}
                        {item.overdue ? (
                          <span className="ml-2 text-xs font-semibold text-red-700">逾期</span>
                        ) : null}
                        {item.isPayable ? (
                          <span className="ml-2 text-xs font-semibold text-amber-800">應付款</span>
                        ) : null}
                      </div>
                      {item.content ? (
                        <div className="mt-0.5 text-sm text-zinc-800">{item.content}</div>
                      ) : null}
                      <div className="mt-0.5 text-xs text-zinc-500">
                        到期 {item.dueDateLabel} · {item.cadence}
                        {item.project ? (
                          <>
                            {' · '}
                            <Link href={`/projects/${item.project.id}`} className="underline">
                              {item.project.code}
                            </Link>
                          </>
                        ) : (
                          ' · 公司恆常'
                        )}
                        {item.paymentMethod ? ` · ${item.paymentMethod}` : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="font-semibold text-zinc-900">{formatHkd(item.amount)}</div>
                      {canManage ? (
                        <>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => setConfirmId(open ? null : item.id)}
                            className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white"
                          >
                            {open ? '收合' : '確認入帳'}
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => {
                              void (async () => {
                                setPending(true)
                                setError('')
                                try {
                                  await skipRecurringOccurrenceAction(item.id)
                                  await refresh()
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : '跳過失敗')
                                } finally {
                                  setPending(false)
                                }
                              })()
                            }}
                            className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700"
                          >
                            跳過
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => {
                              void (async () => {
                                setPending(true)
                                setError('')
                                try {
                                  const fd = new FormData()
                                  fd.set('until', addDaysYmd(7))
                                  await snoozeRecurringOccurrenceAction(item.id, fd)
                                  await refresh()
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : '延後失敗')
                                } finally {
                                  setPending(false)
                                }
                              })()
                            }}
                            className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700"
                          >
                            延後 7 日
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {open && canManage ? (
                    <form
                      className="space-y-2 rounded-xl bg-zinc-50 p-3"
                      onSubmit={(e) => {
                        e.preventDefault()
                        void (async () => {
                          setPending(true)
                          setError('')
                          setStatus('入帳中…')
                          try {
                            const fd = new FormData(e.currentTarget)
                            await confirmRecurringOccurrence(item.id, fd)
                            setConfirmId(null)
                            setStatus('')
                            await refresh()
                          } catch (err) {
                            setStatus('')
                            setError(err instanceof Error ? err.message : '入帳失敗')
                          } finally {
                            setPending(false)
                          }
                        })()
                      }}
                    >
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="block text-xs">
                          <span className="mb-1 block text-zinc-500">入帳日期</span>
                          <input
                            name="date"
                            type="date"
                            required
                            defaultValue={todayHkInput()}
                            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                          />
                        </label>
                        <label className="block text-xs">
                          <span className="mb-1 block text-zinc-500">金額</span>
                          <input
                            name="amount"
                            type="number"
                            min="0.01"
                            step="0.01"
                            required
                            defaultValue={item.amount}
                            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                          />
                        </label>
                        <label className="block text-xs sm:col-span-2">
                          <span className="mb-1 block text-zinc-500">內容</span>
                          <input
                            name="content"
                            defaultValue={item.content || ''}
                            maxLength={40}
                            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                          />
                        </label>
                        {item.type === 'EXPENSE' ? (
                          <label className="flex items-center gap-2 text-xs sm:col-span-2">
                            <input
                              type="checkbox"
                              name="isPayable"
                              value="1"
                              defaultChecked={item.isPayable}
                            />
                            標記為應付款
                          </label>
                        ) : null}
                        <div className="sm:col-span-2">
                          <PaymentMethodSelect
                            options={paymentMethodOptions}
                            defaultValue={item.paymentMethod || ''}
                            label="付款方式（可選）"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={pending}
                        className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                      >
                        {pending ? '處理中…' : '確認寫入 Ledger'}
                      </button>
                    </form>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
        {status ? <p className="mt-2 text-xs text-amber-800">{status}</p> : null}
        {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">重複規則</h3>
            <p className="mt-1 text-xs text-zinc-500">啟用中的規則會自動產生到期待辦。</p>
          </div>
        </div>

        {canManage ? (
          <div className="mt-3">
            <CollapsibleCreatePanel buttonLabel="＋ 新增規則">
              <RecurringRuleForm
                projects={projects}
                incomeCategoryTree={incomeCategoryTree}
                expenseCategoryTree={expenseCategoryTree}
                paymentMethodOptions={paymentMethodOptions}
                entityOptions={entityOptions}
                onCreated={() => void refresh()}
              />
            </CollapsibleCreatePanel>
          </div>
        ) : null}

        {rules.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">尚未設定重複規則</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100 text-sm">
            {rules.map((r) => (
              <li key={r.id} className={`py-3 ${r.active ? '' : 'opacity-60'}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-zinc-900">
                      {r.type === 'INCOME' ? '收入' : '支出'} · {r.category}
                      {!r.active ? (
                        <span className="ml-2 text-xs font-semibold text-zinc-500">已暫停</span>
                      ) : null}
                      {r.isPayable ? (
                        <span className="ml-2 text-xs font-semibold text-amber-800">應付款</span>
                      ) : null}
                    </div>
                    {r.content ? (
                      <div className="mt-0.5 text-sm text-zinc-800">{r.content}</div>
                    ) : null}
                    <div className="mt-0.5 text-xs text-zinc-500">
                      {r.cadence} · 下期 {r.nextDueLabel}
                      {r.remindDaysBefore > 0 ? ` · 提前 ${r.remindDaysBefore} 日提醒` : ''}
                      {r.project ? (
                        <>
                          {' · '}
                          <Link href={`/projects/${r.project.id}`} className="underline">
                            {r.project.code}
                          </Link>
                        </>
                      ) : (
                        ' · 公司恆常'
                      )}
                      {r.paymentMethod ? ` · ${r.paymentMethod}` : ''}
                      {` · 已產生 ${r.occurrenceCount} 期`}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="font-semibold text-zinc-900">{formatHkd(r.amount)}</div>
                    {canManage ? (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          void (async () => {
                            setPending(true)
                            setError('')
                            try {
                              const fd = new FormData()
                              fd.set('active', r.active ? '0' : '1')
                              await toggleLedgerRecurringRule(r.id, fd)
                              await refresh()
                            } catch (err) {
                              setError(err instanceof Error ? err.message : '更新失敗')
                            } finally {
                              setPending(false)
                            }
                          })()
                        }}
                        className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700"
                      >
                        {r.active ? '暫停' : '啟用'}
                      </button>
                    ) : null}
                    {canManageFinance && !r.active ? (
                      <span className="text-[10px] text-zinc-400">可暫停／啟用；刪除請通知管理員</span>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function RecurringRuleForm({
  projects,
  incomeCategoryTree,
  expenseCategoryTree,
  paymentMethodOptions,
  entityOptions = [],
  onCreated,
}: {
  projects: Array<{ id: string; code: string; title: string }>
  incomeCategoryTree: LedgerCategoryNode[]
  expenseCategoryTree: LedgerCategoryNode[]
  paymentMethodOptions: string[]
  entityOptions?: Array<{ id: string; label: string; depth: number }>
  onCreated?: () => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE')
  const [pathParts, setPathParts] = useState<string[]>([])
  const [linkProject, setLinkProject] = useState(false)
  const [isPayable, setIsPayable] = useState(false)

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
    setPending(true)
    setError('')
    try {
      if (!atLeaf) throw new Error('請選至末端分類')
      const fd = new FormData(e.currentTarget)
      fd.set('type', type)
      fd.set('category', category)
      fd.set('linkProject', linkProject ? '1' : '0')
      fd.set('isPayable', type === 'EXPENSE' && isPayable ? '1' : '0')
      await createLedgerRecurringRule(fd)
      e.currentTarget.reset()
      setType('EXPENSE')
      setPathParts([])
      setLinkProject(false)
      setIsPayable(false)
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
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">金額（HKD）</span>
          <input
            name="amount"
            type="number"
            min="0.01"
            step="0.01"
            required
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          />
        </label>
      </div>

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
