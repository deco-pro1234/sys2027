'use client'

import { useMemo, useState } from 'react'

type Props = {
  scope: 'company' | 'entity' | 'project' | 'my'
  /** Query params already including mode/year/month/from/to/entityId/projectId */
  params: Record<string, string | undefined | null>
  className?: string
  label?: string
}

function buildHref(scope: Props['scope'], params: Props['params']) {
  const q = new URLSearchParams()
  q.set('scope', scope)
  for (const [k, v] of Object.entries(params)) {
    if (v != null && String(v).trim()) q.set(k, String(v))
  }
  return `/api/finance/audit-export?${q.toString()}`
}

/** Downloads the audit ZIP for the current report period／scope. */
export default function AuditExportButton({
  scope,
  params,
  className,
  label = '匯出完整記錄',
}: Props) {
  const href = useMemo(() => buildHref(scope, params), [scope, params])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function onClick() {
    setBusy(true)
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
        : plain?.[1] || `audit_${scope}.zip`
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
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => void onClick()}
        disabled={busy}
        className={
          className ||
          'rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 disabled:opacity-50'
        }
      >
        {busy ? '匯出中…' : label}
      </button>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  )
}
