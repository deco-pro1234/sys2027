import type { ProjectStatus } from '@prisma/client'
import { parseHkDatetimeLocal, SCHEDULE_KINDS } from '@/lib/schedule'

export const PROJECT_STATUSES: ProjectStatus[] = ['ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED']

export function parseProjectStatus(raw: FormDataEntryValue | null): ProjectStatus {
  const value = String(raw || '').trim() as ProjectStatus
  if (!PROJECT_STATUSES.includes(value)) throw new Error('無效項目狀態')
  return value
}

export function readScheduleForm(formData: FormData) {
  const kindRaw = String(formData.get('kind') || 'OTHER').trim().toUpperCase()
  const kind = SCHEDULE_KINDS.some((k) => k.value === kindRaw) ? kindRaw : 'OTHER'
  const title = String(formData.get('title') || '').trim()
  const location = String(formData.get('location') || '').trim() || null
  const notes = String(formData.get('notes') || '').trim() || null
  // iOS datetime-local may include seconds; parseHkDatetimeLocal accepts them.
  const startsAt = parseHkDatetimeLocal(String(formData.get('startsAt') || ''))
  const endsRaw = String(formData.get('endsAt') || '').trim()
  const endsAt = endsRaw ? parseHkDatetimeLocal(endsRaw) : null
  if (endsAt && endsAt.getTime() < startsAt.getTime()) {
    throw new Error('結束時間不可早於開始時間')
  }
  if (!title) throw new Error('請填寫工作名稱／內容標題')
  return { kind, title, location, notes, startsAt, endsAt }
}

export const MAX_SCHEDULE_ATTACHMENTS = 20
export const MAX_ATTACHMENT_BYTES = 3.5 * 1024 * 1024

export function collectUploadBlobs(formData: FormData) {
  const entries = formData.getAll('files')
  const blobs: Array<{ blob: Blob; name: string }> = []
  for (const entry of entries) {
    if (typeof entry === 'string') continue
    // Next/undici may yield File or Blob; avoid brittle instanceof File
    const anyEntry = entry as Blob & { name?: string; size: number }
    if (!anyEntry || typeof anyEntry.arrayBuffer !== 'function') continue
    if (!anyEntry.size || anyEntry.size <= 0) continue
    blobs.push({
      blob: anyEntry,
      name: typeof anyEntry.name === 'string' && anyEntry.name ? anyEntry.name : 'upload.bin',
    })
  }
  return blobs
}

