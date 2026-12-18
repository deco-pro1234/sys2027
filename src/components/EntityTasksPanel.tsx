'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import {
  applyEntityTaskOcr,
  createEntityTask,
  deleteEntityTask,
  deleteEntityTaskAttachment,
  toggleEntityTaskComplete,
} from '@/app/actions/entities'
import EntityAttachmentGallery, {
  type EntityAttachmentThumb,
} from '@/components/EntityAttachmentGallery'
import {
  runEntityDocOcr,
  uploadEntityScopedFiles,
} from '@/lib/entity-attachment-upload'

export type EntityTaskAttachmentView = EntityAttachmentThumb

export type EntityTaskView = {
  id: string
  title: string
  content: string | null
  dueAtLabel: string | null
  dueAtInput: string
  status: 'OPEN' | 'DONE'
  assigneeName: string | null
  assigneeId: string | null
  attachments: EntityTaskAttachmentView[]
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
  aiModuleActive = false,
}: {
  entityId: string
  tasks: EntityTaskView[]
  assignees: EntityAssigneeOption[]
  canEdit: boolean
  aiModuleActive?: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [openForm, setOpenForm] = useState(false)
  const [aiBusyId, setAiBusyId] = useState<string | null>(null)
  const [createDraft, setCreateDraft] = useState({
    title: '',
    content: '',
    dueAt: '',
    assigneeId: '',
  })

  function run(fn: () => Promise<void>) {
    setError('')
    setStatus('')
    startTransition(async () => {
      try {
        await fn()
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : '操作失敗')
      }
    })
  }

  async function ocrCreateFile(file: File) {
    if (!aiModuleActive) {
      setError('「AI」板塊尚未開通，無法辨識')
      return
    }
    setAiBusyId('create')
    setError('')
    try {
      const json = await runEntityDocOcr({ kind: 'task', file, onStatus: setStatus })
      setCreateDraft((d) => ({
        ...d,
        title: String(json.title || d.title),
        content: String(json.content || d.content),
        dueAt: json.dueAt ? `${json.dueAt}T09:00` : d.dueAt,
      }))
      setStatus('已套用 AI 辨識到表單（請核對後建立）')
    } catch (err) {
      setError(err instanceof Error ? err.message : '辨識失敗')
      setStatus('')
    } finally {
      setAiBusyId(null)
    }
  }

  async function ocrSavedAttachment(taskId: string, att: EntityAttachmentThumb) {
    if (!aiModuleActive) {
      setError('「AI」板塊尚未開通，無法辨識')
      return
    }
    setAiBusyId(att.id)
    setError('')
    setStatus('AI 辨識中…')
    try {
      const imgRes = await fetch(att.fileUrl || `/api/entities/attachments/${att.id}`, {
        credentials: 'same-origin',
      })
      if (!imgRes.ok) throw new Error('無法讀取附件')
      const blob = await imgRes.blob()
      const file = new File([blob], att.fileName || att.sourceName || 'task.webp', {
        type: blob.type || 'image/webp',
      })
      const json = await runEntityDocOcr({ kind: 'task', file, onStatus: setStatus })
      await applyEntityTaskOcr(entityId, taskId, {
        title: String(json.title || '') || undefined,
        content: String(json.content || '') || undefined,
        dueAt: String(json.dueAt || '') || undefined,
      })
      setStatus('已套用 AI 辨識結果')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '辨識失敗')
      setStatus('')
    } finally {
      setAiBusyId(null)
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">事項</h2>
          <p className="mt-1 text-xs text-zinc-500">
            實體待辦與附件（可 AI 辨識；PDF 以原檔整份儲存）。到期／逾期會經 WhatsApp
            日報通知（需開通 WhatsApp）。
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
            const form = e.currentTarget
            const fd = new FormData(form)
            run(async () => {
              await createEntityTask(entityId, fd)
              form.reset()
              setCreateDraft({ title: '', content: '', dueAt: '', assigneeId: '' })
              setOpenForm(false)
            })
          }}
        >
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex cursor-pointer items-center rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 font-semibold text-amber-900">
              {aiBusyId === 'create' ? '辨識中…' : 'AI 辨識填表（PDF／圖）'}
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/jpg,image/webp,.pdf,.png,.jpg,.jpeg,.webp"
                className="hidden"
                disabled={pending || aiBusyId === 'create' || !aiModuleActive}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void ocrCreateFile(file)
                }}
              />
            </label>
            {!aiModuleActive ? (
              <span className="text-zinc-500">AI 板塊未開通</span>
            ) : null}
          </div>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-zinc-500">標題</span>
            <input
              name="title"
              required
              value={createDraft.title}
              onChange={(e) => setCreateDraft((d) => ({ ...d, title: e.target.value }))}
              className={inputClass}
              placeholder="例如：續期商業登記"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-zinc-500">內容</span>
            <textarea
              name="content"
              rows={2}
              value={createDraft.content}
              onChange={(e) => setCreateDraft((d) => ({ ...d, content: e.target.value }))}
              className={inputClass}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-medium text-zinc-500">到期（香港時間）</span>
              <input
                type="datetime-local"
                name="dueAt"
                value={createDraft.dueAt}
                onChange={(e) => setCreateDraft((d) => ({ ...d, dueAt: e.target.value }))}
                className={inputClass}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-medium text-zinc-500">負責人</span>
              <select
                name="assigneeId"
                className={inputClass}
                value={createDraft.assigneeId}
                onChange={(e) => setCreateDraft((d) => ({ ...d, assigneeId: e.target.value }))}
              >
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

      {status ? <p className="mt-2 text-xs text-amber-800">{status}</p> : null}
      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}

      {tasks.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">尚無事項</p>
      ) : (
        <ul className="mt-3 divide-y divide-zinc-100 text-sm">
          {tasks.map((t) => (
            <li key={t.id} className="py-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div
                    className={
                      t.status === 'DONE'
                        ? 'text-zinc-400 line-through'
                        : 'font-medium text-zinc-900'
                    }
                  >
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
                      刪除
                    </button>
                  </div>
                ) : null}
              </div>

              <EntityAttachmentGallery
                attachments={t.attachments}
                canManage={canEdit}
                aiEnabled={aiModuleActive}
                aiBusyId={aiBusyId}
                onAi={(att) => void ocrSavedAttachment(t.id, att)}
                onDelete={(attachmentId) =>
                  run(() => deleteEntityTaskAttachment(entityId, t.id, attachmentId))
                }
              />

              {canEdit ? (
                <label className="mt-2 inline-flex cursor-pointer items-center rounded-lg border border-zinc-200 px-2 py-1 text-xs font-semibold text-zinc-700">
                  上載附件
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/jpg,image/webp,.pdf,.png,.jpg,.jpeg,.webp"
                    multiple
                    className="hidden"
                    disabled={pending}
                    onChange={(e) => {
                      const files = Array.from(e.target.files || [])
                      e.target.value = ''
                      if (!files.length) return
                      run(async () => {
                        await uploadEntityScopedFiles({
                          entityId,
                          entityTaskId: t.id,
                          files,
                          onStatus: setStatus,
                        })
                      })
                    }}
                  />
                </label>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
