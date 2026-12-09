'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { saveRoleFeatureFlags } from '@/app/actions/users'
import EditModeControls from '@/components/EditModeControls'

export default function RoleFlagsEditForm({
  updaterCanCreateScheduleItems,
}: {
  updaterCanCreateScheduleItems: boolean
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
      await saveRoleFeatureFlags(fd)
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
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">角色功能開關</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            {editing
              ? '針對「成員」角色。管理員／財務員／業務員新增工作不受此開關限制。'
              : '檢視中。按「編輯」後才可修改。'}
          </p>
        </div>
        <EditModeControls
          editing={editing}
          pending={pending}
          onEdit={() => {
            setOk('')
            setError('')
            setEditing(true)
          }}
          onCancel={cancelEdit}
          saveLabel="儲存角色開關"
        />
      </div>
      <label
        className={[
          'flex items-start gap-2 text-sm text-zinc-700',
          !editing ? 'opacity-80' : '',
        ].join(' ')}
      >
        <input
          type="checkbox"
          name="updaterCanCreateScheduleItems"
          defaultChecked={updaterCanCreateScheduleItems}
          disabled={!editing}
          className="mt-1"
        />
        <span>
          允許<strong>成員</strong>新增工作排程行（關閉後仍可檢視／編輯／完成既有工作）
        </span>
      </label>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-700">{ok}</p> : null}
    </form>
  )
}
