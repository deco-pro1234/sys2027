'use server'

import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'
import { formatHkd, roundMoney } from '@/lib/money'
import { enqueueNotify, notifyFinanceStaff } from '@/lib/reminders/event-notify'
import { applyCollectionAcrossProjects } from '@/lib/receivable-allocation'
import { recordPaymentForActor } from '@/lib/receivable-payments'
import { parseHkDateInput, requireHkDateInput } from '@/lib/hk-date-input'
import { displayCompanyName } from '@/lib/customer-ar'
import { requireModule } from '@/lib/modules'
import {
  revalidateCustomerArPaths,
  revalidateFinancePaths,
} from './finance-shared'

export async function updateReceivableDueDate(
  projectId: string,
  receivableId: string,
  dueDateRaw: string | null
) {
  const session = await requireSession()
  await requireModule('finance')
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
  await requireModule('finance')
  const amount = Number(formData.get('amount'))
  const currency = String(formData.get('currency') || '').trim() || null
  await recordPaymentForActor(session, {
    projectId,
    receivableId,
    amount,
    paidAt: String(formData.get('paidAt') || ''),
    method: String(formData.get('method') || '').trim() || null,
    note: String(formData.get('note') || '').trim() || null,
    currency,
    fxRate: String(formData.get('fxRate') || '').trim() || null,
    fundPool: String(formData.get('fundPool') || '').trim() || null,
  })

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { code: true, title: true },
  })
  const { formatMoney } = await import('@/lib/money')
  enqueueNotify(() =>
    notifyFinanceStaff({
      eventKey: `payment:${projectId}:${receivableId}:${Date.now()}`,
      headline: `【登記收款】${project?.code || projectId}`,
      lines: [
        project?.title || '',
        `金額 ${formatMoney(roundMoney(amount), currency || 'HKD')}`,
      ].filter(Boolean),
      linkPath: `/projects/${projectId}?tab=receivables`,
      actorName: session.name,
      projectId,
    })
  )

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
  await requireModule('finance')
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
  const payerEntityId = String(formData.get('payerEntityId') || '').trim() || null

  if (!payerCustomerId && !payerCompanyName && !payerEntityId) {
    throw new Error('請指定付款聯絡人、公司名稱或實體')
  }

  if (payerCustomerId) {
    const c = await prisma.customer.findUnique({
      where: { id: payerCustomerId },
      select: { id: true },
    })
    if (!c) throw new Error('聯絡人不存在')
  }
  if (payerEntityId) {
    await requireModule('entities')
    const entity = await prisma.entity.findFirst({
      where: { id: payerEntityId, status: 'ACTIVE' },
      select: { id: true },
    })
    if (!entity) throw new Error('實體不存在或已封存')
    const { listEntityArProjectIds } = await import('@/lib/entity-ar')
    const allowed = new Set(await listEntityArProjectIds(payerEntityId))
    const projectIdsEarly = formData
      .getAll('projectId')
      .map((v) => String(v || '').trim())
      .filter(Boolean)
    if (projectIdsEarly.some((id) => !allowed.has(id))) {
      throw new Error('所選項目不屬於此實體通訊錄聯絡人')
    }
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

  const { isModuleActive } = await import('@/lib/modules')
  const multiCurrencyOn = await isModuleActive('multi-currency')
  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const { resolveCompanyCurrencies, resolveEntryFx } = await import('@/lib/currency')
  const { normalizeFundPoolInput } = await import('@/lib/ledger-fund-pools')
  const { baseCurrency, allowed } = resolveCompanyCurrencies(company)
  const fx = resolveEntryFx({
    multiCurrencyOn,
    rawCurrency: formData.get('currency'),
    rawFxRate: formData.get('fxRate'),
    allowed,
    baseCurrency,
  })
  const fundPool = normalizeFundPoolInput(formData.get('fundPool'))

  const batchId = await prisma.$transaction(async (tx) => {
    const batch = await tx.paymentBatch.create({
      data: {
        amount,
        paidAt,
        method,
        note,
        payerCustomerId,
        payerCompanyName,
        payerEntityId,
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
      currency: fx.currency,
      fxRate: fx.fxRate,
      fundPool,
      entityId: payerEntityId,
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
      payerEntityId,
      projectIds,
      mode,
    },
  })

  enqueueNotify(() =>
    notifyFinanceStaff({
      eventKey: `payment-batch:${batchId}`,
      headline: `【整筆收款】${formatHkd(amount)}`,
      lines: [
        payerCompanyName || payerCustomerId || '客戶款',
        `${mode === 'manual' ? '人手' : 'FIFO'} 分拆 ${projectIds.length} 項目`,
      ],
      linkPath: payerEntityId ? `/entities/${payerEntityId}?tab=settle` : '/finance/accounts',
      actorName: session.name,
      projectId: projectIds[0] || null,
    })
  )

  revalidateCustomerArPaths({
    customerId: payerCustomerId,
    companyName: payerCompanyName,
    projectIds,
  })
  if (payerEntityId) revalidateFinancePaths(null, payerEntityId)

  return batchId
}

/**
 * Create a Ledger income/expense.
 * category required; projectId optional (empty = company overhead).
 */
