'use server'

import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { can, requireCanCreateLedger, requireCapability } from '@/lib/roles'
import { voidLedgerEntryInTx } from '@/lib/ledger-void'
import { writeAudit } from '@/lib/audit'
import { formatHkd, roundMoney } from '@/lib/money'
import { enqueueNotify, notifyFinanceStaff } from '@/lib/reminders/event-notify'
import {
  categoryImpliesReducesReceivable,
  parseLedgerCategoryForType,
} from '@/lib/ledger-categories'
import {
  applyCollectionAcrossProjects,
  applyCollectionToReceivablesFifo,
} from '@/lib/receivable-allocation'
import { applyPaymentToPayablesFifo } from '@/lib/payable-allocation'
import { parseHkDateInput, requireHkDateInput } from '@/lib/hk-date-input'
import type { LedgerType } from '@prisma/client'
import { isModuleActive, requireModule } from '@/lib/modules'
import { revalidateFinancePaths } from './finance-shared'

export async function createLedgerEntry(formData: FormData) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const typeRaw = String(formData.get('type') || '').trim().toUpperCase()
  if (typeRaw !== 'INCOME' && typeRaw !== 'EXPENSE') throw new Error('請選擇收入或支出')
  const type = typeRaw as LedgerType

  const amount = roundMoney(Number(formData.get('amount')))
  if (!(amount > 0)) throw new Error('金額須大於 0')

  const date = requireHkDateInput(String(formData.get('date') || ''))
  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const category = parseLedgerCategoryForType(formData.get('category'), type, company)
  const contentRaw = String(formData.get('content') || '').trim()
  const content = contentRaw ? contentRaw.slice(0, 40) : null
  const note = String(formData.get('note') || '').trim() || null
  const { normalizeFundPoolInput } = await import('@/lib/ledger-fund-pools')
  const fundPool = normalizeFundPoolInput(formData.get('fundPool'))

  const multiCurrencyOn = await isModuleActive('multi-currency')
  const { resolveCompanyCurrencies, resolveEntryFx } = await import('@/lib/currency')
  const { baseCurrency, allowed } = resolveCompanyCurrencies(company)
  const fx = resolveEntryFx({
    multiCurrencyOn,
    rawCurrency: formData.get('currency'),
    rawFxRate: formData.get('fxRate'),
    allowed,
    baseCurrency,
  })
  const amountBase = fx.amountBaseFor(amount)

  const linkProject = String(formData.get('linkProject') || '').trim() === '1'
  const projectIdRaw = String(formData.get('projectId') || '').trim()

  let projectId: string | null = null
  let projectCode: string | null = null
  if (linkProject) {
    if (!projectIdRaw) throw new Error('請選擇關聯項目')
    const project = await prisma.project.findUnique({
      where: { id: projectIdRaw },
      select: { id: true, code: true },
    })
    if (!project) throw new Error('項目不存在')
    projectId = project.id
    projectCode = project.code
  }

  const wantReduce =
    formData.get('reducesReceivable') === '1' ||
    formData.get('reducesReceivable') === 'on' ||
    formData.get('reducesReceivable') === 'true' ||
    categoryImpliesReducesReceivable(category)
  const { resolveOptionalEntityId } = await import('@/lib/entities')
  const entityId = await resolveOptionalEntityId(formData.get('entityId'))

  const reducesReceivable =
    type === 'INCOME' && wantReduce && Boolean(projectId || entityId)

  if (wantReduce && type === 'INCOME' && !projectId && !entityId) {
    throw new Error('沖減應收須關聯項目或實體')
  }
  // Settling AR via ledger must match recordPayment's manageFinance gate.
  if (reducesReceivable) {
    requireCapability(session, 'manageFinance')
  }

  const wantPayable =
    formData.get('isPayable') === '1' ||
    formData.get('isPayable') === 'on' ||
    formData.get('isPayable') === 'true'
  const isPayable = type === 'EXPENSE' && wantPayable
  const payableDueDate = isPayable
    ? parseHkDateInput(String(formData.get('payableDueDate') || ''))
    : null

  const wantReducePayable =
    formData.get('reducesPayable') === '1' ||
    formData.get('reducesPayable') === 'on' ||
    formData.get('reducesPayable') === 'true'
  const reducesPayable = type === 'EXPENSE' && wantReducePayable && Boolean(entityId)
  if (wantReducePayable && type === 'EXPENSE' && !entityId) {
    throw new Error('沖減應付須關聯實體')
  }
  if (reducesPayable && isPayable) {
    throw new Error('不可同時「標記為應付款」與「沖減應付」')
  }
  if (reducesPayable) {
    requireCapability(session, 'manageFinance')
  }

  let entityLabel: string | null = null
  if (entityId) {
    const { formatEntityLabel } = await import('@/lib/reminders/relation-labels')
    const entity = await prisma.entity.findUnique({
      where: { id: entityId },
      select: { name: true, code: true },
    })
    entityLabel = formatEntityLabel(entity)
  }

  const entryId = await prisma.$transaction(async (tx) => {
    // 沖減應付：只攤還既有應付款，避免再記一筆支出造成盈虧雙計。
    if (reducesPayable && entityId) {
      const { listEntitySubtreeIds } = await import('@/lib/entity-tree')
      const entityIds = await listEntitySubtreeIds(entityId)
      const { leftover, ids } = await applyPaymentToPayablesFifo(tx, {
        entityIds,
        amount,
        paidAt: date,
        note: note ? `Ledger／${category}：${note}` : `Ledger／${category}`,
      })
      if (leftover > 0.009) {
        throw new Error(
          `沖減應付超過未付合計（多出 $${leftover.toFixed(2)}）。請調低金額或先確認應付款。`
        )
      }
      if (!ids.length) throw new Error('此實體沒有未付應付款')
      return ids[0]
    }

    const entry = await tx.ledgerEntry.create({
      data: {
        type,
        date,
        amount,
        currency: fx.currency,
        fxRate: fx.fxRate,
        amountBase,
        category,
        content,
        note,
        fundPool,
        projectId,
        entityId,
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
        content,
        recordedById: session.userId,
        existingLedgerEntryId: entry.id,
      })
      if (leftover > 0.009) {
        throw new Error(
          `沖減應收超過未收合計（多出 $${leftover.toFixed(2)}）。請調低金額或先確認期數應收。`
        )
      }
    } else if (reducesReceivable && entityId) {
      const { listEntityArProjectIds } = await import('@/lib/entity-ar')
      const projectIds = await listEntityArProjectIds(entityId)
      if (!projectIds.length) {
        throw new Error('此實體通訊錄沒有可沖減的項目應收')
      }
      const { leftover } = await applyCollectionAcrossProjects(tx, {
        projectIds,
        amount,
        paidAt: date,
        method: 'ledger',
        note: note ? `Ledger／${category}：${note}` : `Ledger／${category}`,
        content,
        recordedById: session.userId,
        entityId,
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
    }${reducesReceivable ? '／FIFO 沖減應收' : ''}${
      reducesPayable ? '／FIFO 沖減應付' : ''
    }${isPayable ? '／應付款' : ''}`,
    actorId: session.userId,
  })

  enqueueNotify(() =>
    notifyFinanceStaff({
      eventKey: `ledger:create:${entryId}`,
      headline: `【${type === 'INCOME' ? '收入' : '支出'}入帳】${formatHkd(amount)}`,
      lines: [
        `${category}${projectCode ? ` · ${projectCode}` : ' · 公司恆常'}`,
        entityLabel ? `關聯實體：${entityLabel}` : '',
        reducesReceivable ? '已 FIFO 沖減應收' : '',
        isPayable ? '標記應付款' : '',
      ].filter(Boolean),
      linkPath: entityId
        ? `/entities/${entityId}`
        : projectId
          ? `/projects/${projectId}`
          : '/finance',
      actorName: session.name,
      projectId,
    })
  )

  revalidateFinancePaths(projectId, entityId)
  return entryId
}

/**
 * Soft-void a ledger entry (income/expense/AP/AR collection mirror).
 * Row kept for audit; excluded from all accounting maths. Linked Payments
 * are soft-voided and Receivable.paidAmount rolled back.
 */
export async function voidLedgerEntry(ledgerEntryId: string, formData?: FormData) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const id = String(ledgerEntryId || '').trim()
  if (!id) throw new Error('缺少帳目')

  const existing = await prisma.ledgerEntry.findUnique({
    where: { id },
    select: {
      id: true,
      createdById: true,
      voidedAt: true,
      type: true,
      amount: true,
      category: true,
      projectId: true,
      reducesReceivable: true,
      isPayable: true,
    },
  })
  if (!existing) throw new Error('帳目不存在')
  if (existing.voidedAt) throw new Error('此帳目已撤銷')

  const isOwner = existing.createdById === session.userId
  if (!isOwner && !can(session, 'manageFinance')) {
    throw new Error('只能撤銷自己建立的帳目，或由財務／管理員撤銷')
  }

  const voidReason = formData
    ? String(formData.get('voidReason') || '').trim() || null
    : null

  const result = await prisma.$transaction((tx) =>
    voidLedgerEntryInTx(tx, {
      ledgerEntryId: id,
      voidedById: session.userId,
      voidReason,
    })
  )

  await writeAudit({
    entityType: 'LedgerEntry',
    entityId: id,
    projectId: result.projectId,
    action: 'VOID',
    summary: `撤銷${result.type === 'INCOME' ? '收入' : '支出'} ${result.category || ''} $${result.amount.toFixed(2)}${
      result.reducesReceivable ? '／回滾應收沖減' : ''
    }${result.isPayable ? '／應付款' : ''}${voidReason ? `：${voidReason}` : ''}`,
    actorId: session.userId,
    payload: {
      voidReason,
      reversedPaymentCount: result.reversedPaymentCount,
    },
  })

  enqueueNotify(() =>
    notifyFinanceStaff({
      eventKey: `ledger:void:${id}`,
      headline: `【撤銷入帳】${formatHkd(result.amount)}`,
      lines: [
        `${result.category || (result.type === 'INCOME' ? '收入' : '支出')}`,
        result.reducesReceivable ? '已回滾應收沖減' : '',
        voidReason || '',
      ].filter(Boolean),
      linkPath: result.projectId ? `/projects/${result.projectId}` : '/finance',
      actorName: session.name,
      projectId: result.projectId,
    })
  )

  revalidateFinancePaths(result.projectId)
  return id
}

/**
 * Mark an open accounts-payable expense as paid.
 * Caller should upload payment-proof attachments after this returns (same ledger entry).
 */
export async function markLedgerPayablePaid(ledgerEntryId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const existing = await prisma.ledgerEntry.findUnique({ where: { id: ledgerEntryId } })
  if (!existing) throw new Error('帳目不存在')
  if (existing.voidedAt) throw new Error('此帳目已撤銷，無法標記已付')
  if (existing.type !== 'EXPENSE' || !existing.isPayable) {
    throw new Error('此筆不是應付款支出')
  }
  if (existing.payablePaidAt) throw new Error('此筆應付款已標記為已付')

  const paidAt = requireHkDateInput(String(formData.get('paidAt') || ''))
  const payablePaidNote = String(formData.get('payablePaidNote') || '').trim() || null
  const { normalizePaymentMethodInput } = await import('@/lib/ledger-payment-methods')
  const paymentMethod =
    normalizePaymentMethodInput(formData.get('paymentMethod')) || existing.paymentMethod
  const remaining = roundMoney(
    Math.max(0, existing.amount - (existing.payablePaidAmount || 0))
  )
  const payRaw = String(formData.get('payAmount') || '').trim()
  const payAmount = payRaw ? roundMoney(Number(payRaw)) : remaining
  if (!(payAmount > 0)) throw new Error('付款金額須大於 0')
  if (payAmount > remaining + 0.009) {
    throw new Error(`付款超過尚欠 $${remaining.toFixed(2)}`)
  }

  await prisma.$transaction(async (tx) => {
    const { leftover } = await applyPaymentToPayablesFifo(tx, {
      payableIds: [ledgerEntryId],
      amount: payAmount,
      paidAt,
      note: payablePaidNote,
      paymentMethod,
    })
    if (leftover > 0.009) throw new Error('付款未能入帳')
  })

  await writeAudit({
    entityType: 'LedgerEntry',
    entityId: ledgerEntryId,
    projectId: existing.projectId,
    action: 'PAYABLE_PAID',
    summary: `應付款已付：${existing.category || '支出'} $${existing.amount.toFixed(2)}${
      paymentMethod ? `／${paymentMethod}` : ''
    }`,
    actorId: session.userId,
    payload: { paidAt: paidAt.toISOString(), payablePaidNote, paymentMethod },
  })

  enqueueNotify(() =>
    notifyFinanceStaff({
      eventKey: `ledger:payable-paid:${ledgerEntryId}`,
      headline: `【應付款已付】${formatHkd(existing.amount)}`,
      lines: [
        existing.category || '支出',
        paymentMethod || '',
        payablePaidNote || '',
      ].filter(Boolean),
      linkPath: existing.projectId ? `/projects/${existing.projectId}` : '/finance',
      actorName: session.name,
      projectId: existing.projectId,
    })
  )

  revalidateFinancePaths(existing.projectId, existing.entityId)
}

/** FIFO-pay open payables for an entity (and descendants) by earliest due date. */
export async function payEntityPayables(entityId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('finance')
  await requireModule('entities')
  requireCapability(session, 'manageFinance')

  const amount = roundMoney(Number(formData.get('amount')))
  if (!(amount > 0)) throw new Error('付款金額須大於 0')
  const paidAt = requireHkDateInput(String(formData.get('paidAt') || ''))
  const note = String(formData.get('note') || '').trim() || null
  const { normalizePaymentMethodInput } = await import('@/lib/ledger-payment-methods')
  const paymentMethod = normalizePaymentMethodInput(formData.get('paymentMethod'))

  const { listEntitySubtreeIds } = await import('@/lib/entity-tree')
  const entityIds = await listEntitySubtreeIds(entityId)

  const result = await prisma.$transaction(async (tx) => {
    return applyPaymentToPayablesFifo(tx, {
      entityIds,
      amount,
      paidAt,
      note,
      paymentMethod,
    })
  })
  if (result.leftover > 0.009) {
    throw new Error(
      `付款超過未付合計（多出 $${result.leftover.toFixed(2)}）。請調低金額。`
    )
  }

  await writeAudit({
    entityType: 'Entity',
    entityId,
    action: 'PAYABLE_PAID',
    summary: `實體應付款 FIFO 付款 $${amount.toFixed(2)}（${result.ids.length} 筆）`,
    actorId: session.userId,
  })

  revalidateFinancePaths(null, entityId)
}

/**
 * Post-save settlement field: payment method can be set or changed without voiding.
 */
export async function updateLedgerPaymentMethod(ledgerEntryId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const id = String(ledgerEntryId || '').trim()
  if (!id) throw new Error('缺少帳目')

  const entry = await prisma.ledgerEntry.findUnique({
    where: { id },
    select: {
      id: true,
      projectId: true,
      voidedAt: true,
      paymentMethod: true,
      createdById: true,
      category: true,
      amount: true,
    },
  })
  if (!entry) throw new Error('帳目不存在')
  if (entry.voidedAt) throw new Error('已撤銷的帳目不可改付款方式')

  const isOwner = entry.createdById === session.userId
  if (!isOwner && !can(session, 'manageFinance')) {
    throw new Error('只能更新自己建立的帳目，或由財務／管理員更新')
  }

  const { normalizePaymentMethodInput } = await import('@/lib/ledger-payment-methods')
  const paymentMethod = normalizePaymentMethodInput(formData.get('paymentMethod'))

  await prisma.ledgerEntry.update({
    where: { id },
    data: { paymentMethod },
  })

  await writeAudit({
    entityType: 'LedgerEntry',
    entityId: id,
    projectId: entry.projectId,
    action: 'UPDATE',
    summary: paymentMethod
      ? `更新付款方式：${paymentMethod}`
      : '清除付款方式',
    actorId: session.userId,
    payload: { from: entry.paymentMethod, to: paymentMethod },
  })

  revalidateFinancePaths(entry.projectId)
}

/**
 * Post-save correction: currency / FX / fund pool (recomputes amountBase from existing amount).
 */
export async function updateLedgerCurrencyMeta(ledgerEntryId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const id = String(ledgerEntryId || '').trim()
  if (!id) throw new Error('缺少帳目')

  const entry = await prisma.ledgerEntry.findUnique({
    where: { id },
    select: {
      id: true,
      projectId: true,
      voidedAt: true,
      createdById: true,
      amount: true,
      currency: true,
      fxRate: true,
      fundPool: true,
      amountBase: true,
    },
  })
  if (!entry) throw new Error('帳目不存在')
  if (entry.voidedAt) throw new Error('已撤銷的帳目不可改幣種')

  const isOwner = entry.createdById === session.userId
  if (!isOwner && !can(session, 'manageFinance')) {
    throw new Error('只能更新自己建立的帳目，或由財務／管理員更新')
  }

  const multiCurrencyOn = await isModuleActive('multi-currency')
  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const { resolveCompanyCurrencies, resolveEntryFx } = await import('@/lib/currency')
  const { normalizeFundPoolInput } = await import('@/lib/ledger-fund-pools')
  const { baseCurrency, allowed } = resolveCompanyCurrencies(company)
  const fx = resolveEntryFx({
    multiCurrencyOn,
    rawCurrency: formData.get('currency') ?? entry.currency,
    rawFxRate: formData.get('fxRate') ?? entry.fxRate,
    allowed,
    baseCurrency,
  })
  const fundPool = normalizeFundPoolInput(formData.get('fundPool'))
  const amountBase = fx.amountBaseFor(entry.amount)

  await prisma.ledgerEntry.update({
    where: { id },
    data: {
      currency: fx.currency,
      fxRate: fx.fxRate,
      amountBase,
      fundPool,
    },
  })

  await writeAudit({
    entityType: 'LedgerEntry',
    entityId: id,
    projectId: entry.projectId,
    action: 'UPDATE',
    summary: `更新幣種／資金池：${fx.currency}${fundPool ? `／${fundPool}` : ''}`,
    actorId: session.userId,
    payload: {
      from: {
        currency: entry.currency,
        fxRate: entry.fxRate,
        fundPool: entry.fundPool,
        amountBase: entry.amountBase,
      },
      to: {
        currency: fx.currency,
        fxRate: fx.fxRate,
        fundPool,
        amountBase,
      },
    },
  })

  revalidateFinancePaths(entry.projectId)
}

export async function deleteLedgerAttachment(ledgerEntryId: string, attachmentId: string) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const existing = await prisma.attachment.findFirst({
    where: { id: attachmentId, ledgerEntryId },
    include: {
      ledgerEntry: { select: { projectId: true, voidedAt: true } },
    },
  })
  if (!existing) throw new Error('附件不存在')
  if (existing.ledgerEntry?.voidedAt) throw new Error('此帳目已撤銷，無法刪除附件')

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

/** Append-only status note on a saved ledger entry (like project log). */
export async function addLedgerEntryUpdate(ledgerEntryId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const id = String(ledgerEntryId || '').trim()
  if (!id) throw new Error('缺少帳目')
  const body = String(formData.get('body') || '').trim()
  if (!body) throw new Error('請輸入備註內容')

  const entry = await prisma.ledgerEntry.findUnique({
    where: { id },
    select: { id: true, projectId: true, voidedAt: true, category: true, amount: true },
  })
  if (!entry) throw new Error('帳目不存在')
  if (entry.voidedAt) throw new Error('已撤銷的帳目不可新增備註')

  const update = await prisma.ledgerEntryUpdate.create({
    data: {
      ledgerEntryId: id,
      authorId: session.userId,
      body: body.slice(0, 2000),
    },
  })

  await writeAudit({
    entityType: 'LedgerEntryUpdate',
    entityId: update.id,
    projectId: entry.projectId,
    action: 'CREATE',
    summary: `收支備註：${body.slice(0, 80)}`,
    actorId: session.userId,
    payload: { ledgerEntryId: id },
  })

  revalidateFinancePaths(entry.projectId)
  return update.id
}

/**
 * Apply OCR-suggested content/note onto an existing ledger (empty fields only,
 * unless overwrite is set). Amount/date are not changed after save.
 */
export async function applyLedgerOcrFields(
  ledgerEntryId: string,
  fields: { content?: string | null; note?: string | null; overwrite?: boolean }
) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const id = String(ledgerEntryId || '').trim()
  if (!id) throw new Error('缺少帳目')

  const entry = await prisma.ledgerEntry.findUnique({
    where: { id },
    select: {
      id: true,
      projectId: true,
      voidedAt: true,
      content: true,
      note: true,
      createdById: true,
    },
  })
  if (!entry) throw new Error('帳目不存在')
  if (entry.voidedAt) throw new Error('已撤銷的帳目不可套用辨識')

  const isOwner = entry.createdById === session.userId
  if (!isOwner && !can(session, 'manageFinance')) {
    throw new Error('只能更新自己建立的帳目，或由財務／管理員更新')
  }

  const overwrite = Boolean(fields.overwrite)
  const nextContent = fields.content?.trim()
    ? fields.content.trim().slice(0, 40)
    : null
  const nextNote = fields.note?.trim() || null

  const data: { content?: string; note?: string } = {}
  if (nextContent && (overwrite || !entry.content)) data.content = nextContent
  if (nextNote && (overwrite || !entry.note)) {
    data.note = overwrite || !entry.note
      ? nextNote.slice(0, 280)
      : `${entry.note}；${nextNote}`.slice(0, 280)
  }
  if (Object.keys(data).length === 0) return

  await prisma.ledgerEntry.update({ where: { id }, data })
  await writeAudit({
    entityType: 'LedgerEntry',
    entityId: id,
    projectId: entry.projectId,
    action: 'UPDATE',
    summary: `套用 AI 辨識欄位${data.content ? '／內容' : ''}${data.note ? '／備註' : ''}`,
    actorId: session.userId,
  })
  revalidateFinancePaths(entry.projectId)
}

/**
 * Bulk CSV import for company ledger. Does not auto-reduce AR or mark AP
 * (set those on the web form after import if needed).
 */
export async function importCompanyLedgerCsv(formData: FormData) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const file = formData.get('file')
  if (!(file instanceof File) || file.size <= 0) {
    throw new Error('請選擇 CSV 檔')
  }
  if (file.size > 2_000_000) throw new Error('檔案過大（上限約 2MB）')
  const name = (file.name || '').toLowerCase()
  if (name && !name.endsWith('.csv')) {
    throw new Error('請上傳 .csv（Excel 請另存為 CSV UTF-8）')
  }

  const { parseLedgerCsvText } = await import('@/lib/ledger-csv-import')
  const text = await file.text()
  const { rows, errors } = parseLedgerCsvText(text, { requireCategory: true })
  if (!rows.length && errors.length) {
    return { imported: 0, skipped: errors.length, errors }
  }

  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const multiCurrencyOn = await isModuleActive('multi-currency')
  const { resolveCompanyCurrencies, resolveEntryFx } = await import('@/lib/currency')
  const { normalizeFundPoolInput } = await import('@/lib/ledger-fund-pools')
  const { baseCurrency, allowed } = resolveCompanyCurrencies(company)
  const projectCodes = [
    ...new Set(rows.map((r) => r.projectCode).filter((c): c is string => Boolean(c))),
  ]
  const projects = projectCodes.length
    ? await prisma.project.findMany({
        where: { code: { in: projectCodes } },
        select: { id: true, code: true },
      })
    : []
  const projectByCode = new Map(projects.map((p) => [p.code, p.id]))

  let imported = 0
  const rowErrors = [...errors]
  const createdIds: string[] = []

  for (const row of rows) {
    try {
      const category = parseLedgerCategoryForType(row.category, row.type, company)
      let projectId: string | null = null
      if (row.projectCode) {
        projectId = projectByCode.get(row.projectCode) || null
        if (!projectId) {
          throw new Error(`找不到項目編號 ${row.projectCode}`)
        }
      }
      const fx = resolveEntryFx({
        multiCurrencyOn,
        rawCurrency: row.currency || baseCurrency,
        rawFxRate: row.fxRate,
        allowed,
        baseCurrency,
      })
      const fundPool = normalizeFundPoolInput(row.fundPool)
      const entry = await prisma.ledgerEntry.create({
        data: {
          type: row.type,
          date: row.date,
          amount: row.amount,
          currency: fx.currency,
          fxRate: fx.fxRate,
          amountBase: fx.amountBaseFor(row.amount),
          category,
          content: row.content,
          note: row.note,
          fundPool,
          projectId,
          reducesReceivable: false,
          isPayable: false,
          createdById: session.userId,
        },
      })
      createdIds.push(entry.id)
      imported++
    } catch (e) {
      rowErrors.push({
        lineNo: row.lineNo,
        message: e instanceof Error ? e.message : '寫入失敗',
      })
    }
  }

  if (createdIds.length) {
    await writeAudit({
      entityType: 'LedgerEntry',
      entityId: createdIds[0],
      projectId: null,
      action: 'CREATE',
      summary: `CSV 匯入公司帳目 ${imported} 筆`,
      actorId: session.userId,
    })
  }

  revalidateFinancePaths(null)
  return {
    imported,
    skipped: rowErrors.length,
    errors: rowErrors,
  }
}
