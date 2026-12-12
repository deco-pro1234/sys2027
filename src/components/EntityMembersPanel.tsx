'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { removeEntityMember, upsertEntityMember } from '@/app/actions/entities'
import IconTrash from '@/components/IconTrash'

export type EntityMemberView = {
  id: string
  userId: string
  name: string
  email: string
  role: 'VIEW' | 'EDIT'
}

export type EntityMemberCandidate = {
  id: string
  name: string
  email: string
}

const inputClass =
  'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base sm:text-sm'

export default function EntityMembersPanel({
  entityId,
  members,
  candidates,
  canManage,
}: {
  entityId: string
  members: EntityMemberView[]
  candidates: EntityMemberCandidate[]
  canManage: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')

  if (!canManage && members.length === 0) return null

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
      <h2 className="text-sm font-semibold text-zinc-900">授權成員</h2>
      <p className="mt-1 text-xs text-zinc-500">
        管理員／財務員預設可見全部實體。其他角色須加入此處才可看見。
      </p>

      {canManage ? (
        <form
          className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const fd = new FormData(form)
            run(async () => {
              await upsertEntityMember(entityId, fd)
              form.reset()
            })
          }}
        >
          <label className="block text-sm sm:col-span-1">
            <span className="mb-1 block text-xs font-medium text-zinc-500">用戶</span>
            <select name="userId" required className={inputClass} defaultValue="">
              <option value="" disabled>
                選擇用戶
              </option>
              {candidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}（{u.email}）
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-zinc-500">權限</span>
            <select name="role" defaultValue="VIEW" className={inputClass}>
              <option value="VIEW">唯讀</option>
              <option value="EDIT">可編輯</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={pending || candidates.length === 0}
            className="rounded-xl bg-zinc-900 px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            加入／更新
          </button>
        </form>
      ) : null}

      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}

      {members.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">尚無授權成員</p>
      ) : (
        <ul className="mt-3 divide-y divide-zinc-100 text-sm">
          {members.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2 py-2">
              <div>
                <div className="font-medium text-zinc-900">{m.name}</div>
                <div className="text-xs text-zinc-500">
                  {m.email} · {m.role === 'EDIT' ? '可編輯' : '唯讀'}
                </div>
              </div>
              {canManage ? (
                <button
                  type="button"
                  disabled={pending}
                  aria-label="移除"
                  onClick={() => {
                    if (!confirm(`移除 ${m.name}？`)) return
                    run(() => removeEntityMember(entityId, m.userId))
                  }}
                  className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 disabled:opacity-50"
                >
                  <IconTrash className="h-4 w-4" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
