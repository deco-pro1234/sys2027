import { roundMoney } from '@/lib/money'
import type { Prisma, ReceivableStatus } from '@prisma/client'

function statusAfterPaid(amount: number, paidAmount: number): ReceivableStatus {
  if (paidAmount <= 0) return 'DUE'
  if (paidAmount + 0.009 >= amount) return 'PAID'
  return 'PARTIAL'
}

/**
 * Apply a collection to a project's receivables FIFO by due date
 * (null dueDate last), then createdAt. Creates Payment rows and updates
 * paidAmount / status so installment "已收" is derived, not guessed.
 */
export async function applyCollectionToReceivablesFifo(
  tx: Prisma.TransactionClient,
  opts: {
    projectId: string
    amount: number
    paidAt: Date
    method?: string | null
    note?: string | null
    recordedById?: string | null
  }
) {
  let remaining = roundMoney(opts.amount)
  if (!(remaining > 0)) return { applied: 0, leftover: 0 }

  const rows = await tx.receivable.findMany({
    where: { projectId: opts.projectId, status: { not: 'WAIVED' } },
    orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
  })

  // Null dueDate should not jump ahead of dated installments.
  rows.sort((a, b) => {
    if (!a.dueDate && !b.dueDate) return a.createdAt.getTime() - b.createdAt.getTime()
    if (!a.dueDate) return 1
    if (!b.dueDate) return -1
    const d = a.dueDate.getTime() - b.dueDate.getTime()
    if (d !== 0) return d
    return a.createdAt.getTime() - b.createdAt.getTime()
  })

  let applied = 0
  for (const row of rows) {
    if (remaining <= 0) break
    const open = roundMoney(Math.max(0, row.amount - row.paidAmount))
    if (open <= 0) continue
    const take = roundMoney(Math.min(open, remaining))
    const nextPaid = roundMoney(row.paidAmount + take)
    await tx.payment.create({
      data: {
        receivableId: row.id,
        amount: take,
        paidAt: opts.paidAt,
        method: opts.method ?? null,
        note: opts.note ?? null,
        recordedById: opts.recordedById ?? null,
      },
    })
    await tx.receivable.update({
      where: { id: row.id },
      data: {
        paidAmount: nextPaid,
        status: statusAfterPaid(row.amount, nextPaid),
      },
    })
    applied = roundMoney(applied + take)
    remaining = roundMoney(remaining - take)
  }

  return { applied, leftover: remaining }
}
