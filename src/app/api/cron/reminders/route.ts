import { NextResponse } from 'next/server'
import { runFinanceArApDigestPass } from '@/lib/reminders/finance-ar-ap-digest'
import { runFinanceChangesDigestPass } from '@/lib/reminders/finance-changes-digest'
import { runScheduleDigestPass } from '@/lib/reminders/schedule-digest'
import { runOpenItemsDigestPass } from '@/lib/reminders/open-items-digest'

/**
 * Cron: AR/AP daily DM + finance-changes DM + schedule D-7 group digests + open-items DMs.
 * Protect with CRON_SECRET header: Authorization: Bearer <CRON_SECRET>
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  const auth = request.headers.get('authorization') || ''
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const [arAp, financeChanges, schedule, openItems] = await Promise.all([
    runFinanceArApDigestPass(),
    runFinanceChangesDigestPass(),
    runScheduleDigestPass(),
    runOpenItemsDigestPass(),
  ])

  return NextResponse.json({
    ok: true,
    financeArAp: {
      dayKey: arAp.dayKey,
      empty: arAp.empty,
      counts: arAp.counts,
      totals: arAp.totals,
      targetCount: arAp.targetCount,
      count: arAp.results.length,
      results: arAp.results,
    },
    financeChanges: {
      dayKey: financeChanges.dayKey,
      empty: financeChanges.empty,
      counts: financeChanges.counts,
      totals: financeChanges.totals,
      targetCount: financeChanges.targetCount,
      count: financeChanges.results.length,
      results: financeChanges.results,
    },
    schedule: {
      previewDays: schedule.previewDays,
      itemCount: schedule.itemCount,
      projectCount: schedule.projectCount,
      routedProjectCount: schedule.routedProjectCount,
      skippedNoGroup: schedule.skippedNoGroup,
      count: schedule.results.length,
      results: schedule.results,
    },
    openItems: {
      counts: openItems.counts,
      targetCount: openItems.targetCount,
      sentTargets: openItems.sentTargets,
      skippedEmpty: openItems.skippedEmpty,
      count: openItems.results.length,
      results: openItems.results,
    },
  })
}
