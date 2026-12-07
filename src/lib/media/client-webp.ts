'use client'

export type ClientWebpPage = {
  blob: Blob
  fileName: string
  sourceName: string
  page: number
}

const MAX_EDGE = 1400
const JPEG_QUALITY = 0.78
const MAX_PAGES = 20

function canvasToJpegBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size === 0) reject(new Error('無法產生 JPEG（瀏覽器 Canvas 匯出失敗）'))
        else resolve(blob)
      },
      'image/jpeg',
      JPEG_QUALITY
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

/** Resize + JPEG so uploads stay small and sharp is optional on the server. */
async function imageFileToJpeg(file: File): Promise<ClientWebpPage> {
  try {
    const bitmap = await createImageBitmap(file)
    const size = fitSize(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 不可用')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, size.width, size.height)
    ctx.drawImage(bitmap, 0, 0, size.width, size.height)
    bitmap.close()
    const blob = await canvasToJpegBlob(canvas)
    const base = file.name.replace(/\.[^.]+$/, '') || 'drawing'
    return {
      blob,
      fileName: `${base}.jpg`,
      sourceName: file.name,
      page: 1,
    }
  } catch (err) {
    // Last resort: send original bytes
    const msg = err instanceof Error ? err.message : String(err)
    if (file.size > 8 * 1024 * 1024) {
      throw new Error(`圖片處理失敗且原檔過大：${msg}`)
    }
    return {
      blob: file,
      fileName: file.name || 'drawing.jpg',
      sourceName: file.name,
      page: 1,
    }
  }
}

async function pdfFileToPages(file: File): Promise<ClientWebpPage[]> {
  // Explicit browser build — avoids Node entry / engines checks issues
  const pdfjs = await import('pdfjs-dist/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs'

  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  const pageCount = Math.min(doc.numPages, MAX_PAGES)
  const pages: ClientWebpPage[] = []
  const base = file.name.replace(/\.[^.]+$/, '') || 'drawing'

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await doc.getPage(pageNum)
    const viewport1 = page.getViewport({ scale: 1 })
    const scale = Math.min(1.8, MAX_EDGE / Math.max(viewport1.width, viewport1.height))
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 不可用')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvasContext: ctx, viewport, canvas }).promise
    const blob = await canvasToJpegBlob(canvas)
    pages.push({
      blob,
      fileName: pageCount > 1 ? `${base}-p${pageNum}.jpg` : `${base}.jpg`,
      sourceName: pageCount > 1 ? `${file.name} p.${pageNum}` : file.name,
      page: pageNum,
    })
  }

  return pages
}

async function blobToBase64(blob: Blob) {
  const buf = await blob.arrayBuffer()
  const bytes = new Uint8Array(buf)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export type PreparedUpload = {
  sourceName: string
  fileName: string
  mimeType: string
  dataBase64: string
}

/** Convert files client-side, then base64 for JSON upload (avoids multipart quirks). */
export async function prepareScheduleUploads(files: FileList | File[]): Promise<PreparedUpload[]> {
  const list = Array.from(files)
  if (list.length === 0) return []
  const pages: ClientWebpPage[] = []

  for (const file of list) {
    const mime = (file.type || '').toLowerCase()
    const name = file.name.toLowerCase()
    const isPdf = mime === 'application/pdf' || name.endsWith('.pdf')
    const isImage = mime.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(name)

    if (isPdf) {
      try {
        pages.push(...(await pdfFileToPages(file)))
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        throw new Error(`PDF 轉換失敗（${file.name}）：${msg}`)
      }
      continue
    }
    if (isImage) {
      pages.push(await imageFileToJpeg(file))
      continue
    }
    throw new Error(`不支援的檔案：${file.name}（請用 PDF／PNG／JPG）`)
  }

  if (pages.length > MAX_PAGES) {
    throw new Error(`一次最多轉換／上傳 ${MAX_PAGES} 頁／圖`)
  }

  const out: PreparedUpload[] = []
  for (const page of pages) {
    const dataBase64 = await blobToBase64(page.blob)
    out.push({
      sourceName: page.sourceName,
      fileName: page.fileName,
      mimeType: page.blob.type || 'image/jpeg',
      dataBase64,
    })
  }
  return out
}

/** @deprecated use prepareScheduleUploads */
export async function convertUploadFilesToWebp(files: FileList | File[]) {
  return prepareScheduleUploads(files).then((rows) =>
    rows.map((row, i) => ({
      blob: new Blob([Uint8Array.from(atob(row.dataBase64), (c) => c.charCodeAt(0))], {
        type: row.mimeType,
      }),
      fileName: row.fileName,
      sourceName: row.sourceName,
      page: i + 1,
    }))
  )
}
