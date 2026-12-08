'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'

/** Parse YYYY-MM-DD as Hong Kong calendar day start. */
function parseHkDateInput(raw: string | null) {
  const s = String(raw || '').trim()
  if (!s) return null
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) throw new Error('日期格式無效')
  return new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00+08:00`)
}

export async function updateReceivableDueDate(
  projectId: string,
  receivableId: string,
  dueDateRaw: string | null
) {
  const session = await requireSession()
  requireCapability(session, 'manageFinance')

  const existing = await prisma.receivable.findFirst({
    where: { id: receivableId, projectId },
  })
  if (!existing) throw new Error('應收不存在')

  const dueDate = parseHkDateInput(dueDateRaw)
  await prisma.receivable.update({
    where: { id: receivableId },
    data: { dueDate },
  })

  await writeAudit({
    entityType: 'Receivable',
    entityId: receivableId,
    projectId,
    action: 'DUE_DATE',
    summary: dueDate
      ? `設定應付日期：${existing.label} → ${dueDateRaw}`
      : `清除應付日期：${existing.label}`,
    actorId: session.userId,
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath(`/projects/${projectId}/payment-notice/print`)
  revalidatePath('/finance')
}
