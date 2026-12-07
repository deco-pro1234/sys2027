'use client'

import { useState } from 'react'
import {
  addProjectScheduleItem,
  deleteProjectScheduleItem,
  toggleProjectScheduleComplete,
  updateProjectScheduleItem,
} from '@/app/actions/projects'
import {
  formatHkRange,
  scheduleKindLabel,
  SCHEDULE_KINDS,
  toHkDatetimeLocal,
} from '@/lib/schedule'

export type ScheduleItemView = {
  id: string
  kind: string
  title: string
  location: string | null
  notes: string | null
  startsAt: string
  endsAt: string | null
  completedAt: string | null
}

const inputClass =
  'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base sm:text-sm'

function ScheduleFields({
  defaults,
}: {
  defaults?: Partial<{
    kind: string
    title: string
    location: string
    notes: string
    startsAt: string
    endsAt: string
  }>
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">類型</span>
          <select name="kind" defaultValue={defaults?.kind || 'SET'} className={inputClass} required>
            {SCHEDULE_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">工作名稱</span>
          <input
            name="title"
            required
            defaultValue={defaults?.title || ''}
            placeholder="例如：主舞台 Set／拆場"
            className={inputClass}
          />
        </label>
      </div>
      <label className="block text-sm">
        <span className="mb-1 block text-xs font-medium text-zinc-500">地點</span>
        <input
          name="location"
          defaultValue={defaults?.location || ''}
          placeholder="場館／廳號／裝台位置"
          className={inputClass}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">開始（香港時間）</span>
          <input
            type="datetime-local"
            name="startsAt"
            required
            defaultValue={defaults?.startsAt || ''}
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">結束（可留空）</span>
          <input
            type="datetime-local"
            name="endsAt"
            defaultValue={defaults?.endsAt || ''}
            className={inputClass}
          />
        </label>
      </div>
      <label className="block text-sm">
        <span className="mb-1 block text-xs font-medium text-zinc-500">詳情／內容</span>
        <textarea
          name="notes"
          rows={3}
          defaultValue={defaults?.notes || ''}
          placeholder="人手、物料、注意事項…"
          className={inputClass}
        />
      </label>
    </div>
  )
}

export default function ProjectScheduleSection({
  projectId,
  items,
  canEdit,
}: {
  projectId: string
  items: ScheduleItemView[]
  canEdit: boolean
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function run(action: () => Promise<void>) {
    setPending(true)
    setError('')
    try {
      await action()
      setEditingId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失敗')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div>
        <h2 className="text-sm font-semibold text-zinc-900">工作排程</h2>
        <p className="mt-1 text-xs text-zinc-500">
          為本項目加入 Set、拆卸、演出等時段（日期、時間、地點、詳情）。與報價加項分開，唔影響金額。
        </p>
      </div>

      {items.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">尚未加入工作。可新增例如「Set」與「拆」兩段。</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item) => {
            const startsAt = new Date(item.startsAt)
            const endsAt = item.endsAt ? new Date(item.endsAt) : null
            const done = Boolean(item.completedAt)
            const isEditing = editingId === item.id

            return (
              <li
                key={item.id}
                className={`rounded-xl border px-3 py-3 ${
                  done ? 'border-emerald-100 bg-emerald-50/60' : 'border-zinc-100 bg-zinc-50'
                }`}
              >
                {isEditing && canEdit ? (
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const fd = new FormData(e.currentTarget)
                      void run(() => updateProjectScheduleItem(projectId, item.id, fd))
                    }}
                  >
                    <ScheduleFields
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
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-zinc-500">
                          {scheduleKindLabel(item.kind)}
                          {done ? ' · 已完成' : ''}
                        </div>
                        <div className={`mt-0.5 font-medium ${done ? 'text-zinc-500 line-through' : 'text-zinc-900'}`}>
                          {item.title}
                        </div>
                      </div>
                      {canEdit ? (
                        <div className="flex flex-wrap gap-1">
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
                              if (!window.confirm('確定刪除此工作？')) return
                              void run(() => deleteProjectScheduleItem(projectId, item.id))
                            }}
                            className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-red-600 ring-1 ring-red-100"
                          >
                            刪
                          </button>
                        </div>
                      ) : null}
                    </div>
                    <div className="mt-2 space-y-1 text-sm text-zinc-600">
                      <div>{formatHkRange(startsAt, endsAt)}</div>
                      {item.location ? <div>地點：{item.location}</div> : null}
                      {item.notes ? (
                        <div className="whitespace-pre-wrap text-zinc-700">{item.notes}</div>
                      ) : null}
                    </div>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {canEdit ? (
        <form
          className="mt-4 space-y-3 border-t border-zinc-100 pt-4"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const fd = new FormData(form)
            void run(async () => {
              await addProjectScheduleItem(projectId, fd)
              form.reset()
            })
          }}
        >
          <h3 className="text-sm font-semibold text-zinc-900">新增加一項工作</h3>
          <ScheduleFields />
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
          >
            {pending ? '儲存中…' : '加入工作'}
          </button>
        </form>
      ) : null}

      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
    </section>
  )
}
