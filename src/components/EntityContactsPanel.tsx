'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import {
  createEntityContact,
  linkEntityContact,
  unlinkEntityContact,
} from '@/app/actions/entities'
import ContactForm from '@/components/ContactForm'
import IconTrash from '@/components/IconTrash'

export type EntityContactView = {
  id: string
  customerId: string
  name: string
  companyName: string | null
  title: string | null
  phone: string | null
  email: string | null
  roleLabel: string | null
  note: string | null
}

export type ContactCandidate = {
  id: string
  name: string
  companyName: string | null
  phone: string | null
}

const inputClass =
  'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base sm:text-sm'

export default function EntityContactsPanel({
  entityId,
  contacts,
  candidates,
  canEdit,
  enableOcr,
}: {
  entityId: string
  contacts: EntityContactView[]
  candidates: ContactCandidate[]
  canEdit: boolean
  enableOcr: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [mode, setMode] = useState<'none' | 'create' | 'link'>('none')
  const [createRoleLabel, setCreateRoleLabel] = useState('')

  function run(fn: () => Promise<void>) {
    setError('')
    startTransition(async () => {
      try {
        await fn()
        setMode('none')
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : '操作失敗')
      }
    })
  }

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">通訊錄</h2>
            <p className="mt-1 text-xs text-zinc-500">
              此實體的窗口聯絡人（掛入全域聯絡人；移除只取消關聯）。
            </p>
          </div>
          {canEdit ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => setMode((m) => (m === 'create' ? 'none' : 'create'))}
                className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {mode === 'create' ? '收起' : '＋ 新增聯絡人'}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => setMode((m) => (m === 'link' ? 'none' : 'link'))}
                className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 disabled:opacity-50"
              >
                {mode === 'link' ? '收起' : '掛入現有'}
              </button>
            </div>
          ) : null}
        </div>

        {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

        {canEdit && mode === 'create' ? (
          <div className="mt-4 space-y-3 border-t border-zinc-100 pt-4">
            <p className="text-xs text-zinc-500">建立全域聯絡人並加入此實體通訊錄。</p>
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-zinc-500">窗口角色（可選）</span>
              <input
                value={createRoleLabel}
                onChange={(e) => setCreateRoleLabel(e.target.value)}
                placeholder="例如：財務窗口"
                className={inputClass}
              />
            </label>
            <ContactForm
              enableOcr={enableOcr}
              submitLabel="建立並加入通訊錄"
              action={async (fd) => {
                if (createRoleLabel.trim()) fd.set('roleLabel', createRoleLabel.trim())
                await createEntityContact(entityId, fd)
                setCreateRoleLabel('')
                setMode('none')
                router.refresh()
              }}
            />
          </div>
        ) : null}

        {canEdit && mode === 'link' ? (
          <form
            className="mt-4 space-y-3 border-t border-zinc-100 pt-4"
            onSubmit={(e) => {
              e.preventDefault()
              const fd = new FormData(e.currentTarget)
              run(() => linkEntityContact(entityId, fd))
            }}
          >
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-zinc-500">選擇聯絡人</span>
              <select name="customerId" required className={inputClass} defaultValue="">
                <option value="" disabled>
                  請選擇
                </option>
                {candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.companyName ? ` · ${c.companyName}` : ''}
                    {c.phone ? ` · ${c.phone}` : ''}
                  </option>
                ))}
              </select>
            </label>
            {!candidates.length ? (
              <p className="text-xs text-zinc-500">沒有可掛入的聯絡人（可能都已在通訊錄）。</p>
            ) : null}
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-zinc-500">窗口角色（可選）</span>
              <input name="roleLabel" placeholder="例如：工地負責人" className={inputClass} />
            </label>
            <button
              type="submit"
              disabled={pending || !candidates.length}
              className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {pending ? '處理中…' : '掛入通訊錄'}
            </button>
          </form>
        ) : null}
      </div>

      {!contacts.length ? (
        <p className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-500">
          尚無通訊錄聯絡人。
        </p>
      ) : (
        <ul className="space-y-2">
          {contacts.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4"
            >
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-zinc-900">
                  <Link href={`/contacts/${c.customerId}`} className="underline-offset-2 hover:underline">
                    {c.name}
                  </Link>
                  {c.roleLabel ? (
                    <span className="ml-2 text-xs font-medium text-zinc-500">{c.roleLabel}</span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-zinc-600">
                  {[c.companyName, c.title].filter(Boolean).join(' · ') || '—'}
                </p>
                <p className="mt-1 text-sm text-zinc-600">
                  {[c.phone, c.email].filter(Boolean).join(' · ') || '無電話／電郵'}
                </p>
                {c.note ? <p className="mt-1 text-xs text-zinc-500">{c.note}</p> : null}
              </div>
              {canEdit ? (
                <button
                  type="button"
                  disabled={pending}
                  title="自通訊錄移除"
                  onClick={() =>
                    run(async () => {
                      await unlinkEntityContact(entityId, c.customerId)
                    })
                  }
                  className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-red-600 disabled:opacity-50"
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
