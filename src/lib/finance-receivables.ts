import { prisma } from '@/lib/prisma'
import { roundMoney } from '@/lib/money'
import { hkDayStart, hkMonthRange, hkParts } from '@/lib/schedule-hub'
import { formatHkDate } from '@/lib/working-days'

export { hkMonthRange, hkParts }

export function monthParamFromDate(d = new Date()) {
  const p = hkParts(d)
  return `${p.year}-${String(p.month).padStart(2, '0')}`
}

export function parseMonthParam(raw: string | null | undefined) {
  const m = String(raw || '').trim().match(/^(\d{4})-(\d{2})$/)
  if (!m) {
    const p = hkParts(new Date())
    return { year: p.year, month: p.month }
  }
  return { year: Number(m[1]), month: Number(m[2]) }
}

export function shiftMonth(year: number, month: number, delta: number) {
  const idx = year * 12 + (month - 1) + delta
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 }
}

export type FinanceReceivableRow = {
  id: string
  label: string
  status: string
  amount: number
  paidAmount: number
  remaining: number
  dueDate: Date | null
  dueDateLabel: string
  project: { id: string; code: string; title: string }
}

/** Open receivables with dueDate falling in [from, to). */
export async function listReceivablesDueInRange(from: Date, to: Date): Promise<FinanceReceivableRow[]> {
  const rows = await prisma.receivable.findMany({
    where: {
      status: { notIn: ['PAID', 'WAIVED'] },
      dueDate: { gte: from, lt: to },
    },
    include: {
      project: { select: { id: true, code: true, title: true } },
    },
    orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
  })

  return rows
    .map((r) => {
      const remaining = Math.max(0, roundMoney(r.amount - r.paidAmount))
      return {
        id: r.id,
        label: r.label,
        status: r.status,
        amount: r.amount,
        paidAmount: r.paidAmount,
        remaining,
        dueDate: r.dueDate,
        dueDateLabel: formatHkDate(r.dueDate),
        project: r.project,
      }
    })
    .filter((r) => r.remaining > 0)
}

/** Overdue as of start of a month (due before month start, still unpaid). */
export async function listOverdueReceivablesBefore(before: Date): Promise<FinanceReceivableRow[]> {
  const rows = await prisma.receivable.findMany({
    where: {
      status: { notIn: ['PAID', 'WAIVED'] },
      dueDate: { not: null, lt: before },
    },
    include: {
      project: { select: { id: true, code: true, title: true } },
    },
    orderBy: [{ dueDate: 'asc' }],
  })

  return rows
    .map((r) => {
      const remaining = Math.max(0, roundMoney(r.amount - r.paidAmount))
      return {
        id: r.id,
        label: r.label,
        status: r.status,
        amount: r.amount,
        paidAmount: r.paidAmount,
        remaining,
        dueDate: r.dueDate,
        dueDateLabel: formatHkDate(r.dueDate),
        project: r.project,
      }
    })
    .filter((r) => r.remaining > 0 && r.dueDate && r.dueDate < before)
}

export function sumRemaining(rows: FinanceReceivableRow[]) {
  return roundMoney(rows.reduce((s, r) => s + r.remaining, 0))
}

export function monthLabel(year: number, month: number) {
  return `${year}年${month}月`
}

export function monthInputValue(year: number, month: number) {
  return `${year}-${String(month).padStart(2, '0')}`
}

/** Export hkDayStart for callers that need day bounds. */
export { hkDayStart }
