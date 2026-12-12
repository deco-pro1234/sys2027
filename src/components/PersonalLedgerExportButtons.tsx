'use client'

import { useState } from 'react'

type Format = 'zip' | 'csv' | 'xlsx'

async function download(format: Format) {
  const res = await fetch(`/api/personal/ledger-export?format=${format}`, {
    method: 'GET',
    credentials: 'same-origin',
  })
  if (!res.ok) {
    let msg = `匯出失敗（${res.status}）`
    try {
      const j = (await res.json()) as { error?: string }
      if (j.error) msg = j.error
    } catch {
      // ignore
    }
    throw new Error(msg)
  }
  const blob = await res.blob()
  const cd = res.headers.get('Content-Disposition') || ''
  const utf = /filename\*=UTF-8''([^;]+)/i.exec(cd)
  const plain = /filename="([^"]+)"/.exec(cd)
  const fileName = utf?.[1]
    ? decodeURIComponent(utf[1])
    : plain?.[1] || `personal_ledger.${format}`
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** 私帳：Excel／CSV／ZIP 匯出（全部日期；與公司公帳分離）。 */
export default function PersonalLedgerExportButtons() {
  const [busy, setBusy] = useState<Format | null>(null)
  const [error, setError] = useState('')

  async function onClick(format: Format) {
    setBusy(format)
    setError('')
    try {
      await download(format)
    } catch (err) {
      setError(err instanceof Error ? err.message : '匯出失敗')
    } finally {
      setBusy(null)
    }
  }

  const btn =
    'rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-800 disabled:opacity-50'

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-1.5">
        <button type="button" className={btn} disabled={busy !== null} onClick={() => void onClick('xlsx')}>
          {busy === 'xlsx' ? '匯出中…' : '匯出 Excel'}
        </button>
        <button type="button" className={btn} disabled={busy !== null} onClick={() => void onClick('csv')}>
          {busy === 'csv' ? '匯出中…' : '匯出 CSV'}
        </button>
        <button type="button" className={btn} disabled={busy !== null} onClick={() => void onClick('zip')}>
          {busy === 'zip' ? '匯出中…' : '匯出 ZIP'}
        </button>
      </div>
      <p className="max-w-xs text-right text-[11px] leading-snug text-zinc-500">
        私帳目前無附件欄；公司公帳請用財務「匯出完整記錄」（含憑證）。
      </p>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  )
}
