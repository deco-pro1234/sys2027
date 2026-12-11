'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCanCreateLedger, requireCapability, can } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'
import { formatMoney, roundMoney } from '@/lib/money'
import { parseLedgerCategoryForType } from '@/lib/ledger-categories'
import { normalizePaymentMethodInput } from '@/lib/ledger-payment-methods'
import { parseHkDateInput, requireHkDateInput } from '@/lib/hk-date-input'
import {
  createRecurringRule,
  postRecurringOccurrence,
  setRecurringRuleActive,
  skipRecurringOccurrence,
  snoozeRecurringOccurrence,
  type RecurringIntervalUnitValue,
} from '@/lib/ledger-recurring'
import { enqueueNotify, notifyFinanceStaff } from '@/lib/reminders/event-notify'
import { requireModule } from '@/lib/modules'

function revalidateRecurring(projectId?: string | null) {
  revalidatePath('/finance')
  if (projectId) revalidatePath(`/projects/${projectId}`)
}

export async function createLedgerRecurringRule(formData: FormData) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const typeRaw = String(formData.get('type') || '').trim().toUpperCase()
  if (typeRaw !== 'INCOME' && typeRaw !== 'EXPENSE') throw new Error('請選擇收入或支出')
  const type = typeRaw as 'INCOME' | 'EXPENSE'

  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const category = parseLedgerCategoryForType(formData.get('category'), type, company)
  const amount = roundMoney(Number(formData.get('amount')))
  const unitRaw = String(formData.get('intervalUnit') || 'MONTH').trim().toUpperCase()
  const allowedUnits: RecurringIntervalUnitValue[] = ['DAY', 'WEEK', 'MONTH', 'YEAR']
  if (!allowedUnits.includes(unitRaw as RecurringIntervalUnitValue)) {
    throw new Error('週期單位無效')
  }
  const intervalUnit = unitRaw as RecurringIntervalUnitValue
  const intervalCount = Math.max(1, Math.floor(Number(formData.get('intervalCount') || 1)))
  const startDate = requireHkDateInput(String(formData.get('startDate') || ''))
  const endDate = parseHkDateInput(String(formData.get('endDate') || ''))
  const linkProject = String(formData.get('linkProject') || '') === '1'
  const projectIdRaw = String(formData.get('projectId') || '').trim()
  let projectId: string | null = null
  if (linkProject) {
    if (!projectIdRaw) throw new Error('請選擇關聯項目')
    const p = await prisma.project.findUnique({
      where: { id: projectIdRaw },
      select: { id: true },
    })
    if (!p) throw new Error('項目不存在')
    projectId = p.id
  }

  const isPayable =
    type === 'EXPENSE' &&
    (formData.get('isPayable') === '1' ||
      formData.get('isPayable') === 'on' ||
      formData.get('isPayable') === 'true')

  const { resolveOptionalEntityId } = await import('@/lib/entities')
  const entityId = await resolveOptionalEntityId(formData.get('entityId'))

  const { isModuleActive } = await import('@/lib/modules')
  const multiCurrencyOn = await isModuleActive('multi-currency')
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

  const rule = await createRecurringRule({
    type,
    category,
    content: String(formData.get('content') || '').trim() || null,
    note: String(formData.get('note') || '').trim() || null,
    amount,
    currency: fx.currency,
    fxRate: fx.fxRate,
    fundPool,
    projectId,
    entityId,
    isPayable,
    paymentMethod: normalizePaymentMethodInput(formData.get('paymentMethod')),
    intervalUnit,
    intervalCount,
    startDate,
    endDate,
    remindDaysBefore: Math.max(0, Math.floor(Number(formData.get('remindDaysBefore') || 0))),
    createdById: session.userId,
  })

  await writeAudit({
    entityType: 'LedgerRecurringRule',
    entityId: rule.id,
    projectId,
    action: 'CREATE',
    summary: `新增重複${type === 'INCOME' ? '收入' : '支出'}：${category} ${fx.currency} ${amount.toFixed(2)}`,
    actorId: session.userId,
  })

  revalidateRecurring(projectId)
  return rule.id
}

export async function toggleLedgerRecurringRule(ruleId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const active = String(formData.get('active') || '') === '1'
  const rule = await prisma.ledgerRecurringRule.findUnique({ where: { id: ruleId } })
  if (!rule) throw new Error('規則不存在')

  const isOwner = rule.createdById === session.userId
  if (!isOwner && !can(session, 'manageFinance')) {
    throw new Error('只能停用自己建立的規則，或由財務／管理員操作')
  }

  await setRecurringRuleActive(ruleId, active)
  await writeAudit({
    entityType: 'LedgerRecurringRule',
    entityId: ruleId,
    projectId: rule.projectId,
    action: 'UPDATE',
    summary: active ? '啟用重複收支規則' : '暫停重複收支規則',
    actorId: session.userId,
  })
  revalidateRecurring(rule.projectId)
}

export async function confirmRecurringOccurrence(occurrenceId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const amountRaw = formData.get('amount')
  const amount =
    amountRaw !== null && String(amountRaw).trim() !== ''
      ? roundMoney(Number(amountRaw))
      : undefined
  const dateRaw = String(formData.get('date') || '').trim()
  const date = dateRaw ? requireHkDateInput(dateRaw) : undefined
  const contentRaw = formData.get('content')
  const noteRaw = formData.get('note')
  const paymentMethodRaw = formData.get('paymentMethod')
  const isPayableRaw = formData.get('isPayable')

  const result = await postRecurringOccurrence({
    occurrenceId,
    actorId: session.userId,
    amount,
    date,
    content: contentRaw !== null ? String(contentRaw) : undefined,
    note: noteRaw !== null ? String(noteRaw) : undefined,
    paymentMethod:
      paymentMethodRaw !== null
        ? normalizePaymentMethodInput(paymentMethodRaw)
        : undefined,
    isPayable:
      isPayableRaw !== null
        ? isPayableRaw === '1' || isPayableRaw === 'on' || isPayableRaw === 'true'
        : undefined,
  })

  const occMeta = await prisma.ledgerRecurringOccurrence.findUnique({
    where: { id: occurrenceId },
    include: { rule: { select: { currency: true } } },
  })
  const postCurrency = occMeta?.rule.currency || 'HKD'

  await writeAudit({
    entityType: 'LedgerEntry',
    entityId: result.ledgerEntryId,
    projectId: result.projectId,
    action: 'CREATE',
    summary: `重複收支確認入帳：${postCurrency} ${result.amount.toFixed(2)}`,
    actorId: session.userId,
    payload: { occurrenceId, recurring: true },
  })

  enqueueNotify(() =>
    notifyFinanceStaff({
      eventKey: `ledger:recurring-post:${result.ledgerEntryId}`,
      headline: `【重複${result.type === 'INCOME' ? '收入' : '支出'}入帳】${formatMoney(result.amount, postCurrency)}`,
      lines: ['由恆常／重複收支確認'],
      linkPath: result.projectId ? `/projects/${result.projectId}` : '/finance?tab=recurring',
      actorName: session.name,
      projectId: result.projectId,
    })
  )

  revalidateRecurring(result.projectId)
  return result.ledgerEntryId
}

export async function skipRecurringOccurrenceAction(
  occurrenceId: string,
  formData?: FormData
) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const reason = formData ? String(formData.get('reason') || '').trim() || null : null
  const occ = await prisma.ledgerRecurringOccurrence.findUnique({
    where: { id: occurrenceId },
    include: { rule: { select: { projectId: true, category: true } } },
  })
  if (!occ) throw new Error('待入帳項目不存在')

  await skipRecurringOccurrence({ occurrenceId, reason })
  await writeAudit({
    entityType: 'LedgerRecurringOccurrence',
    entityId: occurrenceId,
    projectId: occ.rule.projectId,
    action: 'UPDATE',
    summary: `跳過重複收支：${occ.rule.category}${reason ? `／${reason}` : ''}`,
    actorId: session.userId,
  })
  revalidateRecurring(occ.rule.projectId)
}

export async function snoozeRecurringOccurrenceAction(
  occurrenceId: string,
  formData: FormData
) {
  const session = await requireSession()
  await requireModule('finance')
  requireCanCreateLedger(session)

  const until = requireHkDateInput(String(formData.get('until') || ''))
  const occ = await prisma.ledgerRecurringOccurrence.findUnique({
    where: { id: occurrenceId },
    include: { rule: { select: { projectId: true } } },
  })
  if (!occ) throw new Error('待入帳項目不存在')

  await snoozeRecurringOccurrence({ occurrenceId, until })
  await writeAudit({
    entityType: 'LedgerRecurringOccurrence',
    entityId: occurrenceId,
    projectId: occ.rule.projectId,
    action: 'UPDATE',
    summary: `延後重複收支至 ${String(formData.get('until') || '')}`,
    actorId: session.userId,
  })
  revalidateRecurring(occ.rule.projectId)
}

/** manageFinance-only: delete inactive rule (and cascade occurrences). */
export async function deleteLedgerRecurringRule(ruleId: string) {
  const session = await requireSession()
  await requireModule('finance')
  requireCapability(session, 'manageFinance')

  const rule = await prisma.ledgerRecurringRule.findUnique({ where: { id: ruleId } })
  if (!rule) throw new Error('規則不存在')

  await prisma.ledgerRecurringRule.delete({ where: { id: ruleId } })
  await writeAudit({
    entityType: 'LedgerRecurringRule',
    entityId: ruleId,
    projectId: rule.projectId,
    action: 'DELETE',
    summary: `刪除重複收支規則：${rule.category}`,
    actorId: session.userId,
  })
  revalidateRecurring(rule.projectId)
}
