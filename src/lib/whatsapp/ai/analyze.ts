import type { AnalyzeResult, WhatsAppIntent } from '../skills/types'

const VALID_INTENTS: WhatsAppIntent[] = [
  'create_contact',
  'record_payment',
  'add_project_update',
  'help',
  'unknown',
]

function pickIntent(raw: unknown): WhatsAppIntent {
  const s = String(raw || '')
  return (VALID_INTENTS.includes(s as WhatsAppIntent) ? s : 'unknown') as WhatsAppIntent
}

/** Match "標籤：值" on a single line so "新建聯絡人：\\n公司名…" is not eaten as name. */
function lineField(text: string, labels: string[]) {
  const lines = text.split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    for (const label of labels) {
      const re = new RegExp(`^${label}\\s*[:：]?\\s*(.*)$`, 'i')
      const m = trimmed.match(re)
      if (!m) continue
      const value = (m[1] || '').trim()
      // Bare "聯絡人：" / "我想新建聯絡人" headers without a value — skip.
      if (!value) continue
      if (/^(幫我|我想|請|怎樣|如何|點)/.test(trimmed) && /新建|新增/.test(trimmed)) continue
      return value
    }
  }
  // Same-line fallback: "聯絡人alex曾" not starting a dedicated label-only header.
  for (const label of labels) {
    const re = new RegExp(`(?:^|[\\s　])${label}\\s*[:：]?\\s*([^\\n]+)`, 'i')
    const m = text.match(re)
    if (m?.[1]?.trim() && !/新建|新增/.test(m[0])) return m[1].trim()
  }
  return ''
}

function heuristicAnalyze(text: string): AnalyzeResult {
  const t = text.trim()
  const lower = t.toLowerCase()

  const wantsContact =
    /新建\s*聯絡人|新增\s*聯絡人|加\s*聯絡人|create\s*contact|新聯絡人/i.test(t) ||
    (/聯絡人/.test(t) && /(公司|電話|email|電郵|備註)/i.test(t))

  const wantsPayment = /入帳|記帳|收款|付款記錄|record\s*payment/i.test(t)
  const wantsUpdate = /項目更新|代輸入|寫日誌|project\s*update/i.test(t)
  const wantsHelp =
    /^(help|幫助|說明|點做|怎樣|怎麼|教我)/i.test(t) ||
    /我想新建聯絡人\s*$/i.test(t) ||
    /怎樣新建|如何新建|點新建/.test(t)

  const hasContactFields = Boolean(
    lineField(t, ['聯絡人', '姓名']) || lineField(t, ['公司名', '公司名稱', '公司'])
  )

  if (wantsHelp && !hasContactFields) {
    return {
      intent: wantsContact ? 'create_contact' : wantsPayment ? 'record_payment' : wantsUpdate ? 'add_project_update' : 'help',
      confidence: 0.7,
      fields: {},
      missing: wantsContact ? ['name'] : [],
      notes: 'heuristic_help',
    }
  }

  if (wantsContact) {
    const name = lineField(t, ['聯絡人', '姓名', 'name'])
    const companyName = lineField(t, ['公司名', '公司名稱', '公司', 'company'])
    const phone = lineField(t, ['電話', '手機', 'phone', 'tel']).replace(/\s+/g, '')
    const email = lineField(t, ['email', 'e-mail', '電郵', '郵箱']).replace(/\s+/g, '')
    const note = lineField(t, ['備註', '备注', 'note', 'remark'])
    const missing = name ? [] : ['name']
    return {
      intent: 'create_contact',
      confidence: name ? 0.85 : 0.55,
      fields: { name, companyName, phone, email, note },
      missing,
      notes: 'heuristic_contact',
    }
  }

  if (wantsPayment) {
    return {
      intent: 'record_payment',
      confidence: 0.6,
      fields: {},
      missing: [],
      notes: 'heuristic_payment',
    }
  }

  if (wantsUpdate) {
    return {
      intent: 'add_project_update',
      confidence: 0.6,
      fields: {},
      missing: [],
      notes: 'heuristic_update',
    }
  }

  if (wantsHelp || lower === '?' || t.length < 4) {
    return { intent: 'help', confidence: 0.8, fields: {}, missing: [], notes: 'heuristic_short' }
  }

  return { intent: 'unknown', confidence: 0.3, fields: {}, missing: [], notes: 'heuristic_unknown' }
}

type AiJson = {
  intent?: string
  confidence?: number
  fields?: Record<string, unknown>
  missing?: string[]
}

async function llmAnalyze(text: string): Promise<AnalyzeResult | null> {
  const apiKey = process.env.OPENAI_API_KEY || process.env.WA_AI_API_KEY
  if (!apiKey) return null

  const base = (process.env.OPENAI_BASE_URL || process.env.WA_AI_BASE_URL || 'https://api.openai.com/v1').replace(
    /\/$/,
    ''
  )
  const model = process.env.OPENAI_MODEL || process.env.WA_AI_MODEL || 'gpt-4o-mini'

  const system = `你是工程作業系統的 WhatsApp 指令解析器。只輸出 JSON，不要 markdown。
意圖 intent 只能是: create_contact | record_payment | add_project_update | help | unknown
create_contact fields: name, companyName, title, phone, email, address, taxId, note
若用戶只想知道怎麼做、資料不足，intent 可仍為該功能但 missing 列出缺欄，或 intent=help。
電話／email 請去掉多餘空白。粵語備註保留原文。`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: text },
        ],
      }),
      signal: controller.signal,
    })
    if (!res.ok) return null
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const content = json.choices?.[0]?.message?.content
    if (!content) return null
    const parsed = JSON.parse(content) as AiJson
    const intent = pickIntent(parsed.intent)
    return {
      intent,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.75,
      fields: parsed.fields && typeof parsed.fields === 'object' ? parsed.fields : {},
      missing: Array.isArray(parsed.missing) ? parsed.missing.map(String) : [],
      notes: 'llm',
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Prefer LLM when configured; always fall back to heuristics. */
export async function analyzeWhatsAppText(text: string): Promise<AnalyzeResult> {
  const llm = await llmAnalyze(text)
  if (llm) return llm
  return heuristicAnalyze(text)
}
