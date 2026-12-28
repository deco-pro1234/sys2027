import { prisma } from '@/lib/prisma'
import { LEDGER_NOT_VOIDED } from '@/lib/ledger-void'
import { roundMoney } from '@/lib/money'
import { formatHkDate } from '@/lib/working-days'

export type OpenPayableRow = {
  id: string
  dateLabel: string
  dueDateLabel: string
  amount: number
  paidAmount: number
  remaining: number
  currency: string
  category: string | null
  note: string | null
  project: { id: string; code: string; title: string } | null
  createdByName: string | null
  attachmentCount: number
}

function remainingOf(amount: number, paid: number) {
  return roundMoney(Math.max(0, amount - (paid || 0)))
}

function payableWhere(opts?: {
  projectId?: string | null
  createdById?: string | null
  entityIds?: string[] | null
}) {
  return {
    ...LEDGER_NOT_VOIDED,
    type: 'EXPENSE' as const,
    isPayable: true,
    payablePaidAt: null,
    ...(opts?.projectId ? { projectId: opts.projectId } : {}),
    ...(opts?.createdById ? { createdById: opts.createdById } : {}),
    ...(opts?.entityIds?.length ? { entityId: { in: opts.entityIds } } : {}),
  }
}

/** Open AP = expense flagged isPayable and not yet fully paid. */
export async function listOpenPayables(opts?: {
  projectId?: string | null
  createdById?: string | null
  entityIds?: string[] | null
}) {
  const rows = await prisma.ledgerEntry.findMany({
    where: payableWhere(opts),
    orderBy: [{ payableDueDate: 'asc' }, { date: 'asc' }, { createdAt: 'asc' }],
    include: {
      project: { select: { id: true, code: true, title: true } },
      createdBy: { select: { name: true } },
      _count: { select: { attachments: true } },
    },
  })

  return rows.map(
    (e): OpenPayableRow => ({
      id: e.id,
      dateLabel: formatHkDate(e.date),
      dueDateLabel: formatHkDate(e.payableDueDate),
      amount: e.amount,
      paidAmount: e.payablePaidAmount || 0,
      remaining: remainingOf(e.amount, e.payablePaidAmount || 0),
      currency: e.currency || 'HKD',
      category: e.category,
      note: e.note,
      project: e.project,
      createdByName: e.createdBy?.name ?? null,
      attachmentCount: e._count.attachments,
    })
  )
}

export async function sumOpenPayables(opts?: {
  projectId?: string | null
  createdById?: string | null
  entityIds?: string[] | null
}) {
  const rows = await prisma.ledgerEntry.findMany({
    where: payableWhere(opts),
    select: { amount: true, payablePaidAmount: true, amountBase: true, fxRate: true },
  })
  return roundMoney(
    rows.reduce((s, e) => {
      const remain = remainingOf(e.amount, e.payablePaidAmount || 0)
      if (e.amount > 0 && e.amountBase != null) {
        return s + remain * (e.amountBase / e.amount)
      }
      return s + remain
    }, 0)
  )
}
