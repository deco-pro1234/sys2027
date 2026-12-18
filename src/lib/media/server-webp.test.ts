import { describe, expect, it } from 'vitest'
import { isPdfBuffer, pdfDataUrl } from './server-webp'

describe('server-webp pdf helpers', () => {
  it('detects PDF magic bytes', () => {
    expect(isPdfBuffer(Buffer.from('%PDF-1.4\n…'))).toBe(true)
    expect(isPdfBuffer(Buffer.from([0xff, 0xd8, 0xff]))).toBe(false)
    expect(isPdfBuffer(Buffer.from(''))).toBe(false)
  })

  it('builds a pdf data URL', () => {
    const buf = Buffer.from('%PDF-1.4')
    expect(pdfDataUrl(buf)).toBe(`data:application/pdf;base64,${buf.toString('base64')}`)
  })
})
