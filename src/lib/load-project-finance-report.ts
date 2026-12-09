import { prisma } from '@/lib/prisma'
import {
  buildProjectFinanceReport,
  type ProjectFinanceReport,
} from '@/lib/project-finance-report'

/**
 * Single loader for project finance report (web print + WhatsApp P2).
 * Keeps prisma include + field mapping in one place.
 */
export async function loadProjectFinanceReport(
  projectId: string
): Promise<ProjectFinanceReport | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      customer: { select: { name: true, companyName: true } },
      order: {
        include: {
          quote: {
            select: {
              number: true,
              lines: { orderBy: { sortOrder: 'asc' } },
            },
          },
        },
      },
      changeOrders: {
        where: { status: 'CONFIRMED' },
        orderBy: { createdAt: 'asc' },
      },
      receivables: {
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
        include: {
          payments: { where: { voidedAt: null }, orderBy: { paidAt: 'asc' } },
        },
      },
      ledgerEntries: { where: { voidedAt: null }, orderBy: { date: 'asc' } },
    },
  })
  if (!project) return null

  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })

  return buildProjectFinanceReport({
    project: {
      id: project.id,
      code: project.code,
      title: project.title,
      status: project.status,
    },
    customer: project.customer,
    company,
    quoteNumber: project.order?.quote?.number || null,
    quoteLines: (project.order?.quote?.lines || []).map((l) => ({
      id: l.id,
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      amount: l.amount,
    })),
    changeOrders: project.changeOrders.map((c) => ({
      id: c.id,
      number: c.number,
      title: c.title,
      type: c.type,
      status: c.status,
      amountDelta: c.amountDelta,
    })),
    receivables: project.receivables.map((r) => ({
      id: r.id,
      label: r.label,
      status: r.status,
      amount: r.amount,
      paidAmount: r.paidAmount,
      dueDate: r.dueDate,
      payments: r.payments,
    })),
    ledgerEntries: project.ledgerEntries.map((e) => ({
      id: e.id,
      type: e.type,
      date: e.date,
      amount: e.amount,
      category: e.category,
      note: e.note,
      reducesReceivable: e.reducesReceivable,
      isPayable: e.isPayable,
      payablePaidAt: e.payablePaidAt,
    })),
  })
}
