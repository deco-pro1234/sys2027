'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { saveWhatsAppDefaultGroupAction } from '@/app/actions/whatsapp'
import { updateProjectWhatsAppGroup } from '@/app/actions/projects'

export type ProjectGroupRow = {
  id: string
  code: string
  title: string
  whatsappGroupJid: string | null
}

export default function WhatsAppGroupBindPanel({
  defaultGroupJid,
  projects,
}: {
  defaultGroupJid: string | null
  projects: ProjectGroupRow[]
}) {
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function run(label: string, fn: () => Promise<void>) {
    setError('')
    setMessage('')
    startTransition(async () => {
      try {
        await fn()
        setMessage(label)
      } catch (err) {
        setError(err instanceof Error ? err.message : '儲存失敗')
      }
    })
  }

  return (
    <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5">
      <div>
        <h2 className="text-sm font-semibold text-zinc-900">群組綁定</h2>
        <p className="mt-1 text-xs text-zinc-500">
          排程等項目營運提醒：有綁<strong>項目群</strong>→發去該群；否則發去<strong>大眾群</strong>（訊息會帶項目編號）。JID
          須以 <code className="rounded bg-zinc-100 px-1">@g.us</code> 結尾。儲存後會一併嘗試同步
          Gateway。
        </p>
      </div>

      <form
        className="space-y-2 rounded-xl border border-zinc-100 bg-zinc-50/80 p-3"
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          run('已儲存大眾群。', () => saveWhatsAppDefaultGroupAction(fd))
        }}
      >
        <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          大眾群組（公司預設）
        </label>
        <input
          name="whatsappDefaultGroupJid"
          defaultValue={defaultGroupJid || ''}
          placeholder="120363…@g.us"
          className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          儲存大眾群
        </button>
        <p className="text-[11px] text-zinc-500">
          亦可在{' '}
          <Link href="/settings/company" className="underline">
            設定 → 公司
          </Link>{' '}
          修改同一欄位。
        </p>
      </form>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          項目專屬群（進行中／暫停）
        </h3>
        {projects.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">目前沒有進行中項目。</p>
        ) : (
          <ul className="mt-2 divide-y divide-zinc-100">
            {projects.map((p) => (
              <li key={p.id} className="py-3">
                <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                  <div className="text-sm font-medium text-zinc-900">
                    {p.code}{' '}
                    <span className="font-normal text-zinc-500">{p.title}</span>
                  </div>
                  <Link href={`/projects/${p.id}`} className="text-xs font-semibold underline">
                    開項目
                  </Link>
                </div>
                <form
                  className="flex flex-col gap-2 sm:flex-row sm:items-center"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const fd = new FormData(e.currentTarget)
                    run(`已儲存 ${p.code} 項目群。`, () =>
                      updateProjectWhatsAppGroup(p.id, fd)
                    )
                  }}
                >
                  <input
                    name="whatsappGroupJid"
                    defaultValue={p.whatsappGroupJid || ''}
                    placeholder="留空＝用大眾群 · 120363…@g.us"
                    className="w-full flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={pending}
                    className="shrink-0 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-800 disabled:opacity-50"
                  >
                    儲存
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>

      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </section>
  )
}
