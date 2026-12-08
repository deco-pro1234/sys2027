import { NextResponse } from 'next/server'
import { runReceivableReminderPass } from '@/lib/reminders/receivable-reminders'
import { runScheduleDigestPass } from '@/lib/reminders/schedule-digest'

/**
 * Cron: receivable due/overdue DM digests + schedule ops digests to project/default groups.
 * Protect with CRON_SECRET header: Authorization: Bearer <CRON_SECRET>
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  const auth = request.headers.get('authorization') || ''
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const [receivables, schedule] = await Promise.all([
    runReceivableReminderPass(),
    runScheduleDigestPass(),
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
      itemCount: schedule.itemCount,
      projectCount: schedule.projectCount,
      routedProjectCount: schedule.routedProjectCount,
      skippedNoGroup: schedule.skippedNoGroup,
      count: schedule.results.length,
      results: schedule.results,
    },
  })
}
