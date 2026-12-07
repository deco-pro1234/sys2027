'use client'

import { useState } from 'react'

type Props = {
  quoteId: string
  quoteNumber: string
}

/**
 * Browser print → Save as PDF gives correct Chinese + page breaks.
 * Canvas slicing cuts mid-line and was causing overflow/repeat artifacts.
 */
export default function QuotePdfButton({ quoteId }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function openPrint(autoprint: boolean) {
    setBusy(true)
    setError('')
    const url = `/quotes/${quoteId}/print${autoprint ? '?autoprint=1' : ''}`
    const win = window.open(url, '_blank', 'noopener,noreferrer')
    if (!win) {
      setError('無法開啟預覽視窗，請允許彈出式視窗後重試。')
      setBusy(false)
      return
    }
    setBusy(false)
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => openPrint(true)}
          disabled={busy}
          className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? '開啟中…' : '下載 PDF'}
        </button>
        <a
          href={`/quotes/${quoteId}/print`}
          target="_blank"
          rel="noreferrer"
          className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-800"
        >
          預覽／列印
        </a>
      </div>
      <p className="text-[11px] text-zinc-500">
        下載 PDF：開啟預覽後用系統列印對話框「儲存為 PDF」，可正確分頁。
      </p>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  )
}
