'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { createLedgerEntry } from '@/app/actions/finance'

export type LedgerProjectOption = { id: string; code: string; title: string }

function todayHkInput() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' })
}

export default function LedgerEntryForm({
  projects,
  incomeCategories,
  expenseCategories,
  defaultProjectId = '',
  lockProject = false,
  onCreated,
}: {
  projects: LedgerProjectOption[]
  incomeCategories: string[]
  expenseCategories: string[]
  /** Pre-select project when opened from a project page. */
  defaultProjectId?: string
  /** When true, always link this project (no company toggle). */
  lockProject?: boolean
  onCreated?: () => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE')
  const [category, setCategory] = useState('')
  const [linkProject, setLinkProject] = useState(Boolean(defaultProjectId) || lockProject)

  const categories = useMemo(
    () => (type === 'INCOME' ? incomeCategories : expenseCategories),
    [type, incomeCategories, expenseCategories]
  )

  function onTypeChange(next: 'INCOME' | 'EXPENSE') {
    setType(next)
    setCategory('')
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setPending(true)
    setError('')
    try {
      const fd = new FormData(e.currentTarget)
      fd.set('type', type)
      fd.set('category', category)
      fd.set('linkProject', linkProject || lockProject ? '1' : '0')
      await createLedgerEntry(fd)
      e.currentTarget.reset()
      setType('EXPENSE')
      setCategory('')
      setLinkProject(Boolean(defaultProjectId) || lockProject)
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
            name="type"
            required
            value={type}
            onChange={(e) => onTypeChange(e.target.value as 'INCOME' | 'EXPENSE')}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          >
            <option value="EXPENSE">支出</option>
            <option value="INCOME">收入（非應收收款）</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">
            分類（必填 · {type === 'INCOME' ? '收入' : '支出'}清單）
          </span>
          <select
            name="category"
            required
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          >
            <option value="">選擇分類</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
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
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">日期</span>
          <input
            name="date"
            type="date"
            required
            defaultValue={todayHkInput()}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          />
        </label>
      </div>

      {!lockProject ? (
        <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={linkProject}
              onChange={(e) => setLinkProject(e.target.checked)}
            />
            <span>關聯項目（不勾選＝公司恆常）</span>
          </label>
          {linkProject ? (
            <label className="block">
              <span className="mb-1 block text-xs text-zinc-500">項目</span>
              <select
                name="projectId"
                required={linkProject}
                defaultValue={defaultProjectId}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
              >
                <option value="">選擇項目</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.title}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      ) : (
        <input type="hidden" name="projectId" value={defaultProjectId} />
      )}

      <label className="block">
        <span className="mb-1 block text-xs text-zinc-500">備註</span>
        <input name="note" className="w-full rounded-xl border border-zinc-200 px-3 py-2.5" />
      </label>

      <p className="text-xs text-zinc-500">
        客戶期數收款請在「應收」登記，勿在此重複記入收入。分類可於「本公司資料」設定增刪。
      </p>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '儲存中…' : '儲存入帳'}
      </button>
    </form>
  )
}
