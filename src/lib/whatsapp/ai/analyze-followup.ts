/** Short-code help + dialog follow-up heuristics. */
import { extractEntityQuery } from '@/lib/whatsapp/resolve-entity'
import type { AnalyzeResult } from '../skills/types'
import { extractGlobalSearchQuery, extractProjectKey } from './analyze-shared'

export function helpFromShortCode(text: string): AnalyzeResult | null {
  const t = text.trim()
  if (/^(H|幫助|\?)\s*$/i.test(t)) {
    return {
      intent: 'help',
      confidence: 0.98,
      fields: {},
      missing: [],
      notes: 'short_code:H',
    }
  }
  return null
}

/** After need_info「請回覆項目編號／實體名稱」, user often sends bare key — use dialog intent. */
export function heuristicFollowUp(text: string, recentContext?: string): AnalyzeResult | null {
  if (!recentContext) return null
  const t = text.trim()
  if (!t || t.length > 48) return null

  if (
    /intent=global_search/.test(recentContext) ||
    /【全局搜尋】|請回關鍵字|P11 \+/.test(recentContext)
  ) {
    if (!/財報|財務報表|付款通知|通訊錄|新建聯絡|重設密碼/.test(t)) {
      const query = extractGlobalSearchQuery(t) || t
      if (query && query.length <= 40) {
        return {
          intent: 'global_search',
          confidence: 0.9,
          fields: { query },
          missing: [],
          notes: 'heuristic_followup_global_search',
        }
      }
    }
  }

  if (
    /intent=list_entity_contacts/.test(recentContext) ||
    /【實體通訊錄】|P10 \+ 名稱|實體通訊錄查詢/.test(recentContext)
  ) {
    if (!/財報|財務報表|財務報告/.test(t) || t.length <= 24) {
      const entityQuery =
        extractEntityQuery(t) || t.replace(/^P10\s+/i, '').trim()
      if (entityQuery && entityQuery.length <= 40) {
        return {
          intent: 'list_entity_contacts',
          confidence: 0.9,
          fields: { entityQuery },
          missing: [],
          notes: 'heuristic_followup_list_entity_contacts',
        }
      }
    }
  }

  if (
    /intent=entity_finance_report/.test(recentContext) ||
    /實體財務報表|請回覆實體名稱|實體財報/.test(recentContext)
  ) {
    // Bare name／code reply (not a full new sentence with 財報)
    if (!/財報|財務報表|財務報告|報表|通訊錄|聯絡人/.test(t) || t.length <= 24) {
      const entityQuery = extractEntityQuery(t) || t.replace(/^P9\s+/i, '').trim()
      if (entityQuery && entityQuery.length <= 40) {
        return {
          intent: 'entity_finance_report',
          confidence: 0.9,
          fields: { mode: 'month', monthOffset: 0, entityQuery },
          missing: [],
          notes: 'heuristic_followup_entity_finance',
        }
      }
    }
  }

  const code =
    extractProjectKey(t) ||
    (t.match(/^[A-Za-z][A-Za-z0-9._/-]*\d[\w./-]*$/)?.[0] || '')
  if (!code) return null
  // Avoid eating full sentences that happen to contain a code.
  if (t !== code && t.replace(/\s+/g, '') !== code) return null

  if (
    /intent=project_finance_report/.test(recentContext) ||
    /項目財務報告|請回覆項目編號|項目財報/.test(recentContext)
  ) {
    return {
      intent: 'project_finance_report',
      confidence: 0.9,
      fields: { projectCode: code },
      missing: [],
      notes: 'heuristic_followup_project_finance',
    }
  }
  if (/intent=payment_notice/.test(recentContext) || /付款通知/.test(recentContext)) {
    return {
      intent: 'payment_notice',
      confidence: 0.9,
      fields: { projectCode: code },
      missing: [],
      notes: 'heuristic_followup_payment_notice',
    }
  }
  return null
}
