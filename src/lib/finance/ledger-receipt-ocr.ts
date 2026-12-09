import { prepareScheduleUploads } from '@/lib/media/client-webp'

export type LedgerReceiptOcrResult = {
  amount?: number | null
  date?: string | null
  content?: string | null
  note?: string | null
}

export type LedgerReceiptOcrProgress = (message: string) => void

/** Client-side receipt OCR against `/api/finance/ledger-ocr`. */
export async function runLedgerReceiptOcr(
  file: File,
  opts: {
    hintType: 'INCOME' | 'EXPENSE'
    onProgress?: LedgerReceiptOcrProgress
    signal?: AbortSignal
  }
): Promise<LedgerReceiptOcrResult> {
  if (
    !(
      file.type.startsWith('image/') ||
      file.type === 'application/pdf' ||
      /\.(png|jpe?g|webp|pdf)$/i.test(file.name)
    )
  ) {
    throw new Error('此檔案類型不支援 AI 辨識')
  }

  const prepared = await prepareScheduleUploads([file], (msg) =>
    opts.onProgress?.(`AI 辨識：${msg}`)
  )
  const first = prepared[0]
  if (!first?.dataBase64) {
    throw new Error('轉檔失敗：沒有可辨識頁面')
  }

  const controller = new AbortController()
  const onAbort = () => controller.abort()
  opts.signal?.addEventListener('abort', onAbort)
  const timer = window.setTimeout(() => controller.abort(), 30000)
  try {
    const res = await fetch('/api/finance/ledger-ocr', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dataBase64: first.dataBase64,
        mimeType: first.mimeType,
        hintType: opts.hintType,
      }),
      signal: controller.signal,
    })
    const json = (await res.json()) as {
      ok?: boolean
      error?: string
      amount?: number | null
      date?: string | null
      content?: string | null
      note?: string | null
    }
    if (!res.ok || !json.ok) {
      throw new Error(json.error || 'AI 辨識未能完成，請人手填寫')
    }
    return {
      amount: json.amount,
      date: json.date,
      content: json.content,
      note: json.note,
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('AI 辨識逾時，請人手填寫')
    }
    throw err
  } finally {
    window.clearTimeout(timer)
    opts.signal?.removeEventListener('abort', onAbort)
  }
}
