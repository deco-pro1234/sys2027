'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  completePersonalNote,
  deletePersonalNote,
  updatePersonalNote,
} from '@/app/actions/personal'
import { REMIND_BEFORE_PRESETS } from '@/lib/whatsapp/personal-fields'
import {
  classifyDueUrgency,
  dueUrgencyLabel,
  dueUrgencyMetaClass,
  dueUrgencyRowClass,
  dueUrgencyTitleClass,
} from '@/lib/due-urgency'

export type PersonalNoteListItem = {
  id: string
  title: string
  body: string | null
  dueAt: string | null
  dueAtLocal: string
  dueAtLabel: string | null
  remindBeforeMinutes: number | null
  remindLabel: string | null
  completedAtLabel: string | null
  completed: boolean
}

function NoteRow({ note }: { note: PersonalNoteListItem }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const urgency = classifyDueUrgency(note.dueAt, { skip: note.completed })
  const rowTone = dueUrgencyRowClass(urgency)
  const titleTone = dueUrgencyTitleClass(urgency)
  const metaTone = dueUrgencyMetaClass(urgency)
  const band = dueUrgencyLabel(urgency)

  function refresh() {
    router.refresh()
  }

  return (
    <li className={`px-3 py-3 ${rowTone}`.trim()}>
      {!editing ? (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className={note.completed ? 'opacity-50 line-through' : ''}>
            <div className={`font-medium ${titleTone}`}>{note.title}</div>
            {note.body ? (
              <p className={`mt-0.5 text-sm ${urgency ? metaTone : 'text-zinc-600'}`}>
                {note.body}
              </p>
            ) : null}
            <p className={`mt-1 text-xs ${metaTone}`}>
              {note.dueAtLabel ? `到期 ${note.dueAtLabel}` : '無到期'}
              {band ? ` · ${band}` : ''}
              {note.remindLabel ? ` · ${note.remindLabel}` : ''}
              {note.completedAtLabel ? ` · 完成於 ${note.completedAtLabel}` : ''}
            </p>
          </div>
          <div className="flex gap-2">
            <form
              action={() => {
                startTransition(async () => {
                  await completePersonalNote(note.id)
                  refresh()
                })
              }}
            >
              <button
                type="submit"
                disabled={pending}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${
                  urgency === 'overdue'
                    ? 'border-zinc-500 bg-white text-zinc-900'
                    : 'border-zinc-200 text-zinc-800'
                }`}
              >
                {note.completed ? '取消完成' : '完成'}
              </button>
            </form>
            <button
              type="button"
              onClick={() => {
                setError('')
                setEditing(true)
              }}
              className={`rounded-lg border bg-white px-2.5 py-1 text-xs font-semibold ${
                urgency === 'overdue'
                  ? 'border-zinc-500 text-zinc-900'
                  : 'border-zinc-200 text-zinc-800'
              }`}
            >
              編輯
            </button>
          </div>
        </div>
      ) : (
        <form
          className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3"
          action={(formData) => {
            startTransition(async () => {
              setError('')
              try {
                await updatePersonalNote(note.id, formData)
                setEditing(false)
                refresh()
              } catch (e) {
                setError(e instanceof Error ? e.message : '儲存失敗')
              }
            })
          }}
        >
          <input
            name="title"
            required
            defaultValue={note.title}
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
          />
          <textarea
            name="body"
            rows={2}
            defaultValue={note.body || ''}
            placeholder="內容（可選）"
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <input
              type="datetime-local"
              name="dueAt"
              defaultValue={note.dueAtLocal}
              className="min-w-[12rem] flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
            />
            <select
              name="remindBeforeMinutes"
              defaultValue={
                note.remindBeforeMinutes == null ? '' : String(note.remindBeforeMinutes)
              }
              className="min-w-[10rem] flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
            >
              {REMIND_BEFORE_PRESETS.map((p) => (
                <option key={p.label} value={p.minutes == null ? '' : p.minutes}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={pending}
              className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
            >
              儲存
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setEditing(false)}
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700"
            >
              取消
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (!confirm(`刪除記事「${note.title}」？`)) return
                startTransition(async () => {
                  await deletePersonalNote(note.id)
                  refresh()
                })
              }}
              className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700"
            >
              刪除
            </button>
          </div>
        </form>
      )}
    </li>
  )
}

export default function PersonalNoteList({ notes }: { notes: PersonalNoteListItem[] }) {
  if (!notes.length) return <p className="text-sm text-zinc-500">尚無記事</p>
  return (
    <ul className="divide-y divide-zinc-100 overflow-hidden rounded-xl">
      {notes.map((n) => (
        <NoteRow key={n.id} note={n} />
      ))}
    </ul>
  )
}
