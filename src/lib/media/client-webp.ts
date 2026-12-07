'use client'

export type ClientWebpPage = {
  blob: Blob
  fileName: string
  sourceName: string
  page: number
}

const MAX_EDGE = 1600
const WEBP_QUALITY = 0.72
const MAX_PAGES = 20

function canvasToWebpBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('無法產生 WebP'))
        else resolve(blob)
      },
      'image/webp',
      WEBP_QUALITY
    )
  })
}

function fitSize(width: number, height: number) {
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

async function imageFileToWebp(file: File): Promise<ClientWebpPage> {
  const bitmap = await createImageBitmap(file)
  const size = fitSize(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 不可用')
  ctx.drawImage(bitmap, 0, 0, size.width, size.height)
  bitmap.close()
  const blob = await canvasToWebpBlob(canvas)
  const base = file.name.replace(/\.[^.]+$/, '') || 'drawing'
  return {
    blob,
    fileName: `${base}.webp`,
    sourceName: file.name,
    page: 1,
  }
}

async function pdfFileToWebpPages(file: File): Promise<ClientWebpPage[]> {
  const pdfjs = await import('pdfjs-dist')
  // Use CDN worker matching installed version when available
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`

  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  const pageCount = Math.min(doc.numPages, MAX_PAGES)
  const pages: ClientWebpPage[] = []
  const base = file.name.replace(/\.[^.]+$/, '') || 'drawing'

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await doc.getPage(pageNum)
    const viewport1 = page.getViewport({ scale: 1 })
    const scale = Math.min(2, MAX_EDGE / Math.max(viewport1.width, viewport1.height))
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 不可用')
    await page.render({ canvasContext: ctx, viewport, canvas }).promise
    const blob = await canvasToWebpBlob(canvas)
    pages.push({
      blob,
      fileName: pageCount > 1 ? `${base}-p${pageNum}.webp` : `${base}.webp`,
      sourceName: pageCount > 1 ? `${file.name} p.${pageNum}` : file.name,
      page: pageNum,
    })
  }

  return pages
}

/** Convert PDF / PNG / JPG / WebP into one or more WebP blobs for upload. */
export async function convertUploadFilesToWebp(files: FileList | File[]): Promise<ClientWebpPage[]> {
  const list = Array.from(files)
  if (list.length === 0) return []
  const out: ClientWebpPage[] = []

  for (const file of list) {
    const mime = (file.type || '').toLowerCase()
    const name = file.name.toLowerCase()
    const isPdf = mime === 'application/pdf' || name.endsWith('.pdf')
    const isImage =
      mime.startsWith('image/') ||
      /\.(png|jpe?g|webp)$/i.test(name)

    if (isPdf) {
      out.push(...(await pdfFileToWebpPages(file)))
      continue
    }
    if (isImage) {
      if (mime === 'image/webp' || name.endsWith('.webp')) {
        // Still re-encode via canvas for size cap
        out.push(await imageFileToWebp(file))
      } else {
        out.push(await imageFileToWebp(file))
      }
      continue
    }
    throw new Error(`不支援的檔案：${file.name}（請用 PDF／PNG／JPG）`)
  }

  if (out.length > MAX_PAGES) {
    throw new Error(`一次最多轉換 ${MAX_PAGES} 頁／圖`)
  }
  return out
}
