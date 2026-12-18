import { prepareEntityUploads, prepareScheduleUploads } from '@/lib/media/client-webp'

/** Client helper: keep PDF originals; compress images; POST to entity attachments API. */
export async function uploadEntityScopedFiles(opts: {
  entityId: string
  entityContractId?: string
  entityTaskId?: string
  files: File[]
  onStatus?: (msg: string) => void
}) {
  const { entityId, entityContractId, entityTaskId, files, onStatus } = opts
  if (!files.length) return
  onStatus?.(`① 準備中（${files.length}）…`)
  const prepared = await prepareEntityUploads(files, (msg) => onStatus?.(`① ${msg}`))
  if (!prepared.length) throw new Error('準備失敗：沒有可上傳的內容')

  onStatus?.(`② 上傳中（${prepared.length}）…`)
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 60000)
  let res: Response
  try {
    res = await fetch('/api/entities/attachments', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entityId,
        entityContractId: entityContractId || undefined,
        entityTaskId: entityTaskId || undefined,
        files: prepared.map((p) => ({
          ...p,
          // Keep .pdf in display for PDF originals; strip only for images.
          displayName:
            p.mimeType === 'application/pdf'
              ? p.sourceName.replace(/\.pdf$/i, '') || p.fileName.replace(/\.pdf$/i, '')
              : p.sourceName.replace(/\.[^.]+$/, ''),
        })),
      }),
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

  const json = (await res.json().catch(() => null)) as {
    ok?: boolean
    error?: string
  } | null
  if (!res.ok || json?.ok === false) {
    throw new Error(json?.error || `上傳失敗 HTTP ${res.status}`)
  }
}

/** Prepare one file and call entity doc OCR (PDF still rasterized ephemerally for vision). */
export async function runEntityDocOcr(opts: {
  kind: 'contract' | 'task'
  file: File
  onStatus?: (msg: string) => void
}) {
  opts.onStatus?.('轉檔中…')
  const prepared = await prepareScheduleUploads([opts.file], (msg) =>
    opts.onStatus?.(`轉檔：${msg}`)
  )
  const first = prepared[0]
  if (!first?.dataBase64) throw new Error('轉檔失敗')

  opts.onStatus?.('AI 辨識中…')
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 35000)
  try {
    const res = await fetch('/api/entities/doc-ocr', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: opts.kind, dataBase64: first.dataBase64 }),
      signal: controller.signal,
    })
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null
    if (!res.ok || !json?.ok) {
      throw new Error(String(json?.error || `辨識失敗 HTTP ${res.status}`))
    }
    return json
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('辨識逾時')
    }
    throw err
  } finally {
    window.clearTimeout(timer)
  }
}
