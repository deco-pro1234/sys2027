/**
 * Resolve Attachment.fileUrl into raw bytes for ZIP packaging.
 * Supports data: URLs (primary ledger storage) and http(s) URLs.
 */

export type AttachmentBytesResult =
  | { ok: true; bytes: Buffer; extHint?: string }
  | { ok: false; reason: string }

function extFromMime(mime: string | null | undefined) {
  const m = (mime || '').toLowerCase()
  if (m.includes('pdf')) return 'pdf'
  if (m.includes('png')) return 'png'
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg'
  if (m.includes('webp')) return 'webp'
  if (m.includes('gif')) return 'gif'
  return undefined
}

export function decodeDataUrl(fileUrl: string): AttachmentBytesResult {
  const match = /^data:([^;,]+)?(?:;charset=[^;,]+)?(;base64)?,(.*)$/i.exec(fileUrl)
  if (!match) return { ok: false, reason: 'not_data_url' }
  const mime = match[1] || 'application/octet-stream'
  const isBase64 = Boolean(match[2])
  const payload = match[3] || ''
  try {
    const bytes = isBase64
      ? Buffer.from(payload, 'base64')
      : Buffer.from(decodeURIComponent(payload), 'utf8')
    if (!bytes.length) return { ok: false, reason: 'empty_data_url' }
    return { ok: true, bytes, extHint: extFromMime(mime) }
  } catch {
    return { ok: false, reason: 'data_url_decode_failed' }
  }
}

export async function resolveAttachmentBytes(
  fileUrl: string | null | undefined
): Promise<AttachmentBytesResult> {
  const url = String(fileUrl || '').trim()
  if (!url) return { ok: false, reason: 'missing_fileUrl' }

  if (url.startsWith('data:')) {
    return decodeDataUrl(url)
  }

  if (/^https?:\/\//i.test(url)) {
    try {
      const res = await fetch(url, { redirect: 'follow' })
      if (!res.ok) return { ok: false, reason: `http_${res.status}` }
      const ab = await res.arrayBuffer()
      const bytes = Buffer.from(ab)
      if (!bytes.length) return { ok: false, reason: 'empty_http_body' }
      const mime = res.headers.get('content-type')
      return { ok: true, bytes, extHint: extFromMime(mime) }
    } catch {
      return { ok: false, reason: 'http_fetch_failed' }
    }
  }

  return { ok: false, reason: 'unsupported_fileUrl' }
}
