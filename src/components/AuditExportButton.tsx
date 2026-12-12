'use client'

import { useMemo, useState } from 'react'

type Format = 'zip' | 'csv' | 'xlsx'

type Props = {
  scope: 'company' | 'entity' | 'project' | 'my'
  /** Query params already including mode/year/month/from/to/entityId/projectId */
  params: Record<string, string | undefined | null>
  className?: string
  label?: string
  /** When true, also show Excel／CSV shortcuts (ZIP remains primary). */
  showFormats?: boolean
}

function buildHref(scope: Props['scope'], params: Props['params'], format: Format = 'zip') {
  const q = new URLSearchParams()
  q.set('scope', scope)
  q.set('format', format)
  for (const [k, v] of Object.entries(params)) {
    if (v != null && String(v).trim()) q.set(k, String(v))
  }
  return `/api/finance/audit-export?${q.toString()}`
}

/** Downloads the audit pack (ZIP with attachments, or Excel／CSV only). */
export default function AuditExportButton({
  scope,
  params,
  className,
  label = '匯出完整記錄',
  showFormats = true,
}: Props) {
  const hrefZip = useMemo(() => buildHref(scope, params, 'zip'), [scope, params])
  const hrefCsv = useMemo(() => buildHref(scope, params, 'csv'), [scope, params])
  const hrefXlsx = useMemo(() => buildHref(scope, params, 'xlsx'), [scope, params])
  const [busy, setBusy] = useState<Format | null>(null)
  const [error, setError] = useState('')

  async function onClick(format: Format) {
    const href = format === 'csv' ? hrefCsv : format === 'xlsx' ? hrefXlsx : hrefZip
    setBusy(format)
    setError('')
    try {
      const res = await fetch(href, { method: 'GET', credentials: 'same-origin' })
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
        : plain?.[1] || `audit_${scope}.${format}`
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : '匯出失敗')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void onClick('zip')}
          disabled={busy !== null}
          className={
            className ||
            'rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 disabled:opacity-50'
          }
        >
          {busy === 'zip' ? '匯出中…' : label}
        </button>
        {showFormats ? (
          <>
            <button
              type="button"
              onClick={() => void onClick('xlsx')}
              disabled={busy !== null}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-800 disabled:opacity-50"
            >
              {busy === 'xlsx' ? '匯出中…' : 'Excel'}
            </button>
            <button
              type="button"
              onClick={() => void onClick('csv')}
              disabled={busy !== null}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-800 disabled:opacity-50"
            >
              {busy === 'csv' ? '匯出中…' : 'CSV'}
            </button>
          </>
        ) : null}
      </div>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  )
}
