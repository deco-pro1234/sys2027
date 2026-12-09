'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import {
  createEntityTask,
  deleteEntityTask,
  toggleEntityTaskComplete,
} from '@/app/actions/entities'
import IconTrash from '@/components/IconTrash'

export type EntityTaskView = {
  id: string
  title: string
  content: string | null
  dueAtLabel: string | null
  dueAtInput: string
  status: 'OPEN' | 'DONE'
  assigneeName: string | null
  assigneeId: string | null
}

export type EntityAssigneeOption = {
  id: string
  name: string
}

const inputClass =
  'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base sm:text-sm'

export default function EntityTasksPanel({
  entityId,
  tasks,
  assignees,
  canEdit,
}: {
  entityId: string
  tasks: EntityTaskView[]
  assignees: EntityAssigneeOption[]
  canEdit: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [openForm, setOpenForm] = useState(false)

  function run(fn: () => Promise<void>) {
    setError('')
    startTransition(async () => {
      try {
        await fn()
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : '操作失敗')
      }
    })
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">事項</h2>
          <p className="mt-1 text-xs text-zinc-500">
            實體待辦；到期／逾期會經 WhatsApp 日報通知（需開通 WhatsApp）。
          </p>
        </div>
        {canEdit ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => setOpenForm((v) => !v)}
            className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {openForm ? '收起' : '＋ 新增事項'}
          </button>
        ) : null}
      </div>

      {canEdit && openForm ? (
        <form
          className="mt-3 space-y-3 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/80 p-3"
          onSubmit={(e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            run(async () => {
              await createEntityTask(entityId, fd)
              e.currentTarget.reset()
              setOpenForm(false)
            })
          }}
        >
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-zinc-500">標題</span>
            <input name="title" required className={inputClass} placeholder="例如：續期商業登記" />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-zinc-500">內容</span>
            <textarea name="content" rows={2} className={inputClass} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-medium text-zinc-500">到期（香港時間）</span>
              <input type="datetime-local" name="dueAt" className={inputClass} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-medium text-zinc-500">負責人</span>
              <select name="assigneeId" className={inputClass} defaultValue="">
                <option value="">（未指定）</option>
                {assignees.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {pending ? '儲存中…' : '建立'}
          </button>
        </form>
      ) : null}

      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}

      {tasks.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">尚無事項</p>
      ) : (
        <ul className="mt-3 divide-y divide-zinc-100 text-sm">
          {tasks.map((t) => (
            <li key={t.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <div className={t.status === 'DONE' ? 'text-zinc-400 line-through' : 'font-medium text-zinc-900'}>
                  {t.title}
                  {t.status === 'OPEN' && t.dueAtLabel ? (
                    <span className="ml-2 text-xs font-semibold text-amber-800">
                      到期 {t.dueAtLabel}
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 text-xs text-zinc-500">
                  {t.assigneeName ? `負責人 ${t.assigneeName}` : '未指定負責人'}
                  {t.content ? ` · ${t.content}` : ''}
                </div>
              </div>
              {canEdit ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => toggleEntityTaskComplete(entityId, t.id))}
                    className="rounded-lg border border-zinc-200 px-2 py-1 text-xs font-semibold text-zinc-700 disabled:opacity-50"
                  >
                    {t.status === 'DONE' ? '重開' : '完成'}
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    aria-label="刪除"
                    onClick={() => {
                      if (!confirm('刪除此事項？')) return
                      run(() => deleteEntityTask(entityId, t.id))
                    }}
                    className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 disabled:opacity-50"
                  >
                    <IconTrash className="h-4 w-4" />
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
