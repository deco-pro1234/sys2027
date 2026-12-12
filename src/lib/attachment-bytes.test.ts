import { describe, expect, it } from 'vitest'
import { decodeDataUrl } from '@/lib/attachment-bytes'

describe('decodeDataUrl', () => {
  it('decodes base64 image data URLs', () => {
    const payload = Buffer.from('hello-receipt').toString('base64')
    const result = decodeDataUrl(`data:image/webp;base64,${payload}`)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.bytes.toString('utf8')).toBe('hello-receipt')
    expect(result.extHint).toBe('webp')
  })

  it('rejects empty or invalid URLs', () => {
    expect(decodeDataUrl('').ok).toBe(false)
    expect(decodeDataUrl('not-a-data-url').ok).toBe(false)
  })
})
