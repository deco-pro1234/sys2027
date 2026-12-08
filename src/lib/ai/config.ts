/** Shared OpenAI-compatible settings (ledger OCR + WhatsApp). */

export function aiApiKey() {
  return (process.env.OPENAI_API_KEY || process.env.WA_AI_API_KEY || '').trim()
}

export function aiBaseUrl() {
  return (
    process.env.OPENAI_BASE_URL ||
    process.env.WA_AI_BASE_URL ||
    'https://api.openai.com/v1'
  ).replace(/\/$/, '')
}

export function aiTextModel() {
  return process.env.OPENAI_MODEL || process.env.WA_AI_MODEL || 'gpt-4o-mini'
}

/** Vision-capable model for receipt OCR (falls back to text model). */
export function aiVisionModel() {
  return (
    process.env.OPENAI_VISION_MODEL ||
    process.env.WA_AI_VISION_MODEL ||
    process.env.OPENAI_MODEL ||
    process.env.WA_AI_MODEL ||
    'gpt-4o-mini'
  )
}

export function aiEnabled() {
  return Boolean(aiApiKey())
}
