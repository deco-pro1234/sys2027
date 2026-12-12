'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { createEntity } from '@/app/actions/entities'

function depthLabel(depth: number) {
  if (depth <= 1) return '實體'
  if (depth === 2) return '分支'
  return '單元'
}

export default function EntityCreateForm({
  parentId = '',
  parentName = '',
  parentDepth = 0,
}: {
  /** When set, create as child (L2／L3). */
  parentId?: string
  parentName?: string
  /** Parent depth; child will be parentDepth+1. 0 = creating root L1. */
  parentDepth?: number
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const childDepth = parentId ? parentDepth + 1 : 1
  const layer = depthLabel(childDepth)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setPending(true)
    setError('')
    try {
      const fd = new FormData(form)
      if (parentId) fd.set('parentId', parentId)
      const id = await createEntity(fd)
      form.reset()
      router.push(`/entities/${id}`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '建立失敗')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-zinc-900">新增{layer}</h2>
      <p className="text-xs text-zinc-500">
        {parentId
          ? `將建立於「${parentName}」之下（${layer}）。入帳時可直接選此節點；上層報表會向上彙總子孫帳目。`
          : '建立頂層實體（公司／品牌）。其下可再加分支（L2）與單元（L3）。入帳時選實體即可，報表含本節點與子孫。'}
      </p>
      {parentId ? <input type="hidden" name="parentId" value={parentId} /> : null}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-xs">
          <span className="mb-1 block text-zinc-500">名稱</span>
          <input
            name="name"
            required
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            placeholder={
              childDepth === 1
                ? '例如：甲工程有限公司'
                : childDepth === 2
                  ? '例如：尖沙咀物業／機電部'
                  : '例如：A座／倉庫單元'
            }
          />
        </label>
        <label className="block text-xs">
          <span className="mb-1 block text-zinc-500">短碼（可選）</span>
          <input
            name="code"
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            placeholder="例如：A-CO"
          />
        </label>
      </div>
      <label className="block text-xs">
        <span className="mb-1 block text-zinc-500">備註</span>
        <input
          name="note"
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
        {pending ? '建立中…' : `建立${layer}`}
      </button>
    </form>
  )
}
