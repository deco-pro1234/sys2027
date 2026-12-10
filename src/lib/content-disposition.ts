/** ASCII-safe Content-Disposition for downloads (CJK must not appear raw). */
export function attachmentContentDisposition(fileName: string) {
  const raw = String(fileName || 'download').trim() || 'download'
  const ascii = raw
    .replace(/[^\x20-\x7E]+/g, '_')
    .replace(/["\\]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
  const fallback = ascii || 'download'
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(raw)}`
}
