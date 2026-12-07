import type { SessionUser } from '@/lib/auth'
import type { Capability } from '@/lib/roles'

export type WhatsAppIntent =
  | 'create_contact'
  | 'record_payment'
  | 'add_project_update'
  | 'help'
  | 'unknown'

export type AnalyzeResult = {
  intent: WhatsAppIntent
  /** Confidence 0–1 from model or heuristic */
  confidence: number
  fields: Record<string, unknown>
  /** Missing required field keys for this intent */
  missing: string[]
  /** Short note for logs / debug */
  notes?: string
}

export type SkillPreview = {
  ok: true
  intent: WhatsAppIntent
  payload: Record<string, unknown>
  previewText: string
}

export type SkillNeedInfo = {
  ok: false
  kind: 'need_info' | 'forbidden' | 'unsupported'
  replyText: string
}

export type SkillPrepareResult = SkillPreview | SkillNeedInfo

export type SkillExecuteResult = {
  ok: boolean
  replyText: string
}

export type WhatsAppSkill = {
  intent: WhatsAppIntent
  /** Capability checked before prepare/execute — same matrix as web UI */
  capability: Capability | null
  label: string
  helpText: string
  prepare: (actor: SessionUser, analysis: AnalyzeResult) => Promise<SkillPrepareResult>
  execute: (actor: SessionUser, payload: Record<string, unknown>) => Promise<SkillExecuteResult>
}
