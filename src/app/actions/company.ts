'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'
import { normalizeCategorySettingsInput } from '@/lib/ledger-categories'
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
  const clearLogo = formData.get('clearLogo') === '1'
  const clearWatermark = formData.get('clearWatermark') === '1'

  const workingDaysRaw = String(formData.get('paymentNoticeWorkingDays') || '').trim()
  const workingDays = workingDaysRaw
    ? Math.min(60, Math.max(1, Math.round(Number(workingDaysRaw)) || 7))
    : 7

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
    ledgerIncomeCategories: normalizeCategorySettingsInput(
      String(formData.get('ledgerIncomeCategories') || '')
    ),
    ledgerExpenseCategories: normalizeCategorySettingsInput(
      String(formData.get('ledgerExpenseCategories') || '')
    ),
  }

  if (clearLogo) data.logoDataUrl = null
  else if (logoDataUrl.startsWith('data:image/')) data.logoDataUrl = logoDataUrl

  if (clearWatermark) data.watermarkDataUrl = null
  else if (watermarkDataUrl.startsWith('data:image/')) data.watermarkDataUrl = watermarkDataUrl

  await prisma.companyProfile.update({ where: { id: 'default' }, data })

  await writeAudit({
    entityType: 'CompanyProfile',
    entityId: 'default',
    action: 'UPDATE',
    summary: '更新本公司資料',
    actorId: session.userId,
  })

  revalidatePath('/settings/company')
  revalidatePath('/quotes')
  revalidatePath('/projects')
  revalidatePath('/finance')
}

export async function getCompanyProfile() {
  return ensureCompany()
}
