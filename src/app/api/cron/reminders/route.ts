import { NextResponse } from 'next/server'
import { runReceivableReminderPass } from '@/lib/reminders/receivable-reminders'

/**
 * Cron endpoint for receivable due + overdue reminders (WhatsApp).
 * Schedule-due + EMAIL/Resend channels are reserved via ReminderChannel /
 * scheduleItemId on ReminderDispatchLog — wire in a later iteration.
 * Protect with CRON_SECRET header: Authorization: Bearer <CRON_SECRET>
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  const auth = request.headers.get('authorization') || ''
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const result = await runReceivableReminderPass()
  return NextResponse.json({
    ok: true,
    dueSoonCount: result.dueSoonCount,
    overdueCount: result.overdueCount,
    targetCount: result.targetCount,
    count: result.results.length,
    results: result.results,
  })
}
