'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import CollapsibleCreatePanel from '@/components/CollapsibleCreatePanel'
import ProjectScheduleFields from '@/components/ProjectScheduleFields'
import ProjectScheduleAttachmentPanel from '@/components/ProjectScheduleAttachmentPanel'
import {
  addProjectScheduleItem,
  deleteProjectScheduleItem,
  deleteScheduleItemAttachment,
  toggleProjectScheduleComplete,
  updateProjectScheduleItem,
} from '@/app/actions/projects'
import { prepareScheduleUploads } from '@/lib/media/client-webp'
import {
  formatHkRange,
  scheduleDatetimeOrderError,
  scheduleKindLabel,
  toHkDatetimeLocal,
} from '@/lib/schedule'
import {
  classifyDueUrgency,
  dueUrgencyLabel,
  dueUrgencyMetaClass,
  dueUrgencyRowClass,
  dueUrgencyTitleClass,
} from '@/lib/due-urgency'
import type { ScheduleItemView } from '@/components/project-schedule-types'

export type { ScheduleAttachmentView, ScheduleItemView } from '@/components/project-schedule-types'

export default function ProjectScheduleSection({
  projectId,
  items,
  canEdit,
  canCreate = canEdit,
}: {
  projectId: string
  items: ScheduleItemView[]
  canEdit: boolean
  /** 新增工作行；成員角色可被公司設定關閉 */
  canCreate?: boolean
}) {
  const router = useRouter()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [uploadingId, setUploadingId] = useState<string | null>(null)
  const [uploadStatus, setUploadStatus] = useState('')
  const [error, setError] = useState('')

  async function run(
    action: () => Promise<{ ok: true } | { ok: false; error: string } | void>,
    opts?: { keepEditing?: boolean }
  ) {
    setPending(true)
    setError('')
    try {
      const result = await action()
      if (result && typeof result === 'object' && 'ok' in result && result.ok === false) {
        setError(result.error)
        return
      }
      if (!opts?.keepEditing) setEditingId(null)
      router.refresh()
    } catch (err) {
      const msg = err instanceof Error ? err.message : '操作失敗'
      // Production redacts thrown server-action errors as React #441; still try refresh.
      if (/Minified React error #441|Server Components render/i.test(msg)) {
        if (!opts?.keepEditing) setEditingId(null)
        router.refresh()
        setError('操作可能已完成，請重新整理頁面確認；若未出現請再試一次。')
        return
      }
      setError(msg)
    } finally {
      setPending(false)
    }
  }

  async function onUpload(itemId: string, picked: File[]) {
    if (!picked.length) return
    setUploadingId(itemId)
    setError('')
    setUploadStatus(`① 已選 ${picked.length} 個檔，轉檔中…`)
    try {
      const files = await prepareScheduleUploads(picked, (msg) => {
        setUploadStatus(`① ${msg}`)
      })
      if (files.length === 0) throw new Error('【轉檔失敗】沒有可上傳的內容')

      setUploadStatus(`② 上傳中（${files.length} 張）…`)
      const controller = new AbortController()
      const timer = window.setTimeout(() => controller.abort(), 60000)
      let res: Response
      try {
        res = await fetch('/api/schedule/attachments', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId, itemId, files }),
          signal: controller.signal,
        })
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          throw new Error('【上傳失敗】逾時（60s）— 多半係伺服器／網絡問題')
        }
        throw new Error(
          `【上傳失敗】網絡錯誤：${err instanceof Error ? err.message : String(err)}`
        )
      } finally {
        window.clearTimeout(timer)
      }

      const rawText = await res.text()
      let json: { error?: string; ok?: boolean } | null = null
      try {
        json = JSON.parse(rawText) as { error?: string; ok?: boolean }
      } catch {
        json = null
      }
      if (!res.ok || json?.ok === false) {
        throw new Error(
          `【上傳失敗】${json?.error || `HTTP ${res.status}`} ${rawText.slice(0, 120)}`
        )
      }
      setUploadStatus('③ 完成，重新整理…')
      router.refresh()
      setUploadStatus('')
    } catch (err) {
      const nested =
        err && typeof err === 'object' && 'cause' in err && (err as { cause?: unknown }).cause
      const msg =
        nested instanceof Error
          ? nested.message
          : err instanceof Error
            ? err.message
            : '失敗'
      setError(msg || '失敗')
      setUploadStatus('')
    } finally {
      setUploadingId(null)
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">工作排程</h2>
          <p className="mt-1 text-xs text-zinc-500">
            Set／拆／演出等時段。列表優先；有權限可撳「＋ 新增工作」展開表單。
          </p>
        </div>
        <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-600">
          {items.length} 項
        </span>
      </div>

      {canCreate ? (
        <div className="mt-3">
          <CollapsibleCreatePanel buttonLabel="＋ 新增工作">
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                const fd = new FormData(form)
                const orderErr = scheduleDatetimeOrderError(
                  String(fd.get('startsAt') || ''),
                  String(fd.get('endsAt') || '')
                )
                if (orderErr) {
                  setError(orderErr)
                  return
                }
                void run(async () => {
                  const result = await addProjectScheduleItem(projectId, fd)
                  if (result.ok) form.reset()
                  return result
                })
              }}
            >
              <h3 className="text-sm font-semibold text-zinc-900">新增加一項工作</h3>
              <ProjectScheduleFields />
              <button
                type="submit"
                disabled={pending}
                className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
              >
                {pending ? '儲存中…' : '加入工作'}
              </button>
            </form>
          </CollapsibleCreatePanel>
        </div>
      ) : null}

      {items.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">尚未加入工作。可新增例如「Set」與「拆」兩段。</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item) => {
            const startsAt = new Date(item.startsAt)
            const endsAt = item.endsAt ? new Date(item.endsAt) : null
            const done = Boolean(item.completedAt)
            const isEditing = editingId === item.id
            const uploading = uploadingId === item.id
            const statusForItem = uploading ? uploadStatus : ''
            const urgency = classifyDueUrgency(item.endsAt || item.startsAt, { skip: done })
            const rowTone = dueUrgencyRowClass(urgency)
            const titleTone = dueUrgencyTitleClass(urgency)
            const metaTone = dueUrgencyMetaClass(urgency)
            const band = dueUrgencyLabel(urgency)

            return (
              <li
                key={item.id}
                className={`rounded-xl border px-3 py-3 ${
                  done
                    ? 'border-emerald-100 bg-emerald-50/60'
                    : urgency
                      ? `border-transparent ${rowTone}`
                      : 'border-zinc-100 bg-zinc-50'
                }`}
              >
                {isEditing && canEdit ? (
                  <div className="space-y-3">
                    <form
                      className="space-y-3"
                      onSubmit={(e) => {
                        e.preventDefault()
                        const fd = new FormData(e.currentTarget)
                        const orderErr = scheduleDatetimeOrderError(
                          String(fd.get('startsAt') || ''),
                          String(fd.get('endsAt') || '')
                        )
                        if (orderErr) {
                          setError(orderErr)
                          return
                        }
                        void run(() => updateProjectScheduleItem(projectId, item.id, fd))
                      }}
                    >
                      <ProjectScheduleFields
                        defaults={{
                          kind: item.kind,
                          title: item.title,
                          location: item.location || '',
                          notes: item.notes || '',
                          startsAt: toHkDatetimeLocal(startsAt),
                          endsAt: endsAt ? toHkDatetimeLocal(endsAt) : '',
                        }}
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={pending}
                          className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          儲存
                        </button>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => setEditingId(null)}
                          className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-zinc-700 ring-1 ring-zinc-200"
                        >
                          取消
                        </button>
                      </div>
                    </form>
                    <ProjectScheduleAttachmentPanel
                      attachments={item.attachments}
                      canEdit={canEdit}
                      uploading={uploading}
                      uploadStatus={statusForItem}
                      pending={pending}
                      onUpload={(files) => void onUpload(item.id, files)}
                      onDelete={(attachmentId) =>
                        void run(
                          () => deleteScheduleItemAttachment(projectId, item.id, attachmentId),
                          { keepEditing: true }
                        )
                      }
                    />
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div
                          className={`text-xs font-semibold ${
                            urgency ? metaTone : 'text-zinc-500'
                          }`}
                        >
                          {scheduleKindLabel(item.kind)}
                          {done ? ' · 已完成' : ''}
                          {band ? ` · ${band}` : ''}
                        </div>
                        <div
                          className={`mt-0.5 font-medium ${
                            done ? 'text-zinc-500 line-through' : titleTone
                          }`}
                        >
                          {item.title}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <Link
                          href={`/schedule/items/${item.id}/print`}
                          className={`rounded-lg px-2 py-1 text-xs font-semibold ${
                            urgency === 'overdue'
                              ? 'bg-white text-zinc-900'
                              : 'bg-zinc-900 text-white'
                          }`}
                        >
                          生成 PDF
                        </Link>
                        {canEdit ? (
                          <>
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() =>
                                void run(() => toggleProjectScheduleComplete(projectId, item.id))
                              }
                              className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200"
                            >
                              {done ? '重開' : '完成'}
                            </button>
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => setEditingId(item.id)}
                              className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200"
                            >
                              編輯
                            </button>
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => {
                                if (!window.confirm('確定刪除此工作？（附件一併刪除）')) return
                                void run(() => deleteProjectScheduleItem(projectId, item.id))
                              }}
                              className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-red-600 ring-1 ring-red-100"
                            >
                              刪
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <div
                      className={`mt-2 space-y-1 text-sm ${
                        urgency ? metaTone : 'text-zinc-600'
                      }`}
                    >
                      <div>{formatHkRange(startsAt, endsAt)}</div>
                      {item.location ? <div>地點：{item.location}</div> : null}
                      {item.notes ? (
                        <div
                          className={`whitespace-pre-wrap ${
                            urgency ? titleTone : 'text-zinc-700'
                          }`}
                        >
                          {item.notes}
                        </div>
                      ) : null}
                    </div>

                    <ProjectScheduleAttachmentPanel
                      attachments={item.attachments}
                      canEdit={canEdit}
                      uploading={uploading}
                      uploadStatus={statusForItem}
                      pending={pending}
                      onUpload={(files) => void onUpload(item.id, files)}
                      onDelete={(attachmentId) =>
                        void run(() =>
                          deleteScheduleItemAttachment(projectId, item.id, attachmentId)
                        )
                      }
                    />
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
    </section>
  )
}
