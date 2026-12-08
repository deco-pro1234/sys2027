import { can } from '@/lib/roles'
import type { SessionUser } from '@/lib/auth'
import type { WhatsAppPillar } from '@/lib/whatsapp/pillars'
import { createContactSkill } from './create-contact'
import { queryReceivablesSkill } from './query-receivables'
import { queryOverdueSkill } from './query-overdue'
import { paymentNoticeSkill } from './payment-notice'
import { remindReceivablesSkill } from './remind-receivables'
import { recordPaymentSkill } from './record-payment'
import { addProjectUpdateSkill } from './add-project-update'
import { listProjectsSkill } from './list-projects'
import { listQuotesSkill } from './list-quotes'
import { openScheduleSkill } from './open-schedule'
import { projectFinanceReportSkill } from './project-finance-report'
import { companyFinanceReportSkill } from './company-finance-report'
import { pullMenuSkill } from './pull-menu'
import { uploadMenuSkill } from './upload-menu'
import { openLedgerEntrySkill } from './open-ledger-entry'
import { resetPasswordSkill } from './reset-password'
import type { WhatsAppIntent, WhatsAppSkill } from './types'

const skills: WhatsAppSkill[] = [
  pullMenuSkill,
  uploadMenuSkill,
  remindReceivablesSkill,
  queryReceivablesSkill,
  queryOverdueSkill,
  paymentNoticeSkill,
  projectFinanceReportSkill,
  companyFinanceReportSkill,
  openScheduleSkill,
  listProjectsSkill,
  listQuotesSkill,
  openLedgerEntrySkill,
  createContactSkill,
  recordPaymentSkill,
  addProjectUpdateSkill,
  resetPasswordSkill,
]

export function getSkill(intent: WhatsAppIntent): WhatsAppSkill | null {
  return skills.find((s) => s.intent === intent) ?? null
}

/** All registered skills (no capability filter) — used for short-code lookup. */
export function listAllSkills(): WhatsAppSkill[] {
  return skills.slice()
}

export function listSkillsForActor(actor: SessionUser) {
  return skills.filter((s) => !s.capability || can(actor, s.capability))
}

export function listSkillsByPillar(
  actor: SessionUser,
  pillar: WhatsAppPillar
): WhatsAppSkill[] {
  return listSkillsForActor(actor).filter((s) => s.pillar === pillar)
}
