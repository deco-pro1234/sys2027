'use client'

import { useEffect, useState } from 'react'
import IconTrash from '@/components/IconTrash'

export type EntityAttachmentThumb = {
  id: string
  fileUrl: string
  fileName: string | null
  sourceName: string | null
  mimeType?: string | null
  size?: number | null
}

function formatBytes(n: number | null | undefined) {
  if (!n || n <= 0) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

/** Preview URL that streams bytes (avoids blank tab from large data: links). */
export function entityAttachmentHref(id: string, download = false) {
  return `/api/entities/attachments/${id}${download ? '?download=1' : ''}`
}

function guessPdf(att: EntityAttachmentThumb) {
  if ((att.mimeType || '').toLowerCase() === 'application/pdf') return true
  const name = `${att.fileName || ''} ${att.sourceName || ''}`.toLowerCase()
  if (name.includes('.pdf')) return true
  if (att.fileUrl?.startsWith('data:application/pdf')) return true
  return false
}

function AttachmentPreviewOverlay({
  att,
  onClose,
}: {
  att: EntityAttachmentThumb
  onClose: () => void
}) {
  const href = entityAttachmentHref(att.id)
  const label = att.sourceName || att.fileName || att.id
  const isPdf = guessPdf(att)

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-zinc-950/90"
      role="dialog"
      aria-modal="true"
      aria-label={`預覽 ${label}`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 text-white">
        <div className="min-w-0 truncate text-sm font-medium">{label}</div>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href={entityAttachmentHref(att.id, true)}
            className="rounded-lg border border-white/20 px-2.5 py-1 text-xs font-semibold"
          >
            下載
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-zinc-900"
            aria-label="關閉預覽"
          >
            ✕ 關閉
          </button>
        </div>
      </div>
      <div
        className="flex min-h-0 flex-1 items-center justify-center p-3"
        onClick={onClose}
      >
        {isPdf ? (
          <iframe
            title={label}
            src={href}
            className="h-full min-h-[70vh] w-full max-w-5xl rounded-lg bg-white"
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={att.fileUrl || href}
            alt={label}
            className="max-h-full max-w-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        )}
      </div>
    </div>
  )
}

export default function EntityAttachmentGallery({
  attachments,
  canManage,
  onDelete,
  onAi,
  aiBusyId,
  aiEnabled,
}: {
  attachments: EntityAttachmentThumb[]
  canManage?: boolean
  onDelete?: (id: string) => void
  onAi?: (att: EntityAttachmentThumb) => void
  aiBusyId?: string | null
  aiEnabled?: boolean
}) {
  const [preview, setPreview] = useState<EntityAttachmentThumb | null>(null)

  if (!attachments.length) return null

  return (
    <>
      <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {attachments.map((att) => {
          const label = att.sourceName || att.fileName || att.id
          const previewHref = entityAttachmentHref(att.id)
          const downloadHref = entityAttachmentHref(att.id, true)
          const isPdf = guessPdf(att)
          return (
            <li
              key={att.id}
              className="overflow-hidden rounded-lg border border-zinc-200 bg-white"
            >
              <button
                type="button"
                className="block w-full text-left"
                onClick={() => setPreview(att)}
              >
                {isPdf ? (
                  <div className="flex aspect-[4/3] w-full items-center justify-center bg-zinc-100 text-xs font-semibold text-zinc-500">
                    PDF
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={att.fileUrl || previewHref}
                    alt={label}
                    className="aspect-[4/3] w-full bg-zinc-50 object-cover"
                  />
                )}
              </button>
              <div className="flex items-start justify-between gap-1 px-2 py-1.5">
                <div className="min-w-0">
                  <div className="truncate text-[10px] font-medium text-zinc-700">
                    {label}
                  </div>
                  {att.size ? (
                    <div className="text-[10px] text-zinc-400">
                      {formatBytes(att.size)}
                    </div>
                  ) : null}
                  <div className="mt-0.5 flex flex-wrap gap-2 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setPreview(att)}
                      className="underline text-zinc-600"
                    >
                      預覽
                    </button>
                    <a href={downloadHref} className="underline text-zinc-600">
                      下載
                    </a>
                  </div>
                </div>
                {canManage ? (
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {onAi ? (
                      <button
                        type="button"
                        disabled={aiBusyId === att.id || aiEnabled === false}
                        className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 disabled:opacity-50"
                        onClick={() => onAi(att)}
                        title={
                          aiEnabled === false ? 'AI 板塊未開通' : 'AI 辨識填欄'
                        }
                      >
                        {aiBusyId === att.id ? '…' : 'AI'}
                      </button>
                    ) : null}
                    {onDelete ? (
                      <button
                        type="button"
                        className="rounded border border-zinc-200 p-1 text-zinc-600"
                        onClick={() => onDelete(att.id)}
                        aria-label="刪除附件"
                        title="刪除附件"
                      >
                        <IconTrash className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
      {preview ? (
        <AttachmentPreviewOverlay
          att={preview}
          onClose={() => setPreview(null)}
        />
      ) : null}
    </>
  )
}
