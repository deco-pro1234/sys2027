'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  COMPANY_LEDGER_CSV_SAMPLE_ROWS,
  COMPANY_LEDGER_CSV_TEMPLATE_HEADERS,
  PERSONAL_LEDGER_CSV_SAMPLE_ROWS,
  PERSONAL_LEDGER_CSV_TEMPLATE_HEADERS,
} from '@/lib/ledger-csv-import'
import { toCsvWithBom } from '@/lib/csv'

export type LedgerCsvImportResult = {
  imported: number
  skipped: number
  errors: Array<{ lineNo: number; message: string }>
}

function downloadTemplate(kind: 'personal' | 'company') {
  const headers =
    kind === 'personal'
      ? [...PERSONAL_LEDGER_CSV_TEMPLATE_HEADERS]
      : [...COMPANY_LEDGER_CSV_TEMPLATE_HEADERS]
  const rows =
    kind === 'personal' ? PERSONAL_LEDGER_CSV_SAMPLE_ROWS : COMPANY_LEDGER_CSV_SAMPLE_ROWS
  const blob = new Blob([toCsvWithBom(headers, rows)], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = kind === 'personal' ? 'personal-ledger-template.csv' : 'company-ledger-template.csv'
  a.click()
  URL.revokeObjectURL(url)
}

export default function LedgerCsvImportForm({
  kind,
  action,
}: {
  kind: 'personal' | 'company'
  action: (formData: FormData) => Promise<LedgerCsvImportResult>
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [result, setResult] = useState<LedgerCsvImportResult | null>(null)
  const [error, setError] = useState('')

  return (
    <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900">CSV／Excel 匯入</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            下載範本後可用 Excel 編輯，另存為 CSV（UTF-8）再上傳。一次最多 300 列。
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadTemplate(kind)}
          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-800"
        >
          下載範本
        </button>
      </div>
      <form
        className="mt-3 flex flex-wrap items-end gap-2"
        action={(formData) => {
          startTransition(async () => {
            setError('')
            setResult(null)
            try {
              const next = await action(formData)
              setResult(next)
              router.refresh()
            } catch (e) {
              setError(e instanceof Error ? e.message : '匯入失敗')
            }
          })
        }}
      >
        <input
          type="file"
          name="file"
          accept=".csv,text/csv"
          required
          className="block w-full max-w-md text-xs text-zinc-700 file:mr-2 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {pending ? '匯入中…' : '開始匯入'}
        </button>
      </form>
      {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
      {result ? (
        <div className="mt-2 space-y-1 text-xs text-zinc-600">
          <p>
            成功 {result.imported} 筆
            {result.skipped ? ` · 略過／失敗 ${result.skipped}` : ''}
          </p>
          {result.errors.slice(0, 8).map((e) => (
            <p key={`${e.lineNo}-${e.message}`} className="text-red-600">
              第 {e.lineNo} 列：{e.message}
            </p>
          ))}
          {result.errors.length > 8 ? (
            <p className="text-zinc-500">…尚有 {result.errors.length - 8} 則錯誤</p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
