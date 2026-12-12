'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'
import { normalizeCategorySettingsInput } from '@/lib/ledger-categories'
import { normalizeGroupJid } from '@/lib/whatsapp/group-jid'
import { upsertGroupTarget } from '@/lib/whatsapp/ops-routing'
import { trySyncRoutingToGateway } from '@/lib/whatsapp/targets'
import type { Prisma } from '@prisma/client'

async function ensureCompany() {
  return prisma.companyProfile.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default', companyName: '' },
  })
}

export async function saveCompanyProfile(formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'manageCompany')
  await ensureCompany()

  const logoDataUrl = String(formData.get('logoDataUrl') || '').trim()
  const watermarkDataUrl = String(formData.get('watermarkDataUrl') || '').trim()
  const signatureDataUrl = String(formData.get('signatureDataUrl') || '').trim()
  const clearLogo = formData.get('clearLogo') === '1'
  const clearWatermark = formData.get('clearWatermark') === '1'
  const clearSignature = formData.get('clearSignature') === '1'

  const workingDaysRaw = String(formData.get('paymentNoticeWorkingDays') || '').trim()
  const workingDays = workingDaysRaw
    ? Math.min(60, Math.max(1, Math.round(Number(workingDaysRaw)) || 7))
    : 7

  const existing = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const previousDefaultJid = existing?.whatsappDefaultGroupJid || null
  const rawDefaultJid = String(formData.get('whatsappDefaultGroupJid') || '').trim()
  const whatsappDefaultGroupJid = rawDefaultJid ? normalizeGroupJid(rawDefaultJid) : null

  const data: Prisma.CompanyProfileUpdateInput = {
    companyName: String(formData.get('companyName') || '').trim(),
    tagline: String(formData.get('tagline') || '').trim() || null,
    address: String(formData.get('address') || '').trim() || null,
    phone: String(formData.get('phone') || '').trim() || null,
    email: String(formData.get('email') || '').trim() || null,
    website: String(formData.get('website') || '').trim() || null,
    bankInfo: String(formData.get('bankInfo') || '').trim() || null,
    defaultTerms: String(formData.get('defaultTerms') || '').trim() || null,
    defaultChangeOrderTerms: String(formData.get('defaultChangeOrderTerms') || '').trim() || null,
    defaultPaymentNoticeTerms:
      String(formData.get('defaultPaymentNoticeTerms') || '').trim() || null,
    paymentNoticeWorkingDays: workingDays,
    footerText: String(formData.get('footerText') || '').trim() || null,
    whatsappDefaultGroupJid,
  }
  // Ledger category trees are edited only on Finance → 分類設置 (saveLedgerCategories).

  if (clearLogo) data.logoDataUrl = null
  else if (logoDataUrl.startsWith('data:image/')) data.logoDataUrl = logoDataUrl

  if (clearWatermark) data.watermarkDataUrl = null
  else if (watermarkDataUrl.startsWith('data:image/')) data.watermarkDataUrl = watermarkDataUrl

  if (clearSignature) data.signatureDataUrl = null
  else if (signatureDataUrl.startsWith('data:image/')) data.signatureDataUrl = signatureDataUrl

  await prisma.companyProfile.update({ where: { id: 'default' }, data })

  await upsertGroupTarget({
    jid: whatsappDefaultGroupJid,
    previousJid: previousDefaultJid,
    label: '大眾群組',
  })
  await trySyncRoutingToGateway()

  await writeAudit({
    entityType: 'CompanyProfile',
    entityId: 'default',
    action: 'UPDATE',
    summary: '更新本公司資料',
    actorId: session.userId,
  })

  revalidatePath('/settings/company')
  revalidatePath('/settings/whatsapp')
  revalidatePath('/quotes')
  revalidatePath('/projects')
  revalidatePath('/finance')
}

/** Finance-level: edit Ledger income/expense category lists only. */
export async function saveLedgerCategories(formData: FormData) {
  const session = await requireSession()
  const { requireModule } = await import('@/lib/modules')
  await requireModule('finance')
  requireCapability(session, 'manageFinance')
  await ensureCompany()

  const income = normalizeCategorySettingsInput(
    String(formData.get('ledgerIncomeCategories') || '')
  )
  const expense = normalizeCategorySettingsInput(
    String(formData.get('ledgerExpenseCategories') || '')
  )
  if (!income) throw new Error('請至少保留一個收入分類')
  if (!expense) throw new Error('請至少保留一個支出分類')

  await prisma.companyProfile.update({
    where: { id: 'default' },
    data: {
      ledgerIncomeCategories: income,
      ledgerExpenseCategories: expense,
    },
  })

  await writeAudit({
    entityType: 'CompanyProfile',
    entityId: 'default',
    action: 'UPDATE',
    summary: '更新 Ledger 收入／支出分類',
    actorId: session.userId,
  })

  revalidatePath('/finance')
  revalidatePath('/settings/company')
  revalidatePath('/projects')
}

/** Finance-level: editable payment-method option list (shared by ledger / collections). */
export async function saveLedgerPaymentMethods(formData: FormData) {
  const session = await requireSession()
  const { requireModule } = await import('@/lib/modules')
  await requireModule('finance')
  requireCapability(session, 'manageFinance')
  await ensureCompany()

  const {
    parsePaymentMethodList,
    serializePaymentMethodList,
    DEFAULT_LEDGER_PAYMENT_METHODS,
  } = await import('@/lib/ledger-payment-methods')

  const parsed = parsePaymentMethodList(String(formData.get('ledgerPaymentMethods') || ''))
  const list = parsed.length > 0 ? parsed : [...DEFAULT_LEDGER_PAYMENT_METHODS]

  await prisma.companyProfile.update({
    where: { id: 'default' },
    data: { ledgerPaymentMethods: serializePaymentMethodList(list) },
  })

  await writeAudit({
    entityType: 'CompanyProfile',
    entityId: 'default',
    action: 'UPDATE',
    summary: `更新付款方式選單（${list.length} 項）`,
    actorId: session.userId,
  })

  revalidatePath('/finance')
  revalidatePath('/projects')
}

/** Fund-pool option list (cash source — distinct from payment method). */
export async function saveLedgerFundPools(formData: FormData) {
  const session = await requireSession()
  const { requireModule } = await import('@/lib/modules')
  await requireModule('finance')
  requireCapability(session, 'manageFinance')
  await ensureCompany()

  const {
    parseFundPoolList,
    serializeFundPoolList,
    DEFAULT_LEDGER_FUND_POOLS,
  } = await import('@/lib/ledger-fund-pools')

  const parsed = parseFundPoolList(String(formData.get('ledgerFundPools') || ''))
  const list = parsed.length > 0 ? parsed : [...DEFAULT_LEDGER_FUND_POOLS]

  await prisma.companyProfile.update({
    where: { id: 'default' },
    data: { ledgerFundPools: serializeFundPoolList(list) },
  })

  await writeAudit({
    entityType: 'CompanyProfile',
    entityId: 'default',
    action: 'UPDATE',
    summary: `更新資金池選單（${list.length} 項）`,
    actorId: session.userId,
  })

  revalidatePath('/finance')
  revalidatePath('/projects')
  revalidatePath('/personal')
}

/** Base + allowed currencies (requires multi-currency module to use non-HKD on write). */
export async function saveLedgerCurrencySettings(formData: FormData) {
  const session = await requireSession()
  const { requireModule } = await import('@/lib/modules')
  await requireModule('finance')
  await requireModule('multi-currency')
  requireCapability(session, 'manageFinance')
  await ensureCompany()

  const {
    normalizeCurrencyCode,
    parseAllowedCurrencies,
    serializeAllowedCurrencies,
    DEFAULT_BASE_CURRENCY,
  } = await import('@/lib/currency')

  const baseCurrency = normalizeCurrencyCode(
    formData.get('baseCurrency') || DEFAULT_BASE_CURRENCY
  )
  let allowed = parseAllowedCurrencies(
    String(formData.get('ledgerAllowedCurrencies') || '')
  )
  if (!allowed.includes(baseCurrency)) allowed = [baseCurrency, ...allowed]

  await prisma.companyProfile.update({
    where: { id: 'default' },
    data: {
      baseCurrency,
      ledgerAllowedCurrencies: serializeAllowedCurrencies(allowed),
    },
  })

  await writeAudit({
    entityType: 'CompanyProfile',
    entityId: 'default',
    action: 'UPDATE',
    summary: `更新多幣設定（本位 ${baseCurrency}；允許 ${allowed.length}）`,
    actorId: session.userId,
  })

  revalidatePath('/finance')
  revalidatePath('/projects')
  revalidatePath('/personal')
}

export async function getCompanyProfile() {
  return ensureCompany()
}
