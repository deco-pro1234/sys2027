'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCanCreateLedger, requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'
import { roundMoney } from '@/lib/money'
import {
  categoryImpliesReducesReceivable,
  parseLedgerCategoryForType,
} from '@/lib/ledger-categories'
import {
  applyCollectionAcrossProjects,
  applyCollectionToReceivablesFifo,
} from '@/lib/receivable-allocation'
import { createPaymentWithLedger } from '@/lib/payment-ledger'
import {
  displayCompanyName,
  normalizeCompanyName,
} from '@/lib/customer-ar'
import type { LedgerType, ReceivableStatus } from '@prisma/client'

/** Parse YYYY-MM-DD as Hong Kong calendar day start. */
function parseHkDateInput(raw: string | null) {
  const s = String(raw || '').trim()
  if (!s) return null
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) throw new Error('日期格式無效')
  return new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00+08:00`)
}

function requireHkDateInput(raw: string | null) {
  const d = parseHkDateInput(raw)
  if (!d) throw new Error('請填寫日期')
  return d
}

function receivableStatusAfterPaid(amount: number, paidAmount: number): ReceivableStatus {
  if (paidAmount <= 0) return 'DUE'
  if (paidAmount + 0.009 >= amount) return 'PAID'
  return 'PARTIAL'
}

function revalidateFinancePaths(projectId?: string | null) {
  revalidatePath('/finance')
  revalidatePath('/finance/accounts')
  if (projectId) {
    revalidatePath(`/projects/${projectId}`)
    revalidatePath(`/projects/${projectId}/payment-notice/print`)
    revalidatePath(`/projects/${projectId}/finance-report/print`)
  }
}

function revalidateCustomerArPaths(opts: {
  customerId?: string | null
  companyName?: string | null
  projectIds?: string[]
}) {
  revalidatePath('/finance')
  revalidatePath('/finance/accounts')
  if (opts.customerId) {
    revalidatePath(`/finance/accounts/contact/${opts.customerId}`)
    revalidatePath(`/contacts/${opts.customerId}`)
  }
  if (opts.companyName) {
    revalidatePath(
      `/finance/accounts/company/${encodeURIComponent(normalizeCompanyName(opts.companyName))}`
    )
  }
  for (const projectId of opts.projectIds || []) {
    revalidateFinancePaths(projectId)
  }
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

  revalidateFinancePaths(projectId)
}

/** Record a Payment against a Receivable and mirror cash into Ledger INCOME. */
export async function recordPayment(projectId: string, receivableId: string, formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'manageFinance')

  const existing = await prisma.receivable.findFirst({
    where: { id: receivableId, projectId },
  })
  if (!existing) throw new Error('應收不存在')
  if (existing.status === 'WAIVED') throw new Error('已豁免的應收不可入帳')

  const amount = roundMoney(Number(formData.get('amount')))
  if (!(amount > 0)) throw new Error('收款金額須大於 0')

  const remaining = roundMoney(Math.max(0, existing.amount - existing.paidAmount))
  if (amount > remaining + 0.009) {
    throw new Error(`收款不可超過尚欠 ${remaining.toFixed(2)}`)
  }

  const paidAt = requireHkDateInput(String(formData.get('paidAt') || ''))
  const method = String(formData.get('method') || '').trim() || null
  const note = String(formData.get('note') || '').trim() || null

  const nextPaid = roundMoney(existing.paidAmount + amount)
  const nextStatus = receivableStatusAfterPaid(existing.amount, nextPaid)

  const payment = await prisma.$transaction(async (tx) => {
    const { payment: created } = await createPaymentWithLedger(tx, {
      receivableId,
      projectId,
      amount,
      paidAt,
      method,
      note,
      recordedById: session.userId,
      receivableLabel: existing.label,
    })
    await tx.receivable.update({
      where: { id: receivableId },
      data: { paidAmount: nextPaid, status: nextStatus },
    })
    return created
  })

  await writeAudit({
    entityType: 'Payment',
    entityId: payment.id,
    projectId,
    action: 'CREATE',
    summary: `登記收款：${existing.label} +$${amount.toFixed(2)}（累計已付 $${nextPaid.toFixed(2)}／已入 Ledger）`,
    actorId: session.userId,
    payload: {
      receivableId,
      amount,
      paidAt: paidAt.toISOString(),
      method,
      note,
      ledgerEntryId: payment.ledgerEntryId,
    },
  })

  revalidateFinancePaths(projectId)
}

/**
 * Record one customer lump-sum payment and split across projects/installments.
 * Form fields:
 * - amount, paidAt, method, note
 * - payerCustomerId OR payerCompanyName
 * - projectId (repeat) — projects in scope
 * - mode: fifo | manual
 * - receivableId + splitAmount (repeat) when manual
 */
export async function createPaymentBatch(formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'manageFinance')

  const amount = roundMoney(Number(formData.get('amount')))
  if (!(amount > 0)) throw new Error('收款金額須大於 0')

  const paidAt = requireHkDateInput(String(formData.get('paidAt') || ''))
  const method = String(formData.get('method') || '').trim() || null
  const note = String(formData.get('note') || '').trim() || null
  const mode = String(formData.get('mode') || 'fifo').trim().toLowerCase()

  const payerCustomerId = String(formData.get('payerCustomerId') || '').trim() || null
  const payerCompanyRaw = String(formData.get('payerCompanyName') || '').trim()
  const payerCompanyName = displayCompanyName(payerCompanyRaw)

  if (!payerCustomerId && !payerCompanyName) {
    throw new Error('請指定付款聯絡人或公司名稱')
  }

  if (payerCustomerId) {
    const c = await prisma.customer.findUnique({
      where: { id: payerCustomerId },
      select: { id: true },
    })
    if (!c) throw new Error('聯絡人不存在')
  }

  const projectIds = formData
    .getAll('projectId')
    .map((v) => String(v || '').trim())
    .filter(Boolean)
  if (projectIds.length === 0) throw new Error('請選擇至少一個項目')

  const projects = await prisma.project.findMany({
    where: { id: { in: projectIds } },
    select: { id: true, code: true, customerId: true },
  })
  if (projects.length !== projectIds.length) throw new Error('部分項目不存在')

  const receivableIds = formData.getAll('receivableId').map((v) => String(v || '').trim())
  const splitAmounts = formData.getAll('splitAmount').map((v) => Number(v))
  const manual: Array<{ receivableId: string; amount: number }> = []
  if (mode === 'manual') {
    for (let i = 0; i < receivableIds.length; i++) {
      const rid = receivableIds[i]
      const amt = roundMoney(splitAmounts[i] || 0)
      if (!rid || !(amt > 0)) continue
      manual.push({ receivableId: rid, amount: amt })
    }
    const manualSum = roundMoney(manual.reduce((s, m) => s + m.amount, 0))
    if (Math.abs(manualSum - amount) > 0.009) {
      throw new Error(`分拆合計 $${manualSum.toFixed(2)} 須等於收款 $${amount.toFixed(2)}`)
    }
  }

  const batchId = await prisma.$transaction(async (tx) => {
    const batch = await tx.paymentBatch.create({
      data: {
        amount,
        paidAt,
        method,
        note,
        payerCustomerId,
        payerCompanyName,
        recordedById: session.userId,
      },
    })

    const { leftover } = await applyCollectionAcrossProjects(tx, {
      projectIds,
      amount,
      paidAt,
      method,
      note,
      recordedById: session.userId,
      batchId: batch.id,
      manual: mode === 'manual' ? manual : undefined,
      applyRemainderFifo: mode !== 'manual',
    })

    if (leftover > 0.009) {
      throw new Error(
        `分拆後尚餘 $${leftover.toFixed(2)} 無法入帳（超過所選項目未收合計）。請調低金額或改人手分拆。`
      )
    }

    return batch.id
  })

  await writeAudit({
    entityType: 'PaymentBatch',
    entityId: batchId,
    projectId: projectIds[0] || null,
    action: 'CREATE',
    summary: `客戶整筆收款 $${amount.toFixed(2)}（${mode === 'manual' ? '人手' : 'FIFO'} 分拆 ${projectIds.length} 項目）`,
    actorId: session.userId,
    payload: {
      amount,
      paidAt: paidAt.toISOString(),
      payerCustomerId,
      payerCompanyName,
      projectIds,
      mode,
    },
  })

  revalidateCustomerArPaths({
    customerId: payerCustomerId,
    companyName: payerCompanyName,
    projectIds,
  })

  return batchId
}

/**
 * Create a Ledger income/expense.
 * category required; projectId optional (empty = company overhead).
 */
export async function createLedgerEntry(formData: FormData) {
  const session = await requireSession()
  requireCanCreateLedger(session)

  const typeRaw = String(formData.get('type') || '').trim().toUpperCase()
  if (typeRaw !== 'INCOME' && typeRaw !== 'EXPENSE') throw new Error('請選擇收入或支出')
  const type = typeRaw as LedgerType

  const amount = roundMoney(Number(formData.get('amount')))
  if (!(amount > 0)) throw new Error('金額須大於 0')

  const date = requireHkDateInput(String(formData.get('date') || ''))
  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const category = parseLedgerCategoryForType(formData.get('category'), type, company)
  const note = String(formData.get('note') || '').trim() || null
  const linkProject = String(formData.get('linkProject') || '').trim() === '1'
  const projectIdRaw = String(formData.get('projectId') || '').trim()

  let projectId: string | null = null
  if (linkProject) {
    if (!projectIdRaw) throw new Error('請選擇關聯項目')
    const project = await prisma.project.findUnique({
      where: { id: projectIdRaw },
      select: { id: true, code: true },
    })
    if (!project) throw new Error('項目不存在')
    projectId = project.id
  }

  const wantReduce =
    formData.get('reducesReceivable') === '1' ||
    formData.get('reducesReceivable') === 'on' ||
    formData.get('reducesReceivable') === 'true' ||
    categoryImpliesReducesReceivable(category)
  const reducesReceivable = type === 'INCOME' && Boolean(projectId) && wantReduce

  if (reducesReceivable && !projectId) {
    throw new Error('沖減應收必須關聯項目')
  }

  const wantPayable =
    formData.get('isPayable') === '1' ||
    formData.get('isPayable') === 'on' ||
    formData.get('isPayable') === 'true'
  const isPayable = type === 'EXPENSE' && wantPayable
  const payableDueDate = isPayable
    ? parseHkDateInput(String(formData.get('payableDueDate') || ''))
    : null

  const entryId = await prisma.$transaction(async (tx) => {
    const entry = await tx.ledgerEntry.create({
      data: {
        type,
        date,
        amount,
        category,
        note,
        projectId,
        reducesReceivable,
        isPayable,
        payableDueDate,
        createdById: session.userId,
      },
    })

    if (reducesReceivable && projectId) {
      const { leftover } = await applyCollectionToReceivablesFifo(tx, {
        projectId,
        amount,
        paidAt: date,
        method: 'ledger',
        note: note ? `Ledger／${category}：${note}` : `Ledger／${category}`,
        recordedById: session.userId,
        existingLedgerEntryId: entry.id,
      })
      if (leftover > 0.009) {
        throw new Error(
          `沖減應收超過未收合計（多出 $${leftover.toFixed(2)}）。請調低金額或先確認期數應收。`
        )
      }
    }

    return entry.id
  })

  await writeAudit({
    entityType: 'LedgerEntry',
    entityId: entryId,
    projectId,
    action: 'CREATE',
    summary: `${type === 'INCOME' ? '收入' : '支出'} ${category} $${amount.toFixed(2)}${
      projectId ? '（掛項目）' : '（公司恆常）'
    }${reducesReceivable ? '／FIFO 沖減應收' : ''}${isPayable ? '／應付款' : ''}`,
    actorId: session.userId,
  })

  revalidateFinancePaths(projectId)
  return entryId
}

/**
 * Mark an open accounts-payable expense as paid.
 * Caller should upload payment-proof attachments after this returns (same ledger entry).
 */
export async function markLedgerPayablePaid(ledgerEntryId: string, formData: FormData) {
  const session = await requireSession()
  requireCanCreateLedger(session)

  const existing = await prisma.ledgerEntry.findUnique({ where: { id: ledgerEntryId } })
  if (!existing) throw new Error('帳目不存在')
  if (existing.type !== 'EXPENSE' || !existing.isPayable) {
    throw new Error('此筆不是應付款支出')
  }
  if (existing.payablePaidAt) throw new Error('此筆應付款已標記為已付')

  const paidAt = requireHkDateInput(String(formData.get('paidAt') || ''))
  const payablePaidNote = String(formData.get('payablePaidNote') || '').trim() || null

  await prisma.ledgerEntry.update({
    where: { id: ledgerEntryId },
    data: {
      payablePaidAt: paidAt,
      payablePaidNote,
    },
  })

  await writeAudit({
    entityType: 'LedgerEntry',
    entityId: ledgerEntryId,
    projectId: existing.projectId,
    action: 'PAYABLE_PAID',
    summary: `應付款已付：${existing.category || '支出'} $${existing.amount.toFixed(2)}`,
    actorId: session.userId,
    payload: { paidAt: paidAt.toISOString(), payablePaidNote },
  })

  revalidateFinancePaths(existing.projectId)
}

export async function deleteLedgerAttachment(ledgerEntryId: string, attachmentId: string) {
  const session = await requireSession()
  requireCanCreateLedger(session)

  const existing = await prisma.attachment.findFirst({
    where: { id: attachmentId, ledgerEntryId },
    include: { ledgerEntry: { select: { projectId: true } } },
  })
  if (!existing) throw new Error('附件不存在')

  await prisma.attachment.delete({ where: { id: attachmentId } })

  await writeAudit({
    entityType: 'Attachment',
    entityId: attachmentId,
    projectId: existing.ledgerEntry?.projectId ?? existing.projectId,
    action: 'DELETE',
    summary: `刪除收支附件：${existing.sourceName || existing.fileName || attachmentId}`,
    actorId: session.userId,
  })

  revalidateFinancePaths(existing.ledgerEntry?.projectId ?? existing.projectId)
}
