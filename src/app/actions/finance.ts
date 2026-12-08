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
import { applyCollectionToReceivablesFifo } from '@/lib/receivable-allocation'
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
  if (projectId) {
    revalidatePath(`/projects/${projectId}`)
    revalidatePath(`/projects/${projectId}/payment-notice/print`)
    revalidatePath(`/projects/${projectId}/finance-report/print`)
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

/** Record a Payment against a Receivable — does NOT create Ledger INCOME. */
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
    const created = await tx.payment.create({
      data: {
        receivableId,
        amount,
        paidAt,
        method,
        note,
        recordedById: session.userId,
      },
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
    summary: `登記收款：${existing.label} +$${amount.toFixed(2)}（累計已付 $${nextPaid.toFixed(2)}）`,
    actorId: session.userId,
    payload: { receivableId, amount, paidAt: paidAt.toISOString(), method, note },
  })

  revalidateFinancePaths(projectId)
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
    }${reducesReceivable ? '／FIFO 沖減應收' : ''}`,
    actorId: session.userId,
  })

  revalidateFinancePaths(projectId)
  return entryId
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
