import { NextResponse } from 'next/server'
import { runReceivableReminderPass } from '@/lib/reminders/receivable-reminders'
import { runScheduleDigestPass } from '@/lib/reminders/schedule-digest'
import { runOpenItemsDigestPass } from '@/lib/reminders/open-items-digest'

/**
 * Cron: receivable due/overdue DMs + schedule D-7 group digests + open-items DMs.
 * Protect with CRON_SECRET header: Authorization: Bearer <CRON_SECRET>
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  const auth = request.headers.get('authorization') || ''
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const [receivables, schedule, openItems] = await Promise.all([
    runReceivableReminderPass(),
    runScheduleDigestPass(),
    runOpenItemsDigestPass(),
  ])

  return NextResponse.json({
    ok: true,
    receivables: {
      dueSoonCount: receivables.dueSoonCount,
      overdueCount: receivables.overdueCount,
      targetCount: receivables.targetCount,
      count: receivables.results.length,
      results: receivables.results,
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
