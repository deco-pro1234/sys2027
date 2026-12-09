/** WhatsApp text → intent orchestration (short-code → follow-up → heuristic → LLM). */
import { matchShortCodeIntent } from '@/lib/whatsapp/short-codes'
import { extractMonthFields } from '@/lib/whatsapp/period-fields'
import type { AnalyzeResult } from '../skills/types'
import { coerceIntentFields } from '../skills/intent-fields'
import { extractProjectKey } from './analyze-shared'
import { heuristicAnalyze } from './analyze-heuristics'
import { llmAnalyze } from './analyze-llm'
import { helpFromShortCode, heuristicFollowUp } from './analyze-followup'

export type AnalyzeWhatsAppOptions = {
  /** Formatted recent user/assistant turns for LLM disambiguation. */
  recentContext?: string
}

export async function analyzeWhatsAppText(
  text: string,
  opts?: AnalyzeWhatsAppOptions
): Promise<AnalyzeResult> {
  const coded = matchShortCodeIntent(text) || helpFromShortCode(text)
  if (coded) return coded

  const followUp = heuristicFollowUp(text, opts?.recentContext)
  if (followUp) return followUp

  const heuristic = heuristicAnalyze(text)
  if (heuristic.intent !== 'unknown' && heuristic.confidence >= 0.85) {
    return heuristic
  }

  const { isModuleActive } = await import('@/lib/modules')
  const llm = (await isModuleActive('ai'))
    ? await llmAnalyze(text, opts?.recentContext)
    : null
  if (llm) {
    if (llm.intent !== 'unknown') {
      // Same intent: merge heuristic fields (e.g. extracted projectCode) when useful.
      if (heuristic.intent === llm.intent && Object.keys(heuristic.fields || {}).length) {
        return {
          ...llm,
          fields: coerceIntentFields(llm.intent, {
            ...heuristic.fields,
            ...llm.fields,
          }),
          missing:
            Array.isArray(llm.missing) && llm.missing.length
              ? llm.missing
              : heuristic.missing,
          notes: `${llm.notes}|merge_heuristic`,
        }
      }
      return llm
    }
    // LLM unknown → keep medium-confidence heuristic (e.g. 項目財報欠編號).
    if (heuristic.intent !== 'unknown' && heuristic.confidence >= 0.55) {
      return { ...heuristic, notes: `${heuristic.notes}|llm_unknown` }
    }
    return llm
  }

  return heuristic
}

/** Exported for unit tests without LLM. */
export const __test = {
  heuristicAnalyze,
  heuristicFollowUp,
  extractMonthFields,
  extractProjectKey,
  matchShortCodeIntent,
  helpFromShortCode,
}
