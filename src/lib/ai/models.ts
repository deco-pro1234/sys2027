/** Curated OpenRouter (and OpenAI) model presets for settings UI. */

export type AiModelOption = {
  id: string
  label: string
  note: string
}

/** Fast text: WA intent, polish, early weekly review. */
export const AI_TEXT_MODEL_OPTIONS: AiModelOption[] = [
  {
    id: 'openai/gpt-4o-mini',
    label: 'OpenAI GPT-4o mini',
    note: '穩、JSON 好；WhatsApp 首選',
  },
  {
    id: 'google/gemini-2.5-flash',
    label: 'Google Gemini 2.5 Flash',
    note: '平快；可兼文字',
  },
  {
    id: 'google/gemini-2.0-flash',
    label: 'Google Gemini 2.0 Flash',
    note: '平價後備',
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
    id: 'google/gemini-2.5-flash',
    label: 'Google Gemini 2.5 Flash',
    note: 'OCR 性價比首選',
  },
  {
    id: 'google/gemini-2.0-flash',
    label: 'Google Gemini 2.0 Flash',
    note: '平價 Vision',
  },
  {
    id: 'openai/gpt-4o-mini',
    label: 'OpenAI GPT-4o mini',
    note: '收據結構化穩',
  },
  {
    id: 'openai/gpt-4o',
    label: 'OpenAI GPT-4o',
    note: '手寫／複雜圖升級',
  },
  {
    id: 'google/gemini-2.5-pro',
    label: 'Google Gemini 2.5 Pro',
    note: '難單升級',
  },
  {
    id: 'gpt-4o-mini',
    label: 'gpt-4o-mini（官方 OpenAI 名）',
    note: 'BASE_URL 指 api.openai.com 時用',
  },
]
