import type { AnalyzeResult, WhatsAppIntent } from '../skills/types'

const VALID_INTENTS: WhatsAppIntent[] = [
  'create_contact',
  'record_payment',
  'add_project_update',
  'query_receivables',
  'query_overdue',
  'payment_notice',
  'remind_receivables',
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

function extractMonthFields(text: string): { month?: string; monthOffset?: number } {
  const ym = text.match(/(20\d{2})\s*[-/年]\s*(\d{1,2})\s*月?/)
  if (ym) {
    return { month: `${ym[1]}-${String(Number(ym[2])).padStart(2, '0')}` }
  }
  if (/下下?個?月|next\s*month/i.test(text)) return { monthOffset: 1 }
  if (/上個?月|last\s*month|prev/i.test(text)) return { monthOffset: -1 }
  if (/本月|這個月|今個月|this\s*month/i.test(text)) return { monthOffset: 0 }
  return { monthOffset: 0 }
}

function extractProjectKey(text: string): string {
  const labeled = lineField(text, ['項目編號', '項目', '編號', 'project', 'code'])
  if (labeled) return labeled.replace(/^(付款通知|生成|查詢)\s*/i, '').trim()

  const afterNotice = text.match(
    /(?:付款通知|payment\s*notice|生成\s*付款通知|下載\s*付款通知)\s*[:：]?\s*([A-Za-z0-9][\w\-./]*)/i
  )
  if (afterNotice?.[1]) return afterNotice[1].trim()

  const codeLike = text.match(/\b([A-Z]{1,5}-?\d{2,}[\w\-]*)\b/)
  if (codeLike?.[1]) return codeLike[1]
  return ''
}

function heuristicAnalyze(text: string): AnalyzeResult {
  const t = text.trim()
  const lower = t.toLowerCase()

  const wantsHelp =
    /^(help|幫助|說明|使用說明|指令|menu)\s*$/i.test(t) ||
    /^(help|幫助|說明|點做|怎樣|怎麼|教我)/i.test(t) ||
    /我想新建聯絡人\s*$/i.test(t) ||
    /怎樣新建|如何新建|點新建|怎樣查應收|怎樣付款通知|怎樣催收|如何查逾期/.test(t)

  const wantsOverdue =
    /逾期|過期未付|過期未收|逾期未收|overdue/i.test(t) &&
    /應收|未收|未付|款|查|列表|有幾|多少|催/i.test(t)

  const wantsReceivablesQuery =
    /應收|到期應收|應收款|receivable|ar\b/i.test(t) &&
    /(本月|下月|上月|這個月|查|查詢|預算|有幾|多少|列表|20\d{2})/i.test(t)

  const wantsPaymentNotice =
    /付款通知|payment\s*notice|催款通知|應收通知/i.test(t) ||
    (/生成|下載|pdf/i.test(t) && /付款|應收|通知/i.test(t))

  const wantsRemind =
    /發送?\s*(收款|應收|逾期)?\s*提醒|催收提醒|自動提醒|remind\s*(receivable|payment)?/i.test(t) ||
    (/提醒/.test(t) && /(應收|逾期|收款|財務)/.test(t))

  const wantsContact =
    /新建\s*聯絡人|新增\s*聯絡人|加\s*聯絡人|create\s*contact|新聯絡人/i.test(t) ||
    (/聯絡人/.test(t) && /(公司|電話|email|電郵|備註)/i.test(t))

  const wantsPayment = /入帳|記帳|record\s*payment|登記收款|記一筆收/i.test(t)
  const wantsUpdate = /項目更新|代輸入|寫日誌|project\s*update/i.test(t)

  const hasContactFields = Boolean(
    lineField(t, ['聯絡人', '姓名']) || lineField(t, ['公司名', '公司名稱', '公司'])
  )

  if (wantsHelp && !hasContactFields) {
    let focus: WhatsAppIntent = 'help'
    if (wantsContact) focus = 'create_contact'
    else if (wantsOverdue) focus = 'query_overdue'
    else if (wantsReceivablesQuery) focus = 'query_receivables'
    else if (wantsPaymentNotice) focus = 'payment_notice'
    else if (wantsRemind) focus = 'remind_receivables'
    else if (wantsPayment) focus = 'record_payment'
    else if (wantsUpdate) focus = 'add_project_update'
    // Keep intent=help so we show skill helpText instead of running the query.
    if (focus !== 'help' && focus !== 'create_contact') {
      return {
        intent: 'help',
        confidence: 0.7,
        fields: { focusIntent: focus },
        missing: [],
        notes: 'heuristic_help',
      }
    }
    return {
      intent: focus,
      confidence: 0.7,
      fields: {},
      missing: wantsContact ? ['name'] : [],
      notes: 'heuristic_help',
    }
  }

  // Finance queries before generic "收款" / payment recording.
  if (wantsOverdue) {
    return {
      intent: 'query_overdue',
      confidence: 0.9,
      fields: {},
      missing: [],
      notes: 'heuristic_overdue',
    }
  }

  if (wantsRemind) {
    return {
      intent: 'remind_receivables',
      confidence: 0.85,
      fields: {},
      missing: [],
      notes: 'heuristic_remind',
    }
  }

  if (wantsPaymentNotice) {
    const projectCode = extractProjectKey(t)
    return {
      intent: 'payment_notice',
      confidence: projectCode ? 0.9 : 0.6,
      fields: { projectCode },
      missing: projectCode ? [] : ['projectCode'],
      notes: 'heuristic_payment_notice',
    }
  }

  if (wantsReceivablesQuery) {
    const monthFields = extractMonthFields(t)
    return {
      intent: 'query_receivables',
      confidence: 0.9,
      fields: monthFields,
      missing: [],
      notes: 'heuristic_receivables',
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
意圖 intent 只能是: create_contact | record_payment | add_project_update | query_receivables | query_overdue | payment_notice | remind_receivables | help | unknown
create_contact fields: name, companyName, title, phone, email, address, taxId, note
query_receivables fields: month (YYYY-MM) 或 monthOffset (0本月/1下月/-1上月)
payment_notice fields: projectCode
remind_receivables / query_overdue: fields 可空
若用戶只想知道怎麼做、資料不足，intent 可仍為該功能但 missing 列出缺欄，或 intent=help。
「查應收／逾期／付款通知／催收提醒」優先於「入帳」。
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

/** Exported for unit tests without LLM. */
export const __test = { heuristicAnalyze, extractMonthFields, extractProjectKey }
