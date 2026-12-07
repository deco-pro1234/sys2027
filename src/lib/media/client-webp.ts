'use client'

export type ClientWebpPage = {
  blob: Blob
  fileName: string
  sourceName: string
  page: number
}

const MAX_EDGE = 1600
const EXPORT_QUALITY = 0.82
const MAX_PAGES = 20

function canvasToImageBlob(canvas: HTMLCanvasElement): Promise<{ blob: Blob; ext: 'webp' | 'jpg' }> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (webp) => {
        if (webp && webp.size > 0) {
          resolve({ blob: webp, ext: 'webp' })
          return
        }
        // Safari / some WebViews: image/webp unsupported → JPEG fallback
        canvas.toBlob(
          (jpg) => {
            if (!jpg || jpg.size === 0) reject(new Error('無法產生圖片（瀏覽器不支援 WebP／JPEG 匯出）'))
            else resolve({ blob: jpg, ext: 'jpg' })
          },
          'image/jpeg',
          EXPORT_QUALITY
        )
      },
      'image/webp',
      EXPORT_QUALITY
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

/** Images: send original file; server sharp converts to WebP (more reliable than canvas). */
async function imageFilePassthrough(file: File): Promise<ClientWebpPage> {
  return {
    blob: file,
    fileName: file.name,
    sourceName: file.name,
    page: 1,
  }
}

async function pdfFileToPages(file: File): Promise<ClientWebpPage[]> {
  const pdfjs = await import('pdfjs-dist')
  // Same-origin worker (CDN often blocked / version-mismatched)
  pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs'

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
    // White background (PDFs can be transparent → black JPEG)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvasContext: ctx, viewport, canvas }).promise
    const { blob, ext } = await canvasToImageBlob(canvas)
    pages.push({
      blob,
      fileName: pageCount > 1 ? `${base}-p${pageNum}.${ext}` : `${base}.${ext}`,
      sourceName: pageCount > 1 ? `${file.name} p.${pageNum}` : file.name,
      page: pageNum,
    })
  }

  return pages
}

/** Prepare upload payloads: images as-is; PDF pages rendered to WebP/JPEG. */
export async function convertUploadFilesToWebp(files: FileList | File[]): Promise<ClientWebpPage[]> {
  const list = Array.from(files)
  if (list.length === 0) return []
  const out: ClientWebpPage[] = []

  for (const file of list) {
    const mime = (file.type || '').toLowerCase()
    const name = file.name.toLowerCase()
    const isPdf = mime === 'application/pdf' || name.endsWith('.pdf')
    const isImage = mime.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(name)

    if (isPdf) {
      try {
        out.push(...(await pdfFileToPages(file)))
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        throw new Error(`PDF 轉換失敗（${file.name}）：${msg}`)
      }
      continue
    }
    if (isImage) {
      out.push(await imageFilePassthrough(file))
      continue
    }
    throw new Error(`不支援的檔案：${file.name}（請用 PDF／PNG／JPG）`)
  }

  if (out.length > MAX_PAGES) {
    throw new Error(`一次最多轉換／上傳 ${MAX_PAGES} 頁／圖`)
  }
  return out
}
