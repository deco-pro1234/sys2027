import { bufferToWebp, imageDataUrl } from '@/lib/media/server-webp'
import { aiApiKey, aiBaseUrl, resolveAiVisionModel } from '@/lib/ai/config'

export type QuoteScopeLineDraft = {
  description: string
  quantity: number
  unitPrice: number
}

export type QuoteScopeOcrResult = {
  title: string | null
  notes: string | null
  lines: QuoteScopeLineDraft[]
  warnings: string[]
}

const MAX_LINES = 40
const MAX_PAGES = 4

function normalizeQty(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw * 100) / 100
  }
  const n = Number(String(raw || '').replace(/,/g, '').replace(/[^\d.]/g, ''))
  if (!Number.isFinite(n) || !(n > 0)) return 1
  return Math.round(n * 100) / 100
}

/**
 * Only keep unit price when the source clearly states a number.
 * Default 0 — never invent pricing.
 */
function normalizeUnitPrice(raw: unknown, explicit: unknown): number {
  const flagged =
    explicit === true ||
    explicit === 'true' ||
    String(explicit || '').toLowerCase() === 'yes'
  if (!flagged) return 0
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return Math.round(raw * 100) / 100
  }
  const n = Number(String(raw || '').replace(/,/g, '').replace(/[^\d.]/g, ''))
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.round(n * 100) / 100
}

async function toDataUrl(buffer: Buffer) {
  const converted = await bufferToWebp(buffer)
  return imageDataUrl(converted.buffer, converted.mimeType)
}

/**
 * Vision: client work-scope docs → quote line drafts (no invented prices).
 */
export async function extractQuoteScopeFromImages(buffers: Buffer[]): Promise<QuoteScopeOcrResult | null> {
  const apiKey = aiApiKey()
  if (!apiKey) return null
  const visionModel = await resolveAiVisionModel()

  const pages = buffers.slice(0, MAX_PAGES)
  if (!pages.length) return null

  const dataUrls: string[] = []
  for (const buf of pages) {
    dataUrls.push(await toDataUrl(buf))
  }

  const system = `你是香港裝修／工程公司的「報價範圍拆解」助手。只輸出 JSON，不要 markdown。
從客戶提供的清單、規格、WhatsApp 截圖、手寫或 PDF 頁面，拆成報價明細草稿。

輸出欄位：
- title: string|null 建議報價標題（地點＋工程簡述）
- notes: string|null 非明細內容（地址、時限、注意事項）繁中一句至數句
- warnings: string[] 模糊、可能漏項、看不清等提醒
- lines: array，每項：
  - description: string 工程項目說明（繁中；單位可寫入描述，如「天花批盪 約40㎡」）
  - quantity: number 預設 1；文件有明確數量才用
  - unitPrice: number 預設 0
  - priceExplicit: boolean 文件白紙黑字有單價／金額才 true

硬規則：
1. 只拆「做咩工程」，不要虛構價錢；無明確單價 → unitPrice=0 且 priceExplicit=false。
2. 一項工程一行；過碎可合併（如拆卸＋清走）。
3. 最多 ${MAX_LINES} 行；超過就合併次要項並在 warnings 說明。
4. 不要輸出條款全文、付款方法；那些留 notes 一句帶過即可。
5. 看不清就 warnings，不要猜。`

  const content: Array<
    | { type: 'text'; text: string }
    | { type: 'image_url'; image_url: { url: string } }
  > = [
    {
      type: 'text',
      text: `請拆解以下 ${dataUrls.length} 頁客戶文件為報價明細草稿。`,
    },
    ...dataUrls.map((url) => ({
      type: 'image_url' as const,
      image_url: { url },
    })),
  ]

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 45000)
  try {
    const res = await fetch(`${aiBaseUrl()}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: visionModel,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content },
        ],
      }),
      signal: controller.signal,
    })
    if (!res.ok) return null
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const raw = json.choices?.[0]?.message?.content
    if (!raw) return null
    const parsed = JSON.parse(raw) as Record<string, unknown>

    const linesRaw = Array.isArray(parsed.lines) ? parsed.lines : []
    const lines: QuoteScopeLineDraft[] = []
    for (const row of linesRaw.slice(0, MAX_LINES)) {
      if (!row || typeof row !== 'object') continue
      const r = row as Record<string, unknown>
      const description = String(r.description || '').trim()
      if (!description) continue
      lines.push({
        description: description.slice(0, 500),
        quantity: normalizeQty(r.quantity),
        unitPrice: normalizeUnitPrice(r.unitPrice, r.priceExplicit),
      })
    }

    const warnings = Array.isArray(parsed.warnings)
      ? parsed.warnings.map((w) => String(w).trim()).filter(Boolean).slice(0, 12)
      : []

    if (!lines.length) {
      warnings.push('未能拆出工程明細，請換更清晰文件或人手輸入')
    }

    return {
      title: parsed.title ? String(parsed.title).trim().slice(0, 120) || null : null,
      notes: parsed.notes ? String(parsed.notes).trim().slice(0, 800) || null : null,
      lines,
      warnings,
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export const __quoteScopeOcrLimits = { MAX_LINES, MAX_PAGES }
