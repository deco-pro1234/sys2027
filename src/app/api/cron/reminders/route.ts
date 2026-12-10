import { NextResponse } from 'next/server'
import { isModuleActive } from '@/lib/modules'
import { runFinanceArApDigestPass } from '@/lib/reminders/finance-ar-ap-digest'
import { runFinanceChangesDigestPass } from '@/lib/reminders/finance-changes-digest'
import { runScheduleDigestPass } from '@/lib/reminders/schedule-digest'
import { runOpenItemsDigestPass } from '@/lib/reminders/open-items-digest'
import { runEntityTaskDigestPass } from '@/lib/reminders/entity-task-digest'
import { runEntityContractDigestPass } from '@/lib/reminders/entity-contract-digest'
import {
  runPersonalAgendaDigestPass,
  runPersonalNoteRemindPass,
} from '@/lib/reminders/personal-note-digest'

/**
 * Cron: AR/AP daily DM + finance-changes DM + schedule D-7 group digests + open-items DMs
 * + entity-task due digests + entity-contract expiry digests + personal-note due DMs.
 * Protect with CRON_SECRET header: Authorization: Bearer <CRON_SECRET>
 * Skips WhatsApp-delivered digests when whatsapp module is off; skips finance/schedule/
 * entities/personal segments when their modules are off. Does not delete logs.
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  const auth = request.headers.get('authorization') || ''
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const [whatsappOn, financeOn, quotesOn, projectsOn, entitiesOn, personalOn] =
    await Promise.all([
      isModuleActive('whatsapp'),
      isModuleActive('finance'),
      isModuleActive('quotes'),
      isModuleActive('projects'),
      isModuleActive('entities'),
      isModuleActive('personal'),
    ])

  if (!whatsappOn) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: 'whatsapp_module_disabled',
    })
  }

  const arAp = financeOn ? await runFinanceArApDigestPass() : null
  const financeChanges = financeOn ? await runFinanceChangesDigestPass() : null
  const schedule = projectsOn ? await runScheduleDigestPass() : null
  const openItems =
    quotesOn || projectsOn || financeOn ? await runOpenItemsDigestPass() : null
  const entityTasks = entitiesOn ? await runEntityTaskDigestPass() : null
  const entityContracts = entitiesOn ? await runEntityContractDigestPass() : null
  const personalRemind = personalOn ? await runPersonalNoteRemindPass() : null
  const personalAgenda = personalOn ? await runPersonalAgendaDigestPass() : null

  return NextResponse.json({
    ok: true,
    modules: {
      whatsapp: whatsappOn,
      finance: financeOn,
      quotes: quotesOn,
      projects: projectsOn,
      entities: entitiesOn,
      personal: personalOn,
    },
    financeArAp: arAp
      ? {
          dayKey: arAp.dayKey,
          empty: arAp.empty,
          counts: arAp.counts,
          totals: arAp.totals,
          targetCount: arAp.targetCount,
          count: arAp.results.length,
          results: arAp.results,
        }
      : { skipped: true, reason: 'finance_module_disabled' },
    financeChanges: financeChanges
      ? {
          dayKey: financeChanges.dayKey,
          empty: financeChanges.empty,
          counts: financeChanges.counts,
          totals: financeChanges.totals,
          targetCount: financeChanges.targetCount,
          count: financeChanges.results.length,
          results: financeChanges.results,
        }
      : { skipped: true, reason: 'finance_module_disabled' },
    schedule: schedule
      ? {
          previewDays: schedule.previewDays,
          itemCount: schedule.itemCount,
          projectCount: schedule.projectCount,
          routedProjectCount: schedule.routedProjectCount,
          skippedNoGroup: schedule.skippedNoGroup,
          count: schedule.results.length,
          results: schedule.results,
        }
      : { skipped: true, reason: 'quotes_ops_module_disabled' },
    openItems: openItems
      ? {
          counts: openItems.counts,
          targetCount: openItems.targetCount,
          sentTargets: openItems.sentTargets,
          skippedEmpty: openItems.skippedEmpty,
          count: openItems.results.length,
          results: openItems.results,
        }
      : { skipped: true, reason: 'modules_disabled' },
    entityTasks: entityTasks
      ? {
          dayKey: entityTasks.dayKey,
          taskCount: entityTasks.taskCount,
          count: entityTasks.results.length,
          results: entityTasks.results,
          skipped: 'skipped' in entityTasks ? entityTasks.skipped : false,
          reason: 'reason' in entityTasks ? entityTasks.reason : undefined,
        }
      : { skipped: true, reason: 'entities_module_disabled' },
    entityContracts: entityContracts
      ? {
          dayKey: entityContracts.dayKey,
          contractCount: entityContracts.contractCount,
          count: entityContracts.results.length,
          results: entityContracts.results,
          skipped: 'skipped' in entityContracts ? entityContracts.skipped : false,
          reason: 'reason' in entityContracts ? entityContracts.reason : undefined,
        }
      : { skipped: true, reason: 'entities_module_disabled' },
    personalRemind: personalRemind
      ? {
          advanceCount: 'advanceCount' in personalRemind ? personalRemind.advanceCount : 0,
          dueCount: 'dueCount' in personalRemind ? personalRemind.dueCount : 0,
          count: personalRemind.results.length,
          results: personalRemind.results,
          skipped: 'skipped' in personalRemind ? personalRemind.skipped : false,
          reason: 'reason' in personalRemind ? personalRemind.reason : undefined,
        }
      : { skipped: true, reason: 'personal_module_disabled' },
    personalAgenda: personalAgenda
      ? {
          dayKey: 'dayKey' in personalAgenda ? personalAgenda.dayKey : '',
          userCount: 'userCount' in personalAgenda ? personalAgenda.userCount : 0,
          count: personalAgenda.results.length,
          results: personalAgenda.results,
          skipped: 'skipped' in personalAgenda ? personalAgenda.skipped : false,
          reason: 'reason' in personalAgenda ? personalAgenda.reason : undefined,
        }
      : { skipped: true, reason: 'personal_module_disabled' },
  })
}
