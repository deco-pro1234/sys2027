import { can } from '@/lib/roles'
import type { SessionUser } from '@/lib/auth'
import type { ModuleId } from '@/lib/modules/catalog'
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
import { entityFinanceReportSkill } from './entity-finance-report'
import { listEntityContactsSkill } from './list-entity-contacts'
import { globalSearchSkill } from './global-search'
import { personalMenuSkill } from './personal-menu'
import { personalNoteSkill } from './personal-note'
import { listPersonalNotesSkill } from './list-personal-notes'
import { personalLedgerSkill } from './personal-ledger'
import { listPersonalLedgerSkill } from './list-personal-ledger'
import { pullMenuSkill } from './pull-menu'
import { uploadMenuSkill } from './upload-menu'
import { openLedgerEntrySkill } from './open-ledger-entry'
import { resetPasswordSkill } from './reset-password'
import type { WhatsAppIntent, WhatsAppSkill } from './types'

function withModule(skill: WhatsAppSkill, moduleId: ModuleId | null): WhatsAppSkill {
  return { ...skill, moduleId }
}

const skills: WhatsAppSkill[] = [
  withModule(pullMenuSkill, null),
  withModule(uploadMenuSkill, null),
  withModule(personalMenuSkill, 'personal'),
  withModule(remindReceivablesSkill, 'finance'),
  withModule(queryReceivablesSkill, 'finance'),
  withModule(queryOverdueSkill, 'finance'),
  withModule(paymentNoticeSkill, 'finance'),
  withModule(projectFinanceReportSkill, 'finance'),
  withModule(companyFinanceReportSkill, 'finance'),
  withModule(entityFinanceReportSkill, 'entities'),
  withModule(listEntityContactsSkill, 'entities'),
  withModule(globalSearchSkill, null),
  withModule(openScheduleSkill, 'projects'),
  withModule(listProjectsSkill, 'projects'),
  withModule(listQuotesSkill, 'quotes'),
  withModule(openLedgerEntrySkill, 'finance'),
  withModule(createContactSkill, 'contacts'),
  withModule(recordPaymentSkill, 'finance'),
  withModule(addProjectUpdateSkill, 'projects'),
  withModule(personalNoteSkill, 'personal'),
  withModule(listPersonalNotesSkill, 'personal'),
  withModule(personalLedgerSkill, 'personal'),
  withModule(listPersonalLedgerSkill, 'personal'),
  withModule(resetPasswordSkill, null),
]

export function getSkill(intent: WhatsAppIntent): WhatsAppSkill | null {
  return skills.find((s) => s.intent === intent) ?? null
}

/** All registered skills (no capability filter) — used for short-code lookup. */
export function listAllSkills(): WhatsAppSkill[] {
  return skills.slice()
}

export function listSkillsForActor(
  actor: SessionUser,
  activeModules?: ReadonlySet<ModuleId> | 'all'
) {
  return skills.filter((s) => {
    if (s.capability && !can(actor, s.capability)) return false
    if (!s.moduleId) return true
    if (!activeModules || activeModules === 'all') return true
    return activeModules.has(s.moduleId)
  })
}

export function listSkillsByPillar(
  actor: SessionUser,
  pillar: WhatsAppPillar,
  activeModules?: ReadonlySet<ModuleId> | 'all'
): WhatsAppSkill[] {
  return listSkillsForActor(actor, activeModules).filter((s) => s.pillar === pillar)
}
