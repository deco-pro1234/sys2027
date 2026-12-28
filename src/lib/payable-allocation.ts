import { roundMoney } from '@/lib/money'
import type { Prisma } from '@prisma/client'

function remainingOf(row: { amount: number; payablePaidAmount: number }) {
  return roundMoney(Math.max(0, row.amount - (row.payablePaidAmount || 0)))
}

/**
 * Apply a payment amount to open payables FIFO by due date (null last), then date.
 * Partial payments increment payablePaidAmount; fully paid rows get payablePaidAt.
 */
export async function applyPaymentToPayablesFifo(
  tx: Prisma.TransactionClient,
  opts: {
    payableIds?: string[]
    entityIds?: string[]
    amount: number
    paidAt: Date
    note?: string | null
    paymentMethod?: string | null
  }
) {
  let remaining = roundMoney(opts.amount)
  if (!(remaining > 0)) return { applied: 0, leftover: 0, ids: [] as string[] }

  const rows = await tx.ledgerEntry.findMany({
    where: {
      type: 'EXPENSE',
      isPayable: true,
      payablePaidAt: null,
      voidedAt: null,
      ...(opts.payableIds?.length ? { id: { in: opts.payableIds } } : {}),
      ...(opts.entityIds?.length ? { entityId: { in: opts.entityIds } } : {}),
    },
  })

  const ordered = [...rows].sort((a, b) => {
    if (!a.payableDueDate && !b.payableDueDate) {
      return a.date.getTime() - b.date.getTime()
    }
    if (!a.payableDueDate) return 1
    if (!b.payableDueDate) return -1
    const d = a.payableDueDate.getTime() - b.payableDueDate.getTime()
    if (d !== 0) return d
    return a.date.getTime() - b.date.getTime()
  })

  let applied = 0
  const ids: string[] = []
  for (const row of ordered) {
    if (remaining <= 0) break
    const open = remainingOf(row)
    if (open <= 0) continue
    const take = roundMoney(Math.min(open, remaining))
    const nextPaid = roundMoney((row.payablePaidAmount || 0) + take)
    const fullyPaid = nextPaid + 0.009 >= row.amount
    await tx.ledgerEntry.update({
      where: { id: row.id },
      data: {
        payablePaidAmount: fullyPaid ? row.amount : nextPaid,
        payablePaidAt: fullyPaid ? opts.paidAt : null,
        payablePaidNote: opts.note ?? row.payablePaidNote,
        ...(opts.paymentMethod ? { paymentMethod: opts.paymentMethod } : {}),
      },
    })
    ids.push(row.id)
    applied = roundMoney(applied + take)
    remaining = roundMoney(remaining - take)
  }

  return { applied, leftover: remaining, ids }
}
