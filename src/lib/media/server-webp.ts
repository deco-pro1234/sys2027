import sharp from 'sharp'

const MAX_EDGE = 1600
const WEBP_QUALITY = 72

export type ConvertedWebp = {
  buffer: Buffer
  mimeType: 'image/webp'
  size: number
  width: number
  height: number
}

/** Re-encode image buffer to compact WebP (server-side safety net). */
export async function bufferToWebp(input: Buffer): Promise<ConvertedWebp> {
  const image = sharp(input, { failOn: 'none' }).rotate()
  const meta = await image.metadata()
  const width = meta.width || MAX_EDGE
  const height = meta.height || MAX_EDGE
  const needsResize = width > MAX_EDGE || height > MAX_EDGE

  let pipeline = image
  if (needsResize) {
    pipeline = pipeline.resize({
      width: MAX_EDGE,
      height: MAX_EDGE,
      fit: 'inside',
      withoutEnlargement: true,
    })
  }

  const buffer = await pipeline.webp({ quality: WEBP_QUALITY, effort: 4 }).toBuffer()
  const outMeta = await sharp(buffer).metadata()
  return {
    buffer,
    mimeType: 'image/webp',
    size: buffer.length,
    width: outMeta.width || width,
    height: outMeta.height || height,
  }
}

export function webpDataUrl(buffer: Buffer) {
  return `data:image/webp;base64,${buffer.toString('base64')}`
}

export function assertUploadableMime(mime: string) {
  const ok = ['image/webp', 'image/jpeg', 'image/jpg', 'image/png', 'application/pdf'].includes(
    mime.toLowerCase()
  )
  if (!ok) throw new Error('只接受 PDF／PNG／JPG／WebP')
}
