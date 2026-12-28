import { roundMoney } from '@/lib/money'
import { RECEIVABLE_INCOME_CATEGORY } from '@/lib/ledger-categories'
import type { Prisma } from '@prisma/client'

/**
 * Create a Payment and its mirroring Ledger INCOME (應收收款) in one step,
 * or attach the Payment to an existing reducesReceivable LedgerEntry.
 *
 * Accounting rule: one cash event → one Ledger row (full amount).
 * AR reconciliation may split into many Payment rows that share ledgerEntryId.
 */
export async function createPaymentWithLedger(
  tx: Prisma.TransactionClient,
  opts: {
    receivableId: string
    projectId: string
    amount: number
    paidAt: Date
    method?: string | null
    note?: string | null
    content?: string | null
    recordedById?: string | null
    batchId?: string | null
    /** When set (Ledger FIFO / batch path), reuse this entry instead of creating another. */
    existingLedgerEntryId?: string | null
    receivableLabel?: string | null
    currency?: string
    fxRate?: number | null
    fundPool?: string | null
  }
) {
  const amount = roundMoney(opts.amount)
  if (!(amount > 0)) throw new Error('收款金額須大於 0')

  const paymentMethod = opts.method?.trim() || null
  const currency = (opts.currency || 'HKD').trim().toUpperCase() || 'HKD'
  const fxRate =
    opts.fxRate != null && Number.isFinite(opts.fxRate) && opts.fxRate > 0
      ? opts.fxRate
      : 1
  const { computeAmountBase } = await import('@/lib/currency')
  const amountBase = computeAmountBase(amount, fxRate)
  const fundPool = opts.fundPool?.trim() || null

  let ledgerEntryId = opts.existingLedgerEntryId || null
  if (!ledgerEntryId) {
    const note =
      opts.note ||
      (opts.receivableLabel ? `應收收款／${opts.receivableLabel}` : '應收收款')
    const ledger = await tx.ledgerEntry.create({
      data: {
        type: 'INCOME',
        date: opts.paidAt,
        amount,
        currency,
        fxRate,
        amountBase,
        category: RECEIVABLE_INCOME_CATEGORY,
        content: opts.content?.trim() || null,
        note,
        paymentMethod,
        fundPool,
        projectId: opts.projectId,
        reducesReceivable: true,
        createdById: opts.recordedById ?? null,
      },
    })
    ledgerEntryId = ledger.id
  }

  const payment = await tx.payment.create({
    data: {
      receivableId: opts.receivableId,
      amount,
      paidAt: opts.paidAt,
      method: opts.method ?? null,
      note: opts.note ?? null,
      recordedById: opts.recordedById ?? null,
      batchId: opts.batchId ?? null,
      ledgerEntryId,
    },
  })

  return { payment, ledgerEntryId }
}

/** Create the single cash Ledger for a multi-installment collection, then link Payments to it. */
export async function createSharedCollectionLedger(
  tx: Prisma.TransactionClient,
  opts: {
    amount: number
    paidAt: Date
    /** Single project id, or null when cash spans multiple projects. */
    projectId: string | null
    entityId?: string | null
    note?: string | null
    content?: string | null
    method?: string | null
    recordedById?: string | null
    currency?: string
    fxRate?: number | null
    fundPool?: string | null
  }
) {
  const amount = roundMoney(opts.amount)
  if (!(amount > 0)) throw new Error('收款金額須大於 0')
  const currency = (opts.currency || 'HKD').trim().toUpperCase() || 'HKD'
  const fxRate =
    opts.fxRate != null && Number.isFinite(opts.fxRate) && opts.fxRate > 0
      ? opts.fxRate
      : 1
  const { computeAmountBase } = await import('@/lib/currency')
  const amountBase = computeAmountBase(amount, fxRate)
  const ledger = await tx.ledgerEntry.create({
    data: {
      type: 'INCOME',
      date: opts.paidAt,
      amount,
      currency,
      fxRate,
      amountBase,
      category: RECEIVABLE_INCOME_CATEGORY,
      content: opts.content?.trim() || null,
      note: opts.note?.trim() || '應收收款',
      paymentMethod: opts.method?.trim() || null,
      fundPool: opts.fundPool?.trim() || null,
      projectId: opts.projectId,
      entityId: opts.entityId ?? null,
      reducesReceivable: true,
      createdById: opts.recordedById ?? null,
    },
  })
  return ledger.id
}
