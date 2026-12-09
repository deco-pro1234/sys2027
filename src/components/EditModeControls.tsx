'use client'

/** Shared view → edit → save / cancel controls for profile-like forms. */
export default function EditModeControls({
  editing,
  pending = false,
  onEdit,
  onCancel,
  saveLabel = '儲存',
  editLabel = '編輯',
}: {
  editing: boolean
  pending?: boolean
  onEdit: () => void
  onCancel: () => void
  saveLabel?: string
  editLabel?: string
}) {
  if (!editing) {
    return (
      <button
        type="button"
        onClick={onEdit}
        className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-800"
      >
        {editLabel}
      </button>
    )
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '儲存中…' : saveLabel}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={onCancel}
        className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-700 disabled:opacity-50"
      >
        取消
      </button>
    </div>
  )
}

export function fieldClass(editing: boolean, extra = '') {
  return [
    'w-full rounded-xl border px-3 py-2.5 text-sm',
    editing
      ? 'border-zinc-200 bg-white'
      : 'border-zinc-100 bg-zinc-50 text-zinc-800',
    extra,
  ]
    .filter(Boolean)
    .join(' ')
}
