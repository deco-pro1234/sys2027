'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { createLedgerEntry } from '@/app/actions/finance'
import {
  LedgerPendingAttachments,
  uploadLedgerAttachments,
} from '@/components/LedgerAttachmentFields'
import { RECEIVABLE_INCOME_CATEGORY } from '@/lib/ledger-categories'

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
  defaultType = 'EXPENSE',
  lockType = false,
  onCreated,
}: {
  projects: LedgerProjectOption[]
  incomeCategories: string[]
  expenseCategories: string[]
  /** Pre-select project when opened from a project page. */
  defaultProjectId?: string
  /** When true, always link this project (no company toggle). */
  lockProject?: boolean
  defaultType?: 'INCOME' | 'EXPENSE'
  /** Lock type selector (e.g. finance income/expense tabs). */
  lockType?: boolean
  onCreated?: () => void
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>(defaultType)
  const [category, setCategory] = useState('')
  const [linkProject, setLinkProject] = useState(Boolean(defaultProjectId) || lockProject)
  const [reducesReceivable, setReducesReceivable] = useState(false)
  const [isPayable, setIsPayable] = useState(false)
  const [attachments, setAttachments] = useState<
    Array<{ key: string; file: File; displayName: string }>
  >([])

  const categories = useMemo(
    () => (type === 'INCOME' ? incomeCategories : expenseCategories),
    [type, incomeCategories, expenseCategories]
  )

  const projectLinked = lockProject || linkProject
  const showReduce = type === 'INCOME' && projectLinked
  const showPayable = type === 'EXPENSE'

  useEffect(() => {
    if (type === 'INCOME' && category === RECEIVABLE_INCOME_CATEGORY) {
      setReducesReceivable(true)
    }
  }, [type, category])

  function onTypeChange(next: 'INCOME' | 'EXPENSE') {
    setType(next)
    setCategory('')
    setReducesReceivable(false)
    setIsPayable(false)
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setPending(true)
    setError('')
    setStatus('')
    try {
      const fd = new FormData(e.currentTarget)
      fd.set('type', type)
      fd.set('category', category)
      fd.set('linkProject', linkProject || lockProject ? '1' : '0')
      fd.set('reducesReceivable', showReduce && reducesReceivable ? '1' : '0')
      fd.set('isPayable', showPayable && isPayable ? '1' : '0')
      setStatus('儲存入帳…')
      const entryId = await createLedgerEntry(fd)
      if (attachments.length > 0) {
        await uploadLedgerAttachments(entryId, attachments, setStatus)
      }
      e.currentTarget.reset()
      setType(defaultType)
      setCategory('')
      setLinkProject(Boolean(defaultProjectId) || lockProject)
      setReducesReceivable(false)
      setIsPayable(false)
      setAttachments([])
      setStatus('')
      router.refresh()
      onCreated?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗')
      setStatus('')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-3 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">類型</span>
          {lockType ? (
            <>
              <input type="hidden" name="type" value={type} />
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 font-medium text-zinc-800">
                {type === 'INCOME' ? '收入' : '支出'}
              </div>
            </>
          ) : (
            <select
              name="type"
              required
              value={type}
              onChange={(e) => onTypeChange(e.target.value as 'INCOME' | 'EXPENSE')}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
            >
              <option value="EXPENSE">支出</option>
              <option value="INCOME">收入</option>
            </select>
          )}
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
            <span>關聯項目（勾選後納入該項目結算；不勾＝公司恆常）</span>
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

      {showReduce ? (
        <label className="flex items-start gap-2 rounded-xl border border-zinc-200 bg-white p-3 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={reducesReceivable}
            onChange={(e) => setReducesReceivable(e.target.checked)}
          />
          <span>
            沖減項目應收（先進先出）
            <span className="mt-0.5 block text-xs text-zinc-500">
              由最早到期期數起自動計入已收。分類「{RECEIVABLE_INCOME_CATEGORY}」會自動勾選。勿與同一筆「登記收款」重複。
            </span>
          </span>
        </label>
      ) : null}

      {showPayable ? (
        <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={isPayable}
              onChange={(e) => setIsPayable(e.target.checked)}
            />
            <span>
              標記為應付款
              <span className="mt-0.5 block text-xs text-zinc-500">
                仍計入項目／公司盈虧；會列入應付清單，付清後上傳憑證並標為已付才移除。
              </span>
            </span>
          </label>
          {isPayable ? (
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-zinc-500">應付到期日（可選）</span>
              <input
                name="payableDueDate"
                type="date"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
              />
            </label>
          ) : null}
        </div>
      ) : null}

      <label className="block">
        <span className="mb-1 block text-xs text-zinc-500">備註</span>
        <input name="note" className="w-full rounded-xl border border-zinc-200 px-3 py-2.5" />
      </label>

      <LedgerPendingAttachments
        pending={attachments}
        onChange={setAttachments}
        disabled={pending}
      />

      <p className="text-xs text-zinc-500">
        {lockProject
          ? '已關聯本項目。客戶款可選收入＋「沖減項目應收」，或用「登記收款」指定某一期。'
          : '勾選關聯項目＝納入該項目結算；沖減應收會按到期日由早到晚扣期數。'}{' '}
        附件同工作施工圖（PDF／圖→WebP），可自訂名稱。
      </p>

      {status ? <p className="text-xs text-amber-800">{status}</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '處理中…' : '儲存入帳'}
      </button>
    </form>
  )
}
