'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import EditModeControls, { fieldClass } from '@/components/EditModeControls'

export default function EntityEditForm({
  action,
  initial,
}: {
  action: (formData: FormData) => Promise<void>
  initial: { name: string; code: string; note: string; status: string }
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')

  function cancelEdit() {
    setEditing(false)
    setError('')
    setOk('')
    setFormKey((k) => k + 1)
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!editing) return
    setPending(true)
    setError('')
    setOk('')
    try {
      const fd = new FormData(e.currentTarget)
      await action(fd)
      setOk('已儲存')
      setEditing(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗')
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      key={formKey}
      onSubmit={(e) => void onSubmit(e)}
      className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-zinc-900">實體資料</h2>
        <EditModeControls
          editing={editing}
          pending={pending}
          onEdit={() => {
            setOk('')
            setError('')
            setEditing(true)
          }}
          onCancel={cancelEdit}
        />
      </div>
      {!editing ? (
        <p className="text-xs text-zinc-500">檢視中。按「編輯」後才可修改並儲存。</p>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-xs">
          <span className="mb-1 block text-zinc-500">名稱</span>
          <input
            name="name"
            required
            defaultValue={initial.name}
            readOnly={!editing}
            className={fieldClass(editing)}
          />
        </label>
        <label className="block text-xs">
          <span className="mb-1 block text-zinc-500">短碼</span>
          <input
            name="code"
            defaultValue={initial.code}
            readOnly={!editing}
            className={fieldClass(editing)}
          />
        </label>
      </div>
      <label className="block text-xs">
        <span className="mb-1 block text-zinc-500">備註</span>
        <input
          name="note"
          defaultValue={initial.note}
          readOnly={!editing}
          className={fieldClass(editing)}
        />
      </label>
      <label className="block text-xs">
        <span className="mb-1 block text-zinc-500">狀態</span>
        <select
          name="status"
          defaultValue={initial.status}
          disabled={!editing}
          className={fieldClass(editing)}
        >
          <option value="ACTIVE">使用中</option>
          <option value="ARCHIVED">已封存</option>
        </select>
      </label>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-700">{ok}</p> : null}
    </form>
  )
}
