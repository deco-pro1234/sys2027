'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { addLedgerEntryUpdate } from '@/app/actions/finance'

export type LedgerEntryUpdateView = {
  id: string
  body: string
  createdAtLabel: string
  authorName: string
}

export default function LedgerEntryUpdatesPanel({
  ledgerEntryId,
  updates,
  canManage,
}: {
  ledgerEntryId: string
  updates: LedgerEntryUpdateView[]
  canManage: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [body, setBody] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!body.trim()) return
    setPending(true)
    setError('')
    try {
      const fd = new FormData()
      fd.set('body', body.trim())
      await addLedgerEntryUpdate(ledgerEntryId, fd)
      setBody('')
      setOpen(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '新增失敗')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mt-2 space-y-2 border-t border-zinc-100 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] font-semibold text-zinc-500">
          狀況更新 · {updates.length}
        </div>
        {canManage ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-semibold text-zinc-700"
          >
            {open ? '收合' : '＋ 新增備註'}
          </button>
        ) : null}
      </div>

      {open && canManage ? (
        <form onSubmit={(e) => void onSubmit(e)} className="space-y-2">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            required
            placeholder="例如：已轉帳／待補收據／客戶確認中…"
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {pending ? '儲存中…' : '發佈更新'}
          </button>
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
        </form>
      ) : null}

      {updates.length === 0 ? (
        <p className="text-[11px] text-zinc-400">尚無追加備註</p>
      ) : (
        <ul className="space-y-1.5">
          {updates.map((u) => (
            <li key={u.id} className="rounded-lg bg-zinc-50 px-2.5 py-1.5 text-xs">
              <div className="whitespace-pre-wrap text-zinc-800">{u.body}</div>
              <div className="mt-0.5 text-[10px] text-zinc-500">
                {u.createdAtLabel} · {u.authorName}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
