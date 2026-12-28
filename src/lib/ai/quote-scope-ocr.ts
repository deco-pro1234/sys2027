import { bufferToWebp, imageDataUrl } from '@/lib/media/server-webp'
import {
  aiApiKey,
  aiBaseUrl,
  aiRequestHeaders,
  resolveAiTextModel,
  resolveAiVisionModel,
} from '@/lib/ai/config'
import {
  explainProviderPolicyError,
  isProviderPolicyError,
  quoteOcrVisionChain,
  textModelFallbackChain,
  TOS_PASTE_HINT,
} from '@/lib/ai/models'
import { buildQuoteTitle, inferProjectBrief } from '@/lib/quote-title'

export type QuoteScopeLineDraft = {
  description: string
  quantity: number
  unitPrice: number
}

export type QuoteScopeOcrResult = {
  title: string | null
  notes: string | null
  /** Quote-level work / setup date YYYY-MM-DD */
  workDate: string | null
  /** Quote-level venue / location */
  location: string | null
  /** Short engineering summary for title, e.g. Pipe & Darpe 工程 */
  projectBrief: string | null
  /** Contact person if visible in source (WhatsApp / doc). */
  contactName: string | null
  lines: QuoteScopeLineDraft[]
  warnings: string[]
  /** Plain text recovered from images (two-step path). */
  transcribedText?: string | null
}

export type QuoteScopeOcrFailure = {
  ok: false
  error: string
  detail?: string
  httpStatus?: number
}

export type QuoteScopeOcrSuccess = {
  ok: true
} & QuoteScopeOcrResult

const MAX_LINES = 40
const MAX_PAGES = 4
const VISION_TIMEOUT_MS = 70000
const TEXT_TIMEOUT_MS = 45000

const DOMAIN_SYSTEM = `你是香港活動製作／舞台／展覽／裝修工程公司的「報價範圍拆解」助手。只輸出 JSON，不要 markdown。
輸入可能是：正式報價單表格、清單、PDF、WhatsApp 截圖、口語短訊（中英夾雜、粵語）、多則訊息合併文字。

輸出欄位：
- projectBrief: string|null 工程簡述（短，如「Pipe & Darpe 工程」「舞台／枱／raisers」），不要含日期／場地／聯絡人全名
- contactName: string|null 文件／對話中的客戶聯絡人短稱（如「AT - 威哥」「Rocky」）；沒有就 null
- title: string|null 建議報價標題，必須盡量用此格式：「施工日期簡寫D/M / 施工地點 / 聯絡人 / 工程簡述」（例：「16/12 / AWE Hall / AT - 威哥 / Pipe & Darpe 工程」）；缺項就省略該段，仍用「 / 」連接有的部分
- notes: string|null 非明細內容（setup／move-out 時段、注意事項、「帶定多 D 腳」等）繁中，可數句
- workDate: string|null 整張報價的施工／進場／演出日期，格式 YYYY-MM-DD（如 Set up 7/12、演出日期 2027/01/21、文件主日期）；年份不明可推今年／下年並 warnings
- location: string|null 整張報價的施工地點／場地／Venue（短名即可，如 AWE Hall）
- warnings: string[] 模糊、日期歧義、價錢合計式、可能漏項等提醒
- lines: array，每項：
  - description: string 工程項目說明（繁中為主；保留關鍵英文術語如 pipe & drape、panel 台、band raiser、marquee；尺寸／顏色寫入描述）
  - quantity: number 預設 1；文件有明確數量才用（如 x2 pcs、20 套、約470）
  - unitPrice: number 預設 0
  - priceExplicit: boolean 文件白紙黑字有單價／金額才 true

硬規則：
1. 只拆「做咩工程」，不要虛構價錢；無明確單價 → unitPrice=0 且 priceExplicit=false。
2. 括號價錢如 ($3600)、($1200人工)、(已報 $48000)、(未包含在原報價$7200)、(25000+21000) → priceExplicit=true；合計式可拆兩行或一行並 warnings 註明已加總。
3. 「已報／未包含／後加／人工」等字寫進 description 或 notes，價錢仍可填（明示金額）。
4. WhatsApp 行若以日期開頭（如 30/11、7/11、22/11）可寫入該行 description 前綴；整單 workDate 優先用演出／Set up／主日期。
5. 物流／現場備註（帶定多 D 唔同 size 既腳、即場改高度）→ notes，唔當獨立收費行（除非另有價錢）。
6. 一項工程一行；過碎可合併；最多 ${MAX_LINES} 行。
7. 不要輸出條款全文、付款方法。
8. 粵語口語（既、多 D、唔同、改位、拆場、返 set、反 set）要理解成工程內容，唔好當噪音丟掉。
9. 看不清／歧義就 warnings，不要猜價錢。
10. Set up／Move out／演出日期：日期寫入 workDate；場地寫入 location（整單欄位，不要放在 lines）。
11. title 與 projectBrief／location／contactName／workDate 保持一致；title 用日／月簡寫（如 16/12），不要寫成 YYYY-MM-DD。
12. 正式報價單表格（有項次、制作摘要、數量、單位、單價、金額）：每一資料列必須拆成一行。description＝制作摘要，並把規格／用料／備註併入；quantity＝數量欄（「約470」取 470）；unitPrice＝單價欄；有單價或金額則 priceExplicit=true。不要漏列。
13. 表頭／表尾日期與合計不是明細：制作日期、出貨日期、演出日期、報價日期、小寫、合計、大寫金額，一律不要放進 lines。日期進 workDate 或 notes。

例子（風格參考）：
- 「1. Band raiser x 2 pcs, 紅色地毯 + 黑圍邊 size 12'x8'x8\\"H」→ 一行，qty=2，unitPrice=0
- 「7/11 後加 pipe drape x10 ($3600)」→ description 含日期與後加，qty=10，unitPrice=360（或 qty=1 unitPrice=3600；擇一並在 description 寫清）
- 「20/11 返 set panel 台 + 後加圓台 +marquee (25000+21000)」→ 可兩行或一行+warning
- 場地 AWE Hall、聯絡 AT-威哥、Set up 16/12、工程 pipe & drape → projectBrief「Pipe & Darpe 工程」，title「16/12 / AWE Hall / AT-威哥 / Pipe & Darpe 工程」
- 表格列「1 主舞台+layher臺腳 主舞臺範圍 約470 平方 HKD:80.00 HKD:37,600.00 租賃」→ description「主舞台+layher臺腳；主舞臺範圍；租賃」，qty=470，unitPrice=80，priceExplicit=true
- 表頭「制作日期:2027/01/05 出貨日期:2027/01/18 演出日期:2027/01/21-22」→ 不進 lines；workDate=2027-01-21；其餘日期寫 notes`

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

export function normalizeWorkDate(raw: unknown): string | null {
  const s = String(raw || '').trim()
  if (!s) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s

  // YYYY/MM/DD or YYYY-MM-DD, optionally a range like 2027/01/21-22
  const ymd = s.match(
    /(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})(?:\s*[-–~至到]\s*\d{1,2})?/
  )
  if (ymd) {
    const year = Number(ymd[1])
    const month = Number(ymd[2])
    const day = Number(ymd[3])
    if (year >= 2000 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }

  const m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?/)
  if (!m) return null
  const day = Number(m[1])
  const month = Number(m[2])
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return null
  let year = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : new Date().getFullYear()
  if (!m[3]) {
    // D/M without year: if >60 days in the past (HK), roll to next year.
    const candidate = new Date(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T00:00:00+08:00`)
    const now = Date.now()
    if (candidate.getTime() < now - 60 * 24 * 60 * 60 * 1000) year += 1
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Header / total rows that must not become quote line items. */
export function isNonLineQuoteMeta(description: string): boolean {
  const s = String(description || '').trim()
  if (!s) return true
  if (
    /^(制作日期|製作日期|出貨日期|出货日期|演出日期|報價日期|报价日期|施工日期|交貨日期|項目編號|項目名称|項目名稱)\s*[:：]?/.test(
      s
    )
  ) {
    return true
  }
  if (/^(小寫|小写|合計|合计|總計|总计|大寫|大写)\b/.test(s)) return true
  if (/^HKD\s*[:：]?\s*[\d,]+(?:\.\d+)?$/.test(s)) return true
  // Date-only lines: 2027/01/05 or 21/01/2027
  if (/^\d{4}[\/.\-]\d{1,2}[\/.\-]\d{1,2}(?:\s*[-–~]\s*\d{1,2})?$/.test(s)) return true
  if (/^\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?$/.test(s)) return true
  return false
}

function parseMoneyToken(raw: string): number | null {
  const n = Number(String(raw || '').replace(/,/g, '').replace(/[^\d.]/g, ''))
  if (!Number.isFinite(n) || n < 0) return null
  return Math.round(n * 100) / 100
}

/**
 * Parse formal quotation table rows such as:
 * 「1 主舞台+layher臺腳 … 約470 平方 HKD:80.00 HKD:37,600.00 租賃」
 */
export function parseFormalQuoteTableLines(text: string): QuoteScopeLineDraft[] {
  const lines: QuoteScopeLineDraft[] = []
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const m = line.match(/^\s*(\d{1,2})\s+(.+)$/)
    if (!m) continue
    const body = m[2].trim()
    if (isNonLineQuoteMeta(body)) continue
    if (/^(項次|制作摘要|製作摘要|用料|規格)/.test(body)) continue

    const qtyMatch =
      body.match(/約?\s*(\d+(?:\.\d+)?)\s*(?:平方|件|組|组|人|車|车|套|張|张|個|个)/) ||
      body.match(/\s(\d+(?:\.\d+)?)\s+(?:平方|件|組|组|人|車|车)/)
    const quantity = qtyMatch ? normalizeQty(qtyMatch[1]) : 1

    const money = [...body.matchAll(/HKD\s*[:：]?\s*([\d,]+(?:\.\d+)?)/gi)].map((x) =>
      parseMoneyToken(x[1])
    )
    const amounts = money.filter((n): n is number => n != null)
    let unitPrice = 0
    if (amounts.length >= 2) unitPrice = amounts[0]
    else if (amounts.length === 1) {
      unitPrice =
        quantity > 1 ? Math.round((amounts[0] / quantity) * 100) / 100 : amounts[0]
    }

    let description = body
      .replace(/HKD\s*[:：]?\s*[\d,]+(?:\.\d+)?/gi, ' ')
      .replace(/約?\s*\d+(?:\.\d+)?\s*(?:平方|件|組|组|人|車|车|套|張|张|個|个)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (description.length < 2) description = body.slice(0, 500)

    lines.push({
      description: description.slice(0, 500),
      quantity,
      unitPrice,
    })
    if (lines.length >= MAX_LINES) break
  }
  return lines
}

function normalizeLocation(raw: unknown): string | null {
  const s = String(raw || '').trim()
  if (!s) return null
  return s.slice(0, 200)
}

async function toDataUrl(buffer: Buffer) {
  // Slightly higher quality / edge for WhatsApp screenshot text.
  const converted = await bufferToWebp(buffer, { maxEdge: 2000, quality: 85 })
  return imageDataUrl(converted.buffer, converted.mimeType)
}

function parseLinesPayload(parsed: Record<string, unknown>): {
  lines: QuoteScopeLineDraft[]
  warnings: string[]
  title: string | null
  notes: string | null
  workDate: string | null
  location: string | null
  projectBrief: string | null
  contactName: string | null
} {
  const linesRaw = Array.isArray(parsed.lines) ? parsed.lines : []
  const lines: QuoteScopeLineDraft[] = []
  let firstLineDate: string | null = null
  for (const row of linesRaw.slice(0, MAX_LINES)) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const description = String(r.description || '').trim()
    if (!description) continue
    if (isNonLineQuoteMeta(description)) continue
    if (!firstLineDate) {
      firstLineDate =
        normalizeWorkDate(r.workDate) ||
        normalizeWorkDate(
          description.match(/(\d{4}[\/.\-]\d{1,2}[\/.\-]\d{1,2})/)?.[1]
        ) ||
        normalizeWorkDate(description.match(/^(\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?)/)?.[1])
    }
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
    warnings.push('未能拆出工程明細，請補文字或換更清晰截圖，亦可人手輸入')
  }

  const noteText = parsed.notes ? String(parsed.notes) : ''
  const location =
    normalizeLocation(parsed.location) ||
    normalizeLocation(noteText.match(/場地\s*[:：]\s*([^\n]+)/)?.[1]) ||
    null
  const workDate =
    normalizeWorkDate(parsed.workDate) ||
    normalizeWorkDate(noteText.match(/Set\s*up[^:：\n]*[:：]?\s*([^\n]+)/i)?.[1]) ||
    normalizeWorkDate(noteText.match(/演出日期\s*[:：]?\s*([^\n]+)/)?.[1]) ||
    normalizeWorkDate(noteText.match(/日期\s*[:：]\s*([^\n]+)/i)?.[1]) ||
    firstLineDate
  const contactName = String(parsed.contactName || '').trim().slice(0, 80) || null
  const rawTitle = parsed.title ? String(parsed.title).trim().slice(0, 120) || null : null
  const projectBrief =
    inferProjectBrief({
      projectBrief: String(parsed.projectBrief || '').trim() || null,
      title: rawTitle,
      location,
      contactName,
    }) || null
  const composed = buildQuoteTitle({
    workDate,
    location,
    contactName,
    projectBrief,
  })

  return {
    title: composed || rawTitle,
    notes: parsed.notes ? String(parsed.notes).trim().slice(0, 800) || null : null,
    workDate,
    location,
    projectBrief,
    contactName,
    lines,
    warnings,
  }
}

async function chatJson(input: {
  model: string
  system: string
  userContent:
    | string
    | Array<
        | { type: 'text'; text: string }
        | { type: 'image_url'; image_url: { url: string } }
      >
  timeoutMs: number
  attempt?: number
  /** Extra models to try on 403 / provider policy (Vision). */
  fallbackModels?: string[]
}): Promise<{ ok: true; parsed: Record<string, unknown> } | QuoteScopeOcrFailure> {
  const apiKey = aiApiKey()
  if (!apiKey) {
    return { ok: false, error: '未設定 OPENAI_API_KEY', detail: 'missing_api_key' }
  }

  const attempt = input.attempt ?? 1
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), input.timeoutMs)
  try {
    const res = await fetch(`${aiBaseUrl()}/chat/completions`, {
      method: 'POST',
      headers: aiRequestHeaders(),
      body: JSON.stringify({
        model: input.model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: input.system },
          { role: 'user', content: input.userContent },
        ],
      }),
      signal: controller.signal,
    })

    const rawBody = await res.text()
    if (!res.ok) {
      let detail = rawBody.slice(0, 500)
      let providerName: string | null = null
      try {
        const j = JSON.parse(rawBody) as {
          error?: {
            message?: string
            code?: string | number
            metadata?: { provider_name?: string | null; reasons?: unknown }
          }
        }
        detail = j.error?.message || String(j.error?.code || detail)
        providerName =
          j.error?.metadata?.provider_name != null
            ? String(j.error.metadata.provider_name)
            : null
        if (providerName) detail = `${detail} [provider=${providerName}]`
      } catch {
        /* keep text */
      }
      const fail: QuoteScopeOcrFailure = {
        ok: false,
        error: `模型回應失敗（HTTP ${res.status}）`,
        detail,
        httpStatus: res.status,
      }
      if (attempt < 2 && (res.status >= 500 || res.status === 429)) {
        await new Promise((r) => setTimeout(r, 800))
        return chatJson({ ...input, attempt: attempt + 1 })
      }
      const nextModels = (input.fallbackModels || []).filter((m) => m && m !== input.model)
      if (
        nextModels.length &&
        (isProviderPolicyError(res.status, detail) || res.status >= 500 || res.status === 429)
      ) {
        const [next, ...rest] = nextModels
        await new Promise((r) => setTimeout(r, 400))
        return chatJson({
          ...input,
          model: next,
          fallbackModels: rest,
          attempt: 1,
        })
      }
      if (isProviderPolicyError(res.status, detail)) {
        return {
          ok: false,
          error: explainProviderPolicyError(detail),
          detail: [detail, TOS_PASTE_HINT].filter(Boolean).join(' — '),
          httpStatus: res.status,
        }
      }
      return fail
    }

    let json: { choices?: Array<{ message?: { content?: string } }> }
    try {
      json = JSON.parse(rawBody) as typeof json
    } catch {
      return {
        ok: false,
        error: '模型回傳非 JSON',
        detail: rawBody.slice(0, 300),
      }
    }
    const content = json.choices?.[0]?.message?.content
    if (!content) {
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 600))
        return chatJson({ ...input, attempt: attempt + 1 })
      }
      return { ok: false, error: '模型無內容回應', detail: 'empty_choices' }
    }
    try {
      const parsed = JSON.parse(content) as Record<string, unknown>
      return { ok: true, parsed }
    } catch {
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 600))
        return chatJson({ ...input, attempt: attempt + 1 })
      }
      return {
        ok: false,
        error: '模型 JSON 解析失敗',
        detail: content.slice(0, 300),
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const aborted = /abort/i.test(msg)
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 700))
      return chatJson({ ...input, attempt: attempt + 1 })
    }
    return {
      ok: false,
      error: aborted ? `模型逾時（${Math.round(input.timeoutMs / 1000)}s）` : `模型呼叫失敗：${msg}`,
      detail: msg,
    }
  } finally {
    clearTimeout(timer)
  }
}

/** Step 1: Vision → plain transcript of WhatsApp / scope screenshots. */
async function transcribeImages(dataUrls: string[]): Promise<
  { ok: true; text: string; warnings: string[] } | QuoteScopeOcrFailure
> {
  const visionModel = await resolveAiVisionModel()
  const [primary, ...fallbacks] = quoteOcrVisionChain(visionModel, aiBaseUrl())
  const system = `你是香港活動製作／舞台／展覽工程公司的「商業報價草稿」抄錄器。輸入是正式報價單、工程範圍清單或通訊截圖，用途僅限內部報價單起草。只輸出 JSON：
{"text":"完整抄錄的繁中／英文原文（保留日期、尺寸、括號價錢、粵語口語、表格欄位）","warnings":["看不清之處"]}
規則：
- 若是正式報價單表格：逐列抄錄每一項（項次、制作摘要、用料／規格、數量、單位、單價、金額、備註），不要只抄表頭。
- 表頭日期（制作日期／出貨日期／演出日期）也要抄，但它們不是明細列。
- 多圖按順序合併，用空行分隔；不要改寫成另一份報價；不要虛構看不清的字；不要輸出與工程無關的閒聊。`

  const userContent: Array<
    | { type: 'text'; text: string }
    | { type: 'image_url'; image_url: { url: string } }
  > = [
    {
      type: 'text',
      text: `以下是 ${dataUrls.length} 張商業報價單／工程範圍文件／通訊截圖。請完整抄錄表格每一列明細（項目、數量、單價、金額）以及表頭日期／場地。`,
    },
    ...dataUrls.map((url) => ({
      type: 'image_url' as const,
      image_url: { url },
    })),
  ]

  const result = await chatJson({
    model: primary,
    system,
    userContent,
    timeoutMs: VISION_TIMEOUT_MS,
    fallbackModels: fallbacks,
  })
  if (!result.ok) return result

  const text = String(result.parsed.text || '').trim()
  const warnings = Array.isArray(result.parsed.warnings)
    ? result.parsed.warnings.map((w) => String(w).trim()).filter(Boolean)
    : []
  if (!text) {
    return {
      ok: false,
      error: '圖像未能抄出文字',
      detail: 'empty_transcript',
    }
  }
  return { ok: true, text: text.slice(0, 12000), warnings }
}

/**
 * No-LLM fallback：場地／時間入 title／notes；有分項就拆行；否則留一條草稿摘要。
 */
function heuristicStructureFromText(text: string): Record<string, unknown> {
  const raw = String(text || '').trim()
  const warnings: string[] = []
  const noteParts: string[] = []
  let title: string | null = null

  const venue = raw.match(/場地\s*[:：]\s*([^\n]+)/)?.[1]?.trim()
  if (venue) {
    title = venue.replace(/\s*[（(].*$/, '').trim().slice(0, 120) || venue.slice(0, 120)
    noteParts.push(`場地：${venue}`)
  }
  const team = raw.match(/A\s*Team[^\n]*/i)?.[0]?.trim()
  if (team) noteParts.push(team)

  for (const [re, label] of [
    [/Set\s*up\s*時間\s*[:：]?\s*([^\n]+)/i, 'Set up'],
    [/Move\s*out\s*時間\s*[:：]?\s*([^\n]+)/i, 'Move out'],
    [/演出日期\s*[:：]?\s*([^\n]+)/, '演出日期'],
    [/制作日期\s*[:：]?\s*([^\n]+)/, '制作日期'],
    [/出貨日期\s*[:：]?\s*([^\n]+)/, '出貨日期'],
    [/日期\s*[:：]\s*([^\n]+)/i, '日期'],
  ] as Array<[RegExp, string]>) {
    const m = raw.match(re)
    if (m?.[1]) noteParts.push(`${label}：${m[1].trim()}`)
  }

  const setupRaw =
    raw.match(/演出日期\s*[:：]?\s*([^\n]+)/)?.[1]?.trim() ||
    raw.match(/Set\s*up\s*時間\s*[:：]?\s*([^\n]+)/i)?.[1]?.trim() ||
    raw.match(/制作日期\s*[:：]?\s*([^\n]+)/)?.[1]?.trim() ||
    raw.match(/日期\s*[:：]\s*([^\n]+)/i)?.[1]?.trim() ||
    ''
  const workDate = normalizeWorkDate(setupRaw)
  const location = venue
    ? venue.replace(/\s*[（(].*$/, '').trim().slice(0, 200) || venue.slice(0, 200)
    : null

  const lines: Array<{
    description: string
    quantity: number
    unitPrice: number
    priceExplicit: boolean
  }> = []
  const tableLines = parseFormalQuoteTableLines(raw)
  if (tableLines.length) {
    for (const row of tableLines) {
      lines.push({
        description: row.description,
        quantity: row.quantity,
        unitPrice: row.unitPrice,
        priceExplicit: row.unitPrice > 0,
      })
    }
  } else {
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*(?:\d+[\.、)]\s*|[-*•]\s+)(.+)/)
      if (!m?.[1]) continue
      const desc = m[1].trim()
      if (desc.length < 2) continue
      if (/^(場地|時間|Set\s*up|Move\s*out|負責)/i.test(desc)) continue
      if (isNonLineQuoteMeta(desc)) continue
      lines.push({
        description: desc.slice(0, 500),
        quantity: 1,
        unitPrice: 0,
        priceExplicit: false,
      })
    }
  }

  if (!lines.length) {
    warnings.push(
      '文字主要是場地／時間，未見分項工程；已填標題／備註與一條摘要草稿，請人手改明細或補貼項目清單'
    )
    const summary = [title || venue, noteParts.filter((p) => /Set up|Move out|日期/.test(p)).join('；')]
      .filter(Boolean)
      .join(' — ')
    if (summary) {
      lines.push({
        description: summary.slice(0, 500),
        quantity: 1,
        unitPrice: 0,
        priceExplicit: false,
      })
    } else if (raw) {
      lines.push({
        description: raw.replace(/\s+/g, ' ').trim().slice(0, 500),
        quantity: 1,
        unitPrice: 0,
        priceExplicit: false,
      })
    }
  }

  if (!title && raw) {
    const first = raw.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 2)
    if (first) title = first.slice(0, 120)
  }

  const contactName =
    raw.match(/(?:聯絡|負責|Contact)\s*[:：]?\s*([^\n]{2,40})/i)?.[1]?.trim()?.slice(0, 80) ||
    null
  const projectBrief = title
  const composed = buildQuoteTitle({
    workDate,
    location,
    contactName,
    projectBrief,
  })

  return {
    title: composed || title,
    notes: noteParts.join('\n').slice(0, 800) || null,
    workDate,
    location,
    projectBrief,
    contactName,
    lines,
    warnings,
  }
}

/** Step 2: Text → structured quote lines（多模型 fallback；全敗則啟發式）. */
async function structureFromText(text: string): Promise<
  { ok: true; parsed: Record<string, unknown>; via?: string } | QuoteScopeOcrFailure
> {
  const textModel = await resolveAiTextModel()
  const [primary, ...fallbacks] = textModelFallbackChain(textModel, aiBaseUrl())
  const result = await chatJson({
    model: primary,
    system: DOMAIN_SYSTEM,
    userContent: `請將以下客戶工程／活動範圍文字拆成報價明細草稿。若只有場地／時間而無分項，title／notes 仍要填，lines 可空並在 warnings 說明：\n\n${text.slice(0, 12000)}`,
    timeoutMs: TEXT_TIMEOUT_MS,
    fallbackModels: fallbacks,
  })
  if (result.ok) return { ...result, via: 'llm' }

  // All text models failed (often OpenRouter account ToS on OpenAI) → local heuristic.
  return {
    ok: true,
    parsed: heuristicStructureFromText(text),
    via: 'heuristic',
  }
}

/**
 * Vision / text: client work-scope → quote line drafts (no invented prices).
 * Images use two-step (transcribe → structure) for WhatsApp reliability.
 */
export async function extractQuoteScope(input: {
  buffers?: Buffer[]
  text?: string
}): Promise<QuoteScopeOcrSuccess | QuoteScopeOcrFailure> {
  const pasted = String(input.text || '').trim()
  const pages = (input.buffers || []).slice(0, MAX_PAGES)
  if (!pasted && !pages.length) {
    return { ok: false, error: '請貼上文字或上載圖像／PDF' }
  }

  // No API key / AI disabled: still parse pasted text locally.
  if (!aiApiKey()) {
    if (pasted && !pages.length) {
      const built = parseLinesPayload(heuristicStructureFromText(pasted))
      return {
        ok: true,
        ...built,
        warnings: ['未設定 API key，已用本地規則拆解', ...built.warnings].slice(0, 12),
        transcribedText: null,
      }
    }
    return { ok: false, error: '未設定 OPENAI_API_KEY', detail: 'missing_api_key' }
  }

  const warnings: string[] = []
  let transcribed: string | null = null

  if (pages.length) {
    const dataUrls: string[] = []
    for (const buf of pages) {
      dataUrls.push(await toDataUrl(buf))
    }
    const ocr = await transcribeImages(dataUrls)
    if (!ocr.ok) {
      // Fallback: single-shot vision structure (older path) before giving up.
      const visionModel = await resolveAiVisionModel()
      const [primary, ...fallbacks] = quoteOcrVisionChain(visionModel, aiBaseUrl())
      const fallback = await chatJson({
        model: primary,
        system: DOMAIN_SYSTEM,
        userContent: [
          {
            type: 'text',
            text: pasted
              ? `用戶另貼文字（商業報價草稿）：\n${pasted.slice(0, 4000)}\n\n請拆解以下 ${dataUrls.length} 頁工程範圍為報價明細草稿。`
              : `請拆解以下 ${dataUrls.length} 頁商業工程範圍文件／通訊截圖為報價明細草稿。`,
          },
          ...dataUrls.map((url) => ({
            type: 'image_url' as const,
            image_url: { url },
          })),
        ],
        timeoutMs: VISION_TIMEOUT_MS,
        fallbackModels: fallbacks,
      })
      if (!fallback.ok) {
        return {
          ok: false,
          error: ocr.error,
          detail: [ocr.detail, fallback.error, fallback.detail].filter(Boolean).join(' | '),
          httpStatus: ocr.httpStatus ?? fallback.httpStatus,
        }
      }
      const built = parseLinesPayload(fallback.parsed)
      return {
        ok: true,
        ...built,
        warnings: [
          ...built.warnings,
          '抄錄步驟失敗，已用單次圖像拆解後備',
          ...(ocr.detail ? [`抄錄錯誤：${ocr.detail}`] : []),
        ].slice(0, 12),
        transcribedText: null,
      }
    }
    transcribed = ocr.text
    warnings.push(...ocr.warnings)
  }

  const combined = [pasted, transcribed].filter(Boolean).join('\n\n').trim()
  const structured = await structureFromText(combined)
  if (!structured.ok) return structured

  let built = parseLinesPayload(structured.parsed)
  if (!built.lines.length && combined) {
    const tableLines = parseFormalQuoteTableLines(combined)
    if (tableLines.length) {
      built = {
        ...built,
        lines: tableLines,
        warnings: [
          ...built.warnings.filter((w) => !/未能拆出工程明細/.test(w)),
          '已用報價表列規則補拆明細（請核對）',
        ],
      }
    }
  }
  if (combined) {
    if (!built.workDate) {
      built.workDate =
        normalizeWorkDate(combined.match(/演出日期\s*[:：]?\s*([^\n]+)/)?.[1]) ||
        normalizeWorkDate(combined.match(/制作日期\s*[:：]?\s*([^\n]+)/)?.[1]) ||
        built.workDate
    }
    if (!built.location) {
      const venue =
        combined.match(/演出地點\s*[:：]?\s*([^\n]+)/)?.[1] ||
        combined.match(/場地\s*[:：]\s*([^\n]+)/)?.[1]
      if (venue) built.location = venue.replace(/\s+/g, ' ').trim().slice(0, 200)
    }
  }
  const viaWarn =
    structured.via === 'heuristic'
      ? ['AI 文字模型不可用，已用本地規則拆解（請核對）']
      : []
  // Partial success is OK — return lines even if some warnings.
  return {
    ok: true,
    ...built,
    warnings: [...warnings, ...viaWarn, ...built.warnings].slice(0, 12),
    transcribedText: transcribed,
  }
}

export const __quoteScopeOcrLimits = { MAX_LINES, MAX_PAGES }
