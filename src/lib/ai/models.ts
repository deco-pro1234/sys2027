/** Curated OpenRouter (and OpenAI) model presets for settings UI. */

export type AiModelOption = {
  id: string
  label: string
  note: string
}

/**
 * OpenRouter retires model ids; map legacy company/env picks to a live substitute.
 * Keep keys exact (no trailing tags).
 */
export const AI_MODEL_ALIASES: Record<string, string> = {
  'google/gemini-2.5-flash': 'google/gemini-2.5-flash-lite',
  'google/gemini-2.0-flash': 'google/gemini-2.5-flash-lite',
  'google/gemini-2.5-pro': 'google/gemini-2.5-pro-preview',
}

export function resolveAiModelId(raw: string): string {
  const id = String(raw || '').trim()
  if (!id) return id
  return AI_MODEL_ALIASES[id] || id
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
    note: 'OCR 首選（OpenRouter 較少 ToS 擋商業截圖）',
  },
  {
    id: 'openai/gpt-4o',
    label: 'OpenAI GPT-4o',
    note: '手寫／複雜圖升級',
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
    id: 'google/gemini-2.5-pro-preview',
    label: 'Google Gemini 2.5 Pro Preview',
    note: '難單升級',
  },
  {
    id: 'gpt-4o-mini',
    label: 'gpt-4o-mini（官方 OpenAI 名）',
    note: 'BASE_URL 指 api.openai.com 時用',
  },
]

/**
 * Default Vision when env／公司未覆寫。
 * Prefer OpenAI via OpenRouter — Google Flash 常對 WhatsApp 截圖回 ToS 403。
 */
export const DEFAULT_AI_VISION_MODEL = 'openai/gpt-4o-mini'

/** Used when primary Vision hits 403 / provider policy. */
export const AI_VISION_FALLBACK_MODEL = 'openai/gpt-4o-mini'

export function visionModelFallbackChain(primary: string): string[] {
  const p = resolveAiModelId(primary)
  const chain = [p, AI_VISION_FALLBACK_MODEL, 'openai/gpt-4o']
  return [...new Set(chain.filter(Boolean))]
}

export function isProviderPolicyError(status?: number, detail?: string) {
  if (status === 403) return true
  const d = String(detail || '').toLowerCase()
  return /terms of service|prohibited|moderation|content.?policy|violat/i.test(d)
}
