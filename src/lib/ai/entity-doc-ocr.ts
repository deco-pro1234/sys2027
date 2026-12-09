import { bufferToWebp, imageDataUrl } from '@/lib/media/server-webp'
import { aiApiKey, aiBaseUrl, aiRequestHeaders, resolveAiVisionModel } from '@/lib/ai/config'
import { isProviderPolicyError, visionModelFallbackChain } from '@/lib/ai/models'

export type EntityContractOcrResult = {
  title: string
  counterparty: string
  startAt: string
  endAt: string
  note: string
}

export type EntityTaskOcrResult = {
  title: string
  content: string
  dueAt: string
}

function clean(raw: unknown, max = 200) {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

function cleanDate(raw: unknown) {
  const s = String(raw || '').trim()
  const m = s.match(/(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})/)
  if (m) {
    return `${m[1]}-${String(Number(m[2])).padStart(2, '0')}-${String(Number(m[3])).padStart(2, '0')}`
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  return ''
}

async function visionJson(input: {
  buffer: Buffer
  system: string
  userText: string
}): Promise<Record<string, unknown> | null> {
  const apiKey = aiApiKey()
  if (!apiKey) return null
  const visionModel = await resolveAiVisionModel()
  const converted = await bufferToWebp(input.buffer)
  const dataUrl = imageDataUrl(converted.buffer, converted.mimeType)
  const models = visionModelFallbackChain(visionModel, aiBaseUrl())

  for (const model of models) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 25000)
    try {
      const res = await fetch(`${aiBaseUrl()}/chat/completions`, {
        method: 'POST',
        headers: aiRequestHeaders(),
        body: JSON.stringify({
          model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: input.system },
            {
              role: 'user',
              content: [
                { type: 'text', text: input.userText },
                { type: 'image_url', image_url: { url: dataUrl } },
              ],
            },
          ],
        }),
        signal: controller.signal,
      })
      if (!res.ok) {
        const errText = await res.text().catch(() => '')
        if (isProviderPolicyError(res.status, errText)) continue
        continue
      }
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>
      }
      const content = json.choices?.[0]?.message?.content
      if (!content) continue
      return JSON.parse(content) as Record<string, unknown>
    } catch {
      // try next model
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}

export async function extractEntityContractFromImage(input: {
  buffer: Buffer
}): Promise<EntityContractOcrResult | null> {
  const parsed = await visionJson({
    buffer: input.buffer,
    system: `你是香港商業合約／租約／協議掃描件欄位抽取器。只輸出 JSON，不要 markdown。
欄位（繁中；不確定則空字串）：
- title: 合約／協議名稱或主旨
- counterparty: 對方公司／人名
- startAt: 開始日 YYYY-MM-DD（若有）
- endAt: 結束／到期日 YYYY-MM-DD（若有）
- note: 其他有用摘要（金額、條款重點），一句繁中
不要虛構；看不清就留空。`,
    userText: '這是合約或協議文件圖像。請抽取標題、對方、起迄日期與簡短備註。',
  })
  if (!parsed) return null
  return {
    title: clean(parsed.title, 120),
    counterparty: clean(parsed.counterparty, 120),
    startAt: cleanDate(parsed.startAt),
    endAt: cleanDate(parsed.endAt),
    note: clean(parsed.note, 400),
  }
}

export async function extractEntityTaskFromImage(input: {
  buffer: Buffer
}): Promise<EntityTaskOcrResult | null> {
  const parsed = await visionJson({
    buffer: input.buffer,
    system: `你是香港工程／商務待辦事項抽取器。只輸出 JSON，不要 markdown。
欄位（繁中；不確定則空字串）：
- title: 事項短標題
- content: 內容／說明
- dueAt: 到期日 YYYY-MM-DD（若有）
不要虛構；看不清就留空。`,
    userText: '這是與待辦／事項相關的文件或截圖。請抽取標題、內容與到期日。',
  })
  if (!parsed) return null
  return {
    title: clean(parsed.title, 120),
    content: clean(parsed.content, 800),
    dueAt: cleanDate(parsed.dueAt),
  }
}
