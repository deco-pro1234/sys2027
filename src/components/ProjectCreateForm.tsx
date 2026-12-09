'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { createProject } from '@/app/actions/projects'

export default function ProjectCreateForm({
  staff,
  customers,
}: {
  staff: Array<{ id: string; name: string; role: string }>
  customers: Array<{ id: string; name: string; companyName: string | null }>
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setPending(true)
    setError('')
    try {
      const fd = new FormData(e.currentTarget)
      const id = await createProject(fd)
      router.push(`/projects/${id}`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '建立失敗')
      setPending(false)
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-zinc-900">新增項目</h2>
      <p className="text-xs text-zinc-500">
        可不經報價直接建立項目。應收請之後在項目頁自行新增；由報價接單則會自動種子化期數。
      </p>
      <label className="block text-xs">
        <span className="mb-1 block text-zinc-500">名稱</span>
        <input
          name="title"
          required
          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          placeholder="例如：某大廈翻新工程"
        />
      </label>
      <label className="block text-xs">
        <span className="mb-1 block text-zinc-500">客戶（可選）</span>
        <select name="customerId" className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm">
          <option value="">不指定</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.companyName ? `${c.companyName}／` : ''}
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs">
        <span className="mb-1 block text-zinc-500">負責人</span>
        <select name="ownerId" required className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm">
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.role}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs">
        <span className="mb-1 block text-zinc-500">備註</span>
        <input
          name="notes"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          placeholder="可選"
        />
      </label>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '建立中…' : '建立項目'}
      </button>
    </form>
  )
}
