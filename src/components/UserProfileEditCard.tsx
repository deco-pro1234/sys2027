'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import type { UserRole } from '@prisma/client'
import { ROLE_LABELS } from '@/lib/roles'
import { updateUserProfile, resetUserPassword } from '@/app/actions/users'
import DeleteUserButton from '@/components/DeleteUserButton'
import EditModeControls, { fieldClass } from '@/components/EditModeControls'

const ROLES: UserRole[] = ['ADMIN', 'FINANCE', 'QUOTER', 'UPDATER']

export default function UserProfileEditCard({
  user,
  waEnabled,
  isSelf,
}: {
  user: {
    id: string
    name: string
    email: string
    phoneDigits: string | null
    role: UserRole
    canCreateLedgerEntries: boolean
    canUsePersonal: boolean
  }
  waEnabled: boolean
  isSelf: boolean
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const [pending, setPending] = useState(false)
  const [pwdPending, setPwdPending] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [pwdError, setPwdError] = useState('')
  const [pwdOk, setPwdOk] = useState('')

  function cancelEdit() {
    setEditing(false)
    setError('')
    setOk('')
    setFormKey((k) => k + 1)
  }

  async function onSaveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!editing) return
    setPending(true)
    setError('')
    setOk('')
    try {
      const fd = new FormData(e.currentTarget)
      await updateUserProfile(user.id, fd)
      setOk('已儲存')
      setEditing(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗')
    } finally {
      setPending(false)
    }
  }

  async function onResetPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setPwdPending(true)
    setPwdError('')
    setPwdOk('')
    try {
      const fd = new FormData(form)
      await resetUserPassword(user.id, fd)
      form.reset()
      setPwdOk('已重設密碼')
      router.refresh()
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : '重設失敗')
    } finally {
      setPwdPending(false)
    }
  }

  return (
    <li className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-medium text-zinc-900">
            {user.name}
            {isSelf ? (
              <span className="ml-2 text-xs font-normal text-zinc-400">（目前登入）</span>
            ) : null}
          </div>
          <div className="text-sm text-zinc-500">{user.email}</div>
          <div className="mt-1 text-xs text-zinc-500">
            {user.phoneDigits ? `電話 ${user.phoneDigits}` : '未設電話'}
            {waEnabled ? (
              <span className="ml-2 text-emerald-700">· 已在 WhatsApp 白名單</span>
            ) : user.phoneDigits ? (
              <span className="ml-2 text-amber-700">· 未加入白名單</span>
            ) : null}
          </div>
        </div>
        <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-600">
          {ROLE_LABELS[user.role]}
        </span>
      </div>

      <form key={formKey} onSubmit={(e) => void onSaveProfile(e)} className="mt-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-zinc-500">
            {editing ? '編輯中' : '檢視中。按「編輯」後才可修改。'}
          </p>
          <EditModeControls
            editing={editing}
            pending={pending}
            onEdit={() => {
              setOk('')
              setError('')
              setEditing(true)
            }}
            onCancel={cancelEdit}
            saveLabel="儲存資料"
          />
        </div>
        <input
          name="name"
          defaultValue={user.name}
          required
          readOnly={!editing}
          className={fieldClass(editing)}
          placeholder="姓名"
        />
        <input
          name="phoneDigits"
          defaultValue={user.phoneDigits || ''}
          inputMode="tel"
          readOnly={!editing}
          placeholder="電話 852…"
          className={fieldClass(editing)}
        />
        <select
          name="role"
          defaultValue={user.role}
          disabled={!editing}
          className={fieldClass(editing)}
        >
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </select>
        <label className="flex items-start gap-2 text-sm text-zinc-700">
          <input
            type="checkbox"
            name="waWhitelist"
            defaultChecked={waEnabled}
            disabled={!editing}
            className="mt-1"
          />
          <span>加入 WhatsApp 白名單</span>
        </label>
        <label className="flex items-start gap-2 text-sm text-zinc-700">
          <input
            type="checkbox"
            name="canCreateLedgerEntries"
            defaultChecked={user.canCreateLedgerEntries}
            disabled={!editing}
            className="mt-1"
          />
          <span>可輸入帳目（Ledger 收支入帳）</span>
        </label>
        <label className="flex items-start gap-2 text-sm text-zinc-700">
          <input
            type="checkbox"
            name="canUsePersonal"
            defaultChecked={user.canUsePersonal}
            disabled={!editing}
            className="mt-1"
          />
          <span>可使用個人記事／私帳（需公司已開通個人域）</span>
        </label>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        {ok ? <p className="text-sm text-emerald-700">{ok}</p> : null}
      </form>

      <form onSubmit={(e) => void onResetPassword(e)} className="mt-3 space-y-2 border-t border-zinc-100 pt-3">
        <p className="text-xs text-zinc-500">重設密碼（需明確輸入新密碼後才生效）</p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            name="password"
            type="password"
            minLength={8}
            required
            placeholder="新密碼"
            className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={pwdPending}
            className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {pwdPending ? '…' : '重設密碼'}
          </button>
        </div>
        {pwdError ? <p className="text-sm text-red-600">{pwdError}</p> : null}
        {pwdOk ? <p className="text-sm text-emerald-700">{pwdOk}</p> : null}
      </form>

      {!isSelf ? <DeleteUserButton userId={user.id} userName={user.name} /> : null}
    </li>
  )
}
