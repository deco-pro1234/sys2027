'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { createLedgerEntry } from '@/app/actions/finance'
import {
  LedgerPendingAttachments,
  uploadLedgerAttachments,
} from '@/components/LedgerAttachmentFields'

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
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE')
  const [category, setCategory] = useState('')
  const [linkProject, setLinkProject] = useState(Boolean(defaultProjectId) || lockProject)
  const [attachments, setAttachments] = useState<
    Array<{ key: string; file: File; displayName: string }>
  >([])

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
    setStatus('')
    try {
      const fd = new FormData(e.currentTarget)
      fd.set('type', type)
      fd.set('category', category)
      fd.set('linkProject', linkProject || lockProject ? '1' : '0')
      setStatus('儲存入帳…')
      const entryId = await createLedgerEntry(fd)
      if (attachments.length > 0) {
        await uploadLedgerAttachments(entryId, attachments, setStatus)
      }
      e.currentTarget.reset()
      setType('EXPENSE')
      setCategory('')
      setLinkProject(Boolean(defaultProjectId) || lockProject)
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
          <select
            name="type"
            required
            value={type}
            onChange={(e) => onTypeChange(e.target.value as 'INCOME' | 'EXPENSE')}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          >
            <option value="EXPENSE">支出</option>
            <option value="INCOME">其他收入</option>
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
          ? '已關聯本項目，入帳即納入本項目結算，無需再勾選。客戶期數收款請用「登記收款」，勿用「其他收入」重錄。'
          : '勾選關聯項目＝納入該項目結算；不勾＝公司恆常。客戶期數收款請到項目「登記收款」。'}{' '}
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
