'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'

export default function GlobalSearchBox({
  compact = false,
}: {
  compact?: boolean
}) {
  const router = useRouter()
  const [q, setQ] = useState('')

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const query = q.trim()
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : '/search')
  }

  return (
    <form
      onSubmit={onSubmit}
      className={
        compact
          ? 'flex min-w-0 flex-1 items-center gap-1 md:max-w-[14rem] lg:max-w-xs'
          : 'flex w-full items-center gap-2'
      }
      role="search"
    >
      <label className="sr-only" htmlFor="global-search-q">
        全局搜尋
      </label>
      <input
        id="global-search-q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={compact ? '搜尋…' : '搜尋項目／報價／聯絡人…'}
        className={
          compact
            ? 'min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-zinc-900'
            : 'min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-zinc-900'
        }
      />
      <button
        type="submit"
        className={
          compact
            ? 'shrink-0 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white'
            : 'shrink-0 rounded-xl bg-zinc-900 px-3 py-2.5 text-sm font-semibold text-white'
        }
      >
        搜
      </button>
    </form>
  )
}
