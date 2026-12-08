import { can } from '@/lib/roles'
import type { SessionUser } from '@/lib/auth'
import { createContactSkill } from './create-contact'
import { queryReceivablesSkill } from './query-receivables'
import { queryOverdueSkill } from './query-overdue'
import { paymentNoticeSkill } from './payment-notice'
import { remindReceivablesSkill } from './remind-receivables'
import { recordPaymentSkill } from './record-payment'
import { addProjectUpdateSkill } from './add-project-update'
import type { WhatsAppIntent, WhatsAppSkill } from './types'

const skills: WhatsAppSkill[] = [
  createContactSkill,
  queryReceivablesSkill,
  queryOverdueSkill,
  paymentNoticeSkill,
  remindReceivablesSkill,
  recordPaymentSkill,
  addProjectUpdateSkill,
]

export function getSkill(intent: WhatsAppIntent): WhatsAppSkill | null {
  return skills.find((s) => s.intent === intent) ?? null
}

export function listSkillsForActor(actor: SessionUser) {
  return skills.filter((s) => !s.capability || can(actor, s.capability))
}
