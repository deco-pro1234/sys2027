'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteLedgerAttachment } from '@/app/actions/finance'
import IconTrash from '@/components/IconTrash'
import { prepareScheduleUploads } from '@/lib/media/client-webp'

export type LedgerAttachmentView = {
  id: string
  fileUrl: string
  fileName: string | null
  sourceName: string | null
  size: number | null
}

type PendingFile = {
  key: string
  file: File
  displayName: string
}

function formatBytes(n: number | null) {
  if (!n || n <= 0) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export async function uploadLedgerAttachments(
  ledgerEntryId: string,
  pending: PendingFile[],
  onStatus?: (msg: string) => void
) {
  if (pending.length === 0) return
  onStatus?.(`① 轉檔中（${pending.length}）…`)
  const prepared = await prepareScheduleUploads(
    pending.map((p) => p.file),
    (msg) => onStatus?.(`① ${msg}`)
  )
  if (prepared.length === 0) throw new Error('轉檔失敗：沒有可上傳的內容')

  const files = prepared.map((p, i) => ({
    ...p,
    displayName: pending[i]?.displayName?.trim() || p.sourceName.replace(/\.[^.]+$/, ''),
  }))

  onStatus?.(`② 上傳中（${files.length}）…`)
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 60000)
  let res: Response
  try {
    res = await fetch('/api/finance/ledger-attachments', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ledgerEntryId, files }),
      signal: controller.signal,
    })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('上傳逾時（60s）')
    }
    throw err instanceof Error ? err : new Error(String(err))
  } finally {
    window.clearTimeout(timer)
  }

  const rawText = await res.text()
  let json: { error?: string; ok?: boolean } | null = null
  try {
    json = JSON.parse(rawText) as { error?: string; ok?: boolean }
  } catch {
    json = null
  }
  if (!res.ok || json?.ok === false) {
    throw new Error(json?.error || `上傳失敗 HTTP ${res.status}`)
  }
}

/** Pending file picker + display-name inputs for create form. */
export function LedgerPendingAttachments({
  pending,
  onChange,
  disabled,
  onAiRecognize,
  aiBusyKey,
  aiModuleActive = true,
}: {
  pending: PendingFile[]
  onChange: (next: PendingFile[]) => void
  disabled?: boolean
  /** Manual AI OCR for one pending file (create form only — before save). */
  onAiRecognize?: (file: File, key: string) => void
  aiBusyKey?: string | null
  aiModuleActive?: boolean
}) {
  return (
    <div className="space-y-2 rounded-xl border border-dashed border-zinc-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-zinc-500">附件（收據／單據）</div>
        <label
          className={`relative inline-flex cursor-pointer items-center overflow-hidden rounded-lg bg-zinc-900 px-2 py-1 text-xs font-semibold text-white ${
            disabled ? 'pointer-events-none opacity-50' : ''
          }`}
        >
          <span>加入 PDF／圖</span>
          <input
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/jpg,image/webp,.pdf,.png,.jpg,.jpeg,.webp"
            multiple
            disabled={disabled}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            onChange={(e) => {
              const picked = Array.from(e.target.files || [])
              e.target.value = ''
              if (!picked.length) return
              onChange([
                ...pending,
                ...picked.map((file) => ({
                  key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
                  file,
                  displayName: file.name.replace(/\.[^.]+$/, ''),
                })),
              ])
            }}
          />
        </label>
      </div>
      <p className="text-[11px] text-zinc-500">
        可為每個附件輸入名稱（例如「供應商發票」「支付憑證」）。
        {onAiRecognize
          ? '上傳後、儲存前按「AI 辨識」可填入內容／金額／日期／備註；入帳後金額與日期不可再改。'
          : '點縮圖可放大檢視；入帳後金額／日期不可更改。'}
      </p>
      {pending.length === 0 ? (
        <p className="text-xs text-zinc-400">尚未加入附件</p>
      ) : (
        <ul className="space-y-2">
          {pending.map((p) => (
            <li key={p.key} className="flex flex-wrap items-end gap-2">
              <label className="min-w-[10rem] flex-1 text-xs">
                <span className="mb-1 block text-zinc-500">附件名稱</span>
                <input
                  value={p.displayName}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange(
                      pending.map((row) =>
                        row.key === p.key ? { ...row, displayName: e.target.value } : row
                      )
                    )
                  }
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                />
              </label>
              <div className="pb-2 text-[11px] text-zinc-400">{p.file.name}</div>
              {onAiRecognize ? (
                <button
                  type="button"
                  disabled={disabled || !aiModuleActive || aiBusyKey === p.key}
                  onClick={() => onAiRecognize(p.file, p.key)}
                  className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900 disabled:opacity-50"
                  title={aiModuleActive ? 'AI 辨識此附件' : 'AI 板塊未開通'}
                >
                  {aiBusyKey === p.key ? '辨識中…' : 'AI 辨識'}
                </button>
              ) : null}
              <button
                type="button"
                disabled={disabled}
                className="btn-danger-ghost inline-flex items-center justify-center"
                onClick={() => onChange(pending.filter((row) => row.key !== p.key))}
                aria-label="移除附件"
                title="移除附件"
              >
                <IconTrash className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function AttachmentPreviewLightbox({
  att,
  onClose,
}: {
  att: LedgerAttachmentView
  onClose: () => void
}) {
  const label = att.sourceName || att.fileName || 'attachment'
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-label={`檢視 ${label}`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 text-white">
        <div className="min-w-0 truncate text-sm font-semibold">{label}</div>
        <div className="flex shrink-0 gap-2">
          <a
            href={att.fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold"
          >
            開新分頁
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold"
          >
            關閉
          </button>
        </div>
      </div>
      <div
        className="flex min-h-0 flex-1 items-center justify-center p-3"
        onClick={onClose}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={att.fileUrl}
          alt={label}
          className="max-h-full max-w-full object-contain"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
    </div>
  )
}

/** Existing attachments on a ledger row + optional add-more. */
export function LedgerAttachmentPanel({
  ledgerEntryId,
  attachments,
  canManage,
  aiModuleActive = true,
}: {
  ledgerEntryId: string
  attachments: LedgerAttachmentView[]
  canManage: boolean
  /** Kept for callers; AI OCR belongs on the create form before save. */
  aiModuleActive?: boolean
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<PendingFile[]>([])
  const [preview, setPreview] = useState<LedgerAttachmentView | null>(null)

  async function onUploadDraft() {
    if (draft.length === 0) return
    setUploading(true)
    setError('')
    try {
      await uploadLedgerAttachments(ledgerEntryId, draft, setStatus)
      setDraft([])
      setStatus('')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '上傳失敗')
      setStatus('')
    } finally {
      setUploading(false)
    }
  }

  async function onDelete(id: string) {
    if (!window.confirm('刪除此附件？')) return
    setPending(true)
    setError('')
    try {
      await deleteLedgerAttachment(ledgerEntryId, id)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '刪除失敗')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mt-2 space-y-2 border-t border-zinc-100 pt-2">
      <div className="text-[11px] font-semibold text-zinc-500">
        附件 · {attachments.length}
        {attachments.length > 0 ? (
          <span className="ml-1 font-normal text-zinc-400">（點縮圖檢視）</span>
        ) : null}
      </div>
      {attachments.length > 0 ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {attachments.map((att) => (
            <li key={att.id} className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
              <button
                type="button"
                className="block w-full text-left"
                onClick={() => setPreview(att)}
                aria-label={`檢視 ${att.sourceName || att.fileName || '附件'}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={att.fileUrl}
                  alt={att.sourceName || att.fileName || 'attachment'}
                  className="aspect-[4/3] w-full object-cover"
                />
              </button>
              <div className="flex items-start justify-between gap-1 px-2 py-1.5">
                <div className="min-w-0">
                  <div className="truncate text-[10px] font-medium text-zinc-700">
                    {att.sourceName || att.fileName}
                  </div>
                  <div className="text-[10px] text-zinc-400">{formatBytes(att.size)}</div>
                </div>
                {canManage ? (
                  <button
                    type="button"
                    disabled={pending}
                    className="btn-danger-ghost inline-flex shrink-0 items-center justify-center"
                    onClick={() => void onDelete(att.id)}
                    aria-label="刪除附件"
                    title="刪除附件"
                  >
                    <IconTrash className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[11px] text-zinc-400">尚無附件</p>
      )}

      {canManage ? (
        <div className="space-y-2">
          <LedgerPendingAttachments
            pending={draft}
            onChange={setDraft}
            disabled={uploading || pending}
            aiModuleActive={aiModuleActive}
          />
          {draft.length > 0 ? (
            <button
              type="button"
              disabled={uploading || pending}
              onClick={() => void onUploadDraft()}
              className="rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {uploading ? '上傳中…' : `上傳 ${draft.length} 個附件`}
            </button>
          ) : null}
          {status ? <p className="text-[11px] text-amber-800">{status}</p> : null}
        </div>
      ) : null}
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      {preview ? (
        <AttachmentPreviewLightbox att={preview} onClose={() => setPreview(null)} />
      ) : null}
    </div>
  )
}
