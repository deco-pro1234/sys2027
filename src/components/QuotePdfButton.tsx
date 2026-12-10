'use client'

import { useState } from 'react'

type Props = {
  quoteId: string
  quoteNumber: string
  /** When true, also offer formal-order PDF (same content, 正式訂單 title + signature blocks). */
  hasOrder?: boolean
}

/**
 * Opens the print layout. Prefer「下載 PDF」on that page (DOM→PDF, no URL footer).
 * Browser print is still available for preview; users must disable headers/footers.
 */
export default function QuotePdfButton({ quoteId, hasOrder = false }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function openPrint(kind: 'quotation' | 'order', autodownload: boolean) {
    setBusy(true)
    setError('')
    const q = new URLSearchParams()
    if (kind === 'order') q.set('kind', 'order')
    if (autodownload) q.set('autodownload', '1')
    const qs = q.toString()
    const url = `/quotes/${quoteId}/print${qs ? `?${qs}` : ''}`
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
          onClick={() => openPrint('quotation', true)}
          disabled={busy}
          className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? '開啟中…' : '下載報價 PDF'}
        </button>
        <a
          href={`/quotes/${quoteId}/print`}
          target="_blank"
          rel="noreferrer"
          className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-800"
        >
          預覽報價
        </a>
        {hasOrder ? (
          <>
            <button
              type="button"
              onClick={() => openPrint('order', true)}
              disabled={busy}
              className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              下載正式訂單 PDF
            </button>
            <a
              href={`/quotes/${quoteId}/print?kind=order`}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-800"
            >
              預覽正式訂單
            </a>
          </>
        ) : null}
      </div>
      <p className="text-[11px] text-zinc-500">
        下載 PDF 不會帶出系統網址。財務員／管理員可在預覽頁勾選加入公司簽名範本。
      </p>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  )
}
