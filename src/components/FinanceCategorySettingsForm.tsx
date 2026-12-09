'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { saveLedgerCategories } from '@/app/actions/company'
import { setEntityCategoryBinding } from '@/app/actions/entities'
import {
  MAX_CATEGORY_DEPTH,
  RECEIVABLE_INCOME_CATEGORY,
  defaultExpenseTree,
  defaultIncomeTree,
  serializeCategoryTree,
  type LedgerCategoryNode,
} from '@/lib/ledger-categories'
import type { LedgerType } from '@prisma/client'

export type EntityBindOption = { id: string; name: string; code: string | null }

export type EntityL1BindingView = {
  ledgerType: LedgerType
  l1Name: string
  entityId: string
}

function cloneTree(nodes: LedgerCategoryNode[]): LedgerCategoryNode[] {
  return nodes.map((n) => ({
    name: n.name,
    children: cloneTree(n.children || []),
  }))
}

function countDescendants(node: LedgerCategoryNode): number {
  const kids = node.children || []
  return kids.reduce((sum, c) => sum + 1 + countDescendants(c), 0)
}

function moveInList<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const j = index + dir
  if (j < 0 || j >= list.length) return list
  const next = [...list]
  const tmp = next[index]
  next[index] = next[j]
  next[j] = tmp
  return next
}

function SortButtons({
  canUp,
  canDown,
  onUp,
  onDown,
}: {
  canUp: boolean
  canDown: boolean
  onUp: () => void
  onDown: () => void
}) {
  if (!canUp && !canDown) return null
  return (
    <span className="inline-flex shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-white">
      <button
        type="button"
        disabled={!canUp}
        onClick={onUp}
        className="px-2 py-1 text-xs font-semibold text-zinc-700 disabled:opacity-30"
        aria-label="上移"
        title="上移"
      >
        ↑
      </button>
      <span className="w-px bg-zinc-200" aria-hidden />
      <button
        type="button"
        disabled={!canDown}
        onClick={onDown}
        className="px-2 py-1 text-xs font-semibold text-zinc-700 disabled:opacity-30"
        aria-label="下移"
        title="下移"
      >
        ↓
      </button>
    </span>
  )
}

function Chevron({ open }: { open: boolean }) {
  return (
    <span
      className={`inline-block text-zinc-500 transition-transform ${open ? 'rotate-90' : ''}`}
      aria-hidden
    >
      ▸
    </span>
  )
}

function TreeNodeEditor({
  node,
  depth,
  pathLabel,
  onChange,
  onRemove,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  ledgerType,
  entityOptions,
  boundEntityId,
  canBindEntity,
}: {
  node: LedgerCategoryNode
  depth: number
  pathLabel: string
  onChange: (next: LedgerCategoryNode) => void
  onRemove: () => void
  onMoveUp?: () => void
  onMoveDown?: () => void
  canMoveUp?: boolean
  canMoveDown?: boolean
  ledgerType: LedgerType
  entityOptions: EntityBindOption[]
  boundEntityId: string | null
  canBindEntity: boolean
}) {
  const router = useRouter()
  const [name, setName] = useState(node.name)
  const [draftChild, setDraftChild] = useState('')
  const [bindPending, setBindPending] = useState(false)
  const [bindError, setBindError] = useState('')
  const children = node.children || []
  const canAddChild = depth < MAX_CATEGORY_DEPTH
  const hasBody = children.length > 0 || canAddChild || (depth === 1 && canBindEntity)
  /** Default collapsed: list shows names only until expanded. */
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const descendantCount = countDescendants(node)

  function commitName() {
    const s = name.trim()
    if (!s || s === node.name) {
      setName(node.name)
      return
    }
    onChange({ ...node, name: s })
  }

  function startEdit() {
    setName(node.name)
    setEditing(true)
    setOpen(true)
  }

  function finishEdit() {
    commitName()
    setEditing(false)
  }

  async function onBindChange(entityId: string) {
    if (!editing || !canBindEntity || depth !== 1) return
    setBindPending(true)
    setBindError('')
    try {
      const fd = new FormData()
      fd.set('ledgerType', ledgerType)
      fd.set('l1Name', node.name)
      fd.set('entityId', entityId)
      await setEntityCategoryBinding(fd)
      router.refresh()
    } catch (err) {
      setBindError(err instanceof Error ? err.message : '掛鉤失敗')
    } finally {
      setBindPending(false)
    }
  }

  function addChild() {
    if (!editing) return
    const s = draftChild.trim()
    if (!s || !canAddChild) return
    if (children.some((c) => c.name === s)) {
      setDraftChild('')
      return
    }
    onChange({
      ...node,
      children: [...children, { name: s, children: [] }],
    })
    setDraftChild('')
    setOpen(true)
  }

  function updateChild(i: number, next: LedgerCategoryNode) {
    const list = [...children]
    list[i] = next
    onChange({ ...node, children: list })
  }

  function removeChild(i: number) {
    onChange({ ...node, children: children.filter((_, idx) => idx !== i) })
  }

  function moveChild(i: number, dir: -1 | 1) {
    onChange({ ...node, children: moveInList(children, i, dir) })
  }

  return (
    <li className="rounded-xl border border-zinc-100 bg-zinc-50/80 p-3">
      <div className="flex flex-wrap items-center gap-2">
        {hasBody ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-sm"
            aria-expanded={open}
            aria-label={open ? '摺疊' : '展開'}
          >
            <Chevron open={open} />
          </button>
        ) : (
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-zinc-300">
            ·
          </span>
        )}
        <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600">
          L{depth}
        </span>
        {editing ? (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commitName()
              }
            }}
            className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm font-medium"
            autoFocus
          />
        ) : (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="min-w-0 flex-1 rounded-lg border border-transparent px-2.5 py-1.5 text-left text-sm font-medium text-zinc-900"
          >
            {node.name}
          </button>
        )}
        {!open && descendantCount > 0 ? (
          <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-semibold text-zinc-600">
            {descendantCount} 子項
          </span>
        ) : null}
        {!open && depth === 1 && boundEntityId ? (
          <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-semibold text-zinc-600">
            舊掛鉤
          </span>
        ) : null}
        <SortButtons
          canUp={Boolean(canMoveUp)}
          canDown={Boolean(canMoveDown)}
          onUp={() => onMoveUp?.()}
          onDown={() => onMoveDown?.()}
        />
        {editing ? (
          <>
            <button
              type="button"
              onClick={finishEdit}
              className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-semibold text-zinc-800"
            >
              完成
            </button>
            <button
              type="button"
              onClick={() => {
                if (!confirm(`刪除「${node.name}」及其子分類？`)) return
                onRemove()
              }}
              className="rounded-lg border border-red-200 px-2 py-1 text-xs font-semibold text-red-700"
            >
              刪除
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={startEdit}
            className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-semibold text-zinc-800"
          >
            編輯
          </button>
        )}
      </div>
      {editing || open ? (
        <p className="mt-1 pl-10 text-[11px] text-zinc-400">{pathLabel}</p>
      ) : null}

      {open ? (
        <div className="mt-2 space-y-2">
          {depth === 1 && canBindEntity ? (
            <div className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50 p-2">
              <label className="block text-[11px] text-zinc-500">
                舊：L1 掛實體（僅未直接關聯實體的歷史帳）
                <select
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm disabled:bg-zinc-100"
                  value={boundEntityId || ''}
                  disabled={!editing || bindPending || entityOptions.length === 0}
                  onChange={(e) => void onBindChange(e.target.value)}
                >
                  <option value="">不掛鉤</option>
                  {entityOptions.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.name}
                      {ent.code ? `（${ent.code}）` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <p className="mt-1 text-[11px] text-zinc-400">
                新帳請在入帳表單選「關聯實體」。此掛鉤只過渡舊資料。
              </p>
              {entityOptions.length === 0 ? (
                <p className="mt-1 text-[11px] text-zinc-400">
                  尚未建立實體（請到「實體」板塊新增）。
                </p>
              ) : null}
              {bindError ? <p className="mt-1 text-xs text-red-600">{bindError}</p> : null}
            </div>
          ) : null}

          {children.length > 0 ? (
            <ul className="space-y-2 border-l-2 border-zinc-200 pl-3">
              {children.map((child, i) => (
                <TreeNodeEditor
                  key={`${pathLabel}/${child.name}-${i}`}
                  node={child}
                  depth={depth + 1}
                  pathLabel={`${pathLabel} / ${child.name}`}
                  onChange={(next) => updateChild(i, next)}
                  onRemove={() => removeChild(i)}
                  onMoveUp={() => moveChild(i, -1)}
                  onMoveDown={() => moveChild(i, 1)}
                  canMoveUp={i > 0}
                  canMoveDown={i < children.length - 1}
                  ledgerType={ledgerType}
                  entityOptions={entityOptions}
                  boundEntityId={null}
                  canBindEntity={false}
                />
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-zinc-500">
              此為可選入帳的末端分類（葉節點）
              {canAddChild ? '；亦可新增下一層子分類。' : '（已達最高層級）。'}
            </p>
          )}

          {editing && canAddChild ? (
            <div className="flex flex-wrap gap-2">
              <input
                value={draftChild}
                onChange={(e) => setDraftChild(e.target.value)}
                placeholder={`新增 L${depth + 1} 子分類`}
                className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addChild()
                  }
                }}
              />
              <button
                type="button"
                onClick={addChild}
                className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                加子層
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}

function CategoryTreeEditor({
  title,
  hint,
  tree,
  onChange,
  warnMissing,
  ledgerType,
  entityOptions,
  bindings,
  canBindEntity,
  defaultSectionOpen = true,
}: {
  title: string
  hint: string
  tree: LedgerCategoryNode[]
  onChange: (next: LedgerCategoryNode[]) => void
  warnMissing?: string | null
  ledgerType: LedgerType
  entityOptions: EntityBindOption[]
  bindings: EntityL1BindingView[]
  canBindEntity: boolean
  defaultSectionOpen?: boolean
}) {
  const [draft, setDraft] = useState('')
  const [sectionOpen, setSectionOpen] = useState(defaultSectionOpen)

  function addRoot() {
    const s = draft.trim()
    if (!s) return
    if (tree.some((n) => n.name === s)) {
      setDraft('')
      return
    }
    onChange([...tree, { name: s, children: [] }])
    setDraft('')
    setSectionOpen(true)
  }

  function boundIdFor(l1Name: string) {
    return (
      bindings.find((b) => b.ledgerType === ledgerType && b.l1Name === l1Name)?.entityId ||
      null
    )
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <button
        type="button"
        onClick={() => setSectionOpen((v) => !v)}
        className="flex w-full items-start gap-2 text-left"
        aria-expanded={sectionOpen}
      >
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-sm">
          <Chevron open={sectionOpen} />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-zinc-900">{title}</span>
          <span className="mt-1 block text-xs text-zinc-500">{hint}</span>
          {!sectionOpen ? (
            <span className="mt-1 block text-[11px] font-medium text-zinc-400">
              已摺疊 · {tree.length} 個 L1
            </span>
          ) : null}
        </span>
      </button>

      {sectionOpen ? (
        <>
          {warnMissing ? (
            <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {warnMissing}
            </p>
          ) : null}

          <ul className="mt-3 space-y-2">
            {tree.length === 0 ? (
              <li className="py-2 text-sm text-zinc-500">尚無分類（請至少新增一項末端分類）</li>
            ) : (
              tree.map((node, i) => (
                <TreeNodeEditor
                  key={`root-${node.name}-${i}`}
                  node={node}
                  depth={1}
                  pathLabel={node.name}
                  onChange={(next) => {
                    const list = [...tree]
                    list[i] = next
                    onChange(list)
                  }}
                  onRemove={() => onChange(tree.filter((_, idx) => idx !== i))}
                  onMoveUp={() => onChange(moveInList(tree, i, -1))}
                  onMoveDown={() => onChange(moveInList(tree, i, 1))}
                  canMoveUp={i > 0}
                  canMoveDown={i < tree.length - 1}
                  ledgerType={ledgerType}
                  entityOptions={entityOptions}
                  boundEntityId={boundIdFor(node.name)}
                  canBindEntity={canBindEntity}
                />
              ))
            )}
          </ul>

          <div className="mt-3 flex flex-wrap gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="新增第 1 層分類"
              className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addRoot()
                }
              }}
            />
            <button
              type="button"
              onClick={addRoot}
              className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white"
            >
              新增
            </button>
          </div>
        </>
      ) : null}
    </section>
  )
}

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
