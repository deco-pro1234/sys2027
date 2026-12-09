'use client'

import IconTrash from '@/components/IconTrash'

export type EntityAttachmentThumb = {
  id: string
  fileUrl: string
  fileName: string | null
  sourceName: string | null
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
  if (!attachments.length) return null

  return (
    <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {attachments.map((att) => {
        const label = att.sourceName || att.fileName || att.id
        const previewHref = entityAttachmentHref(att.id)
        const downloadHref = entityAttachmentHref(att.id, true)
        return (
          <li
            key={att.id}
            className="overflow-hidden rounded-lg border border-zinc-200 bg-white"
          >
            <a href={previewHref} target="_blank" rel="noreferrer" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={att.fileUrl || previewHref}
                alt={label}
                className="aspect-[4/3] w-full object-cover bg-zinc-50"
              />
            </a>
            <div className="flex items-start justify-between gap-1 px-2 py-1.5">
              <div className="min-w-0">
                <div className="truncate text-[10px] font-medium text-zinc-700">{label}</div>
                {att.size ? (
                  <div className="text-[10px] text-zinc-400">{formatBytes(att.size)}</div>
                ) : null}
                <div className="mt-0.5 flex flex-wrap gap-2 text-[10px]">
                  <a href={previewHref} target="_blank" rel="noreferrer" className="underline text-zinc-600">
                    預覽
                  </a>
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
                      title={aiEnabled === false ? 'AI 板塊未開通' : 'AI 辨識填欄'}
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
  )
}
