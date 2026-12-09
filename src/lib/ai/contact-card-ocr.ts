import { bufferToWebp, imageDataUrl } from '@/lib/media/server-webp'
import { aiApiKey, aiBaseUrl, aiRequestHeaders, resolveAiVisionModel } from '@/lib/ai/config'
import { isProviderPolicyError, visionModelFallbackChain } from '@/lib/ai/models'

export type ContactCardOcrResult = {
  name: string
  companyName: string
  title: string
  phone: string
  email: string
  address: string
  taxId: string
  note: string
}

function clean(raw: unknown, max = 120) {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

function cleanPhone(raw: unknown) {
  const s = String(raw || '').replace(/[^\d+\-\s()]/g, '').replace(/\s+/g, ' ').trim()
  return s.slice(0, 40)
}

function cleanEmail(raw: unknown) {
  const s = String(raw || '').trim()
  if (!s.includes('@')) return ''
  return s.slice(0, 120)
}

/**
 * Vision OCR for a business card / contact screenshot.
 * Empty strings when unsure — caller keeps manual entry.
 */
export async function extractContactFieldsFromImage(input: {
  buffer: Buffer
}): Promise<ContactCardOcrResult | null> {
  const apiKey = aiApiKey()
  if (!apiKey) return null
  const visionModel = await resolveAiVisionModel()

  const converted = await bufferToWebp(input.buffer)
  const dataUrl = imageDataUrl(converted.buffer, converted.mimeType)

  const system = `你是香港工程／商務名片欄位抽取器。只輸出 JSON，不要 markdown。
欄位（繁中為主；不確定則空字串）：
- name: 聯絡人姓名
- companyName: 公司／機構名稱
- title: 職銜
- phone: 電話（可含國碼；多個取第一個流動／主要）
- email: 電郵
- address: 地址
- taxId: 商業登記／稅號（若有）
- note: 其他有用字（網站、傳真、部門等），一句繁中
不要虛構姓名或電話；看不清就留空。`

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
            { role: 'system', content: system },
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: '這是名片或聯絡人資料圖像。請抽取姓名、公司、職銜、電話、電郵、地址等欄位。',
                },
                { type: 'image_url', image_url: { url: dataUrl } },
              ],
            },
          ],
        }),
        signal: controller.signal,
      })
      const rawBody = await res.text()
      if (!res.ok) {
        let detail = rawBody.slice(0, 200)
        try {
          const j = JSON.parse(rawBody) as { error?: { message?: string } }
          detail = j.error?.message || detail
        } catch {
          /* keep */
        }
        if (isProviderPolicyError(res.status, detail)) continue
        return null
      }
      const json = JSON.parse(rawBody) as {
        choices?: Array<{ message?: { content?: string } }>
      }
      const content = json.choices?.[0]?.message?.content
      if (!content) continue
      const parsed = JSON.parse(content) as Record<string, unknown>
      return {
        name: clean(parsed.name, 80),
        companyName: clean(parsed.companyName, 120),
        title: clean(parsed.title, 80),
        phone: cleanPhone(parsed.phone),
        email: cleanEmail(parsed.email),
        address: clean(parsed.address, 200),
        taxId: clean(parsed.taxId, 60),
        note: clean(parsed.note, 280),
      }
    } catch {
      continue
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}
