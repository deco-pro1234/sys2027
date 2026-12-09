'use client'

import IconTrash from '@/components/IconTrash'
import type { ScheduleAttachmentView } from '@/components/project-schedule-types'

export function formatBytes(n: number | null) {
  if (!n || n <= 0) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export default function ProjectScheduleAttachmentPanel({
  attachments,
  canEdit,
  uploading,
  uploadStatus,
  pending,
  onUpload,
  onDelete,
}: {
  attachments: ScheduleAttachmentView[]
  canEdit: boolean
  uploading: boolean
  uploadStatus: string
  pending: boolean
  onUpload: (files: File[]) => void
  onDelete: (attachmentId: string) => void
}) {
  return (
    <div className="mt-3 border-t border-zinc-200/80 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-zinc-500">
          施工圖附件 · {attachments.length}
        </div>
        {canEdit ? (
          // iOS Safari: display:none / .hidden file inputs ignore label taps — keep opacity-0 overlay.
          <label
            className={`relative inline-flex cursor-pointer items-center overflow-hidden rounded-lg bg-white px-2 py-1 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200 ${
              uploading || pending ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            <span>{uploading ? '處理中…' : '上傳 PDF／圖'}</span>
            <input
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/jpg,image/webp,.pdf,.png,.jpg,.jpeg,.webp"
              multiple
              disabled={uploading || pending}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              onChange={(e) => {
                // Copy File objects BEFORE clearing value — iOS FileList goes empty after reset.
                const picked = Array.from(e.target.files || [])
                e.target.value = ''
                if (picked.length > 0) onUpload(picked)
              }}
            />
          </label>
        ) : null}
      </div>
      {uploadStatus ? (
        <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-xs font-medium text-amber-900">
          {uploadStatus}
        </p>
      ) : null}
      {attachments.length > 0 ? (
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {attachments.map((att) => (
            <li key={att.id} className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={att.fileUrl}
                alt={att.fileName || 'attachment'}
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="flex items-start justify-between gap-1 px-2 py-1.5">
                <div className="min-w-0">
                  <div className="truncate text-[10px] text-zinc-600">
                    {att.sourceName || att.fileName}
                  </div>
                  <div className="text-[10px] text-zinc-400">{formatBytes(att.size)}</div>
                </div>
                {canEdit ? (
                  <button
                    type="button"
                    disabled={pending}
                    className="btn-danger-ghost inline-flex shrink-0 items-center justify-center"
                    onClick={() => {
                      if (!window.confirm('刪除此附件？')) return
                      onDelete(att.id)
                    }}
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
        <p className="mt-2 text-xs text-zinc-400">尚未上傳施工圖。</p>
      )}
    </div>
  )
}

