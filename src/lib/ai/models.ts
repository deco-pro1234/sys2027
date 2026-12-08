/** Curated OpenAI-compatible model presets (OpenRouter / other gateways). */

export type AiModelOption = {
  id: string
  label: string
  note: string
}

/** Always-safe renames (retired ids). */
export const AI_MODEL_ALIASES: Record<string, string> = {
  'google/gemini-2.5-flash': 'google/gemini-2.5-flash-lite',
  'google/gemini-2.0-flash': 'google/gemini-2.5-flash-lite',
  'google/gemini-2.5-pro': 'google/gemini-2.5-pro-preview',
}

/**
 * Only when BASE_URL is OpenRouter: their catalog has no qwen3-vl-32b.
 * Other gateways (用戶實際在用嘅服務) 可原樣傳 `qwen/qwen3-vl-32b-instruct`.
 */
export const OPENROUTER_ONLY_ALIASES: Record<string, string> = {
  'qwen/qwen3-vl-32b-instruct': 'qwen/qwen3-vl-30b-a3b-instruct',
  'qwen/qwen3-vl-32b': 'qwen/qwen3-vl-30b-a3b-instruct',
}

export function isOpenRouterBase(baseUrl?: string) {
  const b = String(baseUrl || '').toLowerCase()
  return b.includes('openrouter.ai')
}

export function resolveAiModelId(raw: string, baseUrl?: string): string {
  const id = String(raw || '').trim()
  if (!id) return id
  const always = AI_MODEL_ALIASES[id]
  if (always) return always
  if (isOpenRouterBase(baseUrl) && OPENROUTER_ONLY_ALIASES[id]) {
    return OPENROUTER_ONLY_ALIASES[id]
  }
  return id
}

/** Fast text: WA intent, polish, early weekly review. */
export const AI_TEXT_MODEL_OPTIONS: AiModelOption[] = [
  {
    id: 'openai/gpt-4o-mini',
    label: 'OpenAI GPT-4o mini',
    note: '穩、JSON 好；WhatsApp 首選',
  },
  {
    id: 'google/gemini-2.5-flash-lite',
    label: 'Google Gemini 2.5 Flash Lite',
    note: '平快；OpenRouter 現用 Flash',
  },
  {
    id: 'google/gemini-3.5-flash',
    label: 'Google Gemini 3.5 Flash',
    note: '較新 Flash',
  },
  {
    id: 'anthropic/claude-sonnet-4',
    label: 'Claude Sonnet 4',
    note: '檢討／分析升級用（較貴）',
  },
  {
    id: 'openai/gpt-4o',
    label: 'OpenAI GPT-4o',
    note: '較強文字；低頻分析',
  },
  {
    id: 'gpt-4o-mini',
    label: 'gpt-4o-mini（官方 OpenAI 名）',
    note: 'BASE_URL 指 api.openai.com 時用',
  },
]

/** Vision: ledger OCR + quote scope OCR. */
export const AI_VISION_MODEL_OPTIONS: AiModelOption[] = [
  {
    id: 'openai/gpt-4o-mini',
    label: 'OpenAI GPT-4o mini',
    note: '報價／WhatsApp 截圖首選（較少 ToS 403）',
  },
  {
    id: 'openai/gpt-4o',
    label: 'OpenAI GPT-4o',
    note: '手寫／複雜圖升級',
  },
  {
    id: 'qwen/qwen3-vl-30b-a3b-instruct',
    label: 'Qwen3 VL 30B-A3B',
    note: '圖像強；截圖若 ToS 403 會改試 GPT',
  },
  {
    id: 'qwen/qwen3-vl-32b-instruct',
    label: 'Qwen3 VL 32B Instruct',
    note: '其他閘道用；OpenRouter 會自動對應 30B-A3B',
  },
  {
    id: 'qwen/qwen3-vl-8b-instruct',
    label: 'Qwen3 VL 8B',
    note: '較平快的 Qwen Vision',
  },
  {
    id: 'qwen/qwen2.5-vl-72b-instruct',
    label: 'Qwen2.5 VL 72B',
    note: '大圖／複雜截圖升級',
  },
  {
    id: 'google/gemini-2.5-flash-lite',
    label: 'Google Gemini 2.5 Flash Lite',
    note: '平價；若 ToS 403 會自動改用 GPT',
  },
  {
    id: 'google/gemini-3.5-flash',
    label: 'Google Gemini 3.5 Flash',
    note: '較新 Vision Flash',
  },
  {
    id: 'gpt-4o-mini',
    label: 'gpt-4o-mini（官方 OpenAI 名）',
    note: 'BASE_URL 指 api.openai.com 時用',
  },
]

/**
 * Default Vision when env／公司未覆寫。
 * WhatsApp／通訊截圖經 OpenRouter 時，Qwen／Gemini 常回 ToS 403 → 預設用 GPT-4o-mini。
 */
export const DEFAULT_AI_VISION_MODEL = 'openai/gpt-4o-mini'

/** Used when primary Vision hits 403 / provider policy. */
export const AI_VISION_FALLBACK_MODEL = 'openai/gpt-4o-mini'

export function visionModelFallbackChain(primary: string, baseUrl?: string): string[] {
  const p = resolveAiModelId(primary, baseUrl)
  const chain = [p, AI_VISION_FALLBACK_MODEL, 'openai/gpt-4o']
  return [...new Set(chain.filter(Boolean))]
}

/**
 * Quote scope OCR（WhatsApp 截圖）：優先 GPT，再試用戶設定嘅 Vision。
 * 避免 Qwen／Gemini 先被 ToS 擋死再失敗。
 */
export function quoteOcrVisionChain(primary: string, baseUrl?: string): string[] {
  const p = resolveAiModelId(primary, baseUrl)
  return [...new Set(['openai/gpt-4o-mini', 'openai/gpt-4o', p].filter(Boolean))]
}

export function isProviderPolicyError(status?: number, detail?: string) {
  if (status === 403 || status === 404) return true
  const d = String(detail || '').toLowerCase()
  return (
    /terms of service|prohibited|moderation|content.?policy|violat|no longer available|no provider serves/i.test(
      d
    )
  )
}
