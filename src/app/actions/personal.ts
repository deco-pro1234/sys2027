'use server'

import { revalidatePath } from 'next/cache'
import { requireSession } from '@/lib/auth'
import { requireModule } from '@/lib/modules'
import { prisma } from '@/lib/prisma'
import { parseHkDateInput } from '@/lib/hk-date-input'
import { parseHkDatetimeLocal } from '@/lib/schedule'
import { canUsePersonalWorkspace } from '@/lib/roles'

async function requirePersonalUser() {
  const session = await requireSession()
  await requireModule('personal')
  if (!canUsePersonalWorkspace(session)) {
    throw new Error('未開放個人記事／私帳座位，請聯絡管理員於「用戶」設定勾選')
  }
  return session
}

function parseDueAt(formData: FormData): Date | null {
  const dueRaw = String(formData.get('dueAt') || '').trim()
  if (!dueRaw) return null
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(dueRaw)) {
    return parseHkDatetimeLocal(dueRaw.slice(0, 16))
  }
  return parseHkDateInput(dueRaw)
}

function parseRemindBefore(formData: FormData): number | null {
  const raw = String(formData.get('remindBeforeMinutes') || '').trim()
  if (!raw) return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.min(60 * 24 * 30, Math.round(n))
}

export async function createPersonalNote(formData: FormData) {
  const session = await requirePersonalUser()
  const title = String(formData.get('title') || '').trim()
  if (!title) throw new Error('請填寫標題')
  const body = String(formData.get('body') || '').trim() || null
  const dueAt = parseDueAt(formData)
  const remindBeforeMinutes = dueAt ? parseRemindBefore(formData) : null

  await prisma.personalNote.create({
    data: {
      userId: session.userId,
      title,
      body,
      dueAt,
      remindBeforeMinutes,
    },
  })
  revalidatePath('/personal')
}

export async function completePersonalNote(id: string) {
  const session = await requirePersonalUser()
  const row = await prisma.personalNote.findFirst({
    where: { id, userId: session.userId },
  })
  if (!row) throw new Error('找不到記事')
  await prisma.personalNote.update({
    where: { id },
    data: { completedAt: row.completedAt ? null : new Date() },
  })
  revalidatePath('/personal')
}

export async function updatePersonalNote(id: string, formData: FormData) {
  const session = await requirePersonalUser()
  const row = await prisma.personalNote.findFirst({
    where: { id, userId: session.userId },
  })
  if (!row) throw new Error('找不到記事')
  const title = String(formData.get('title') || '').trim()
  if (!title) throw new Error('請填寫標題')
  const body = String(formData.get('body') || '').trim() || null
  const dueAt = parseDueAt(formData)
  const remindBeforeMinutes = dueAt ? parseRemindBefore(formData) : null
  await prisma.personalNote.update({
    where: { id },
    data: {
      title,
      body,
      dueAt,
      remindBeforeMinutes,
      remindSentAt: null,
      dueRemindSentAt: null,
    },
  })
  revalidatePath('/personal')
}

export async function deletePersonalNote(id: string) {
  const session = await requirePersonalUser()
  await prisma.personalNote.deleteMany({ where: { id, userId: session.userId } })
  revalidatePath('/personal')
}

export async function updatePersonalDigestDays(formData: FormData) {
  const session = await requirePersonalUser()
  const raw = String(formData.get('personalDigestDays') || '7').trim()
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0 || n > 90) {
    throw new Error('匯報天數須為 0–90（0＝關閉每日匯報）')
  }
  await prisma.user.update({
    where: { id: session.userId },
    data: { personalDigestDays: Math.round(n) },
  })
  revalidatePath('/personal')
}

async function resolvePersonalFx(formData: FormData) {
  const { isModuleActive } = await import('@/lib/modules')
  const multiCurrencyOn = await isModuleActive('multi-currency')
  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const { resolveCompanyCurrencies, resolveEntryFx } = await import('@/lib/currency')
  const { baseCurrency, allowed } = resolveCompanyCurrencies(company)
  const fx = resolveEntryFx({
    multiCurrencyOn,
    rawCurrency: formData.get('currency'),
    rawFxRate: formData.get('fxRate'),
    allowed,
    baseCurrency,
  })
  return { fx, multiCurrencyOn, baseCurrency, allowed }
}

export async function createPersonalLedgerEntry(formData: FormData) {
  const session = await requirePersonalUser()
  const typeRaw = String(formData.get('type') || 'EXPENSE').toUpperCase()
  const type = typeRaw === 'INCOME' ? 'INCOME' : 'EXPENSE'
  const amount = Number(String(formData.get('amount') || '').replace(/,/g, ''))
  if (!(amount > 0)) throw new Error('請填寫金額')
  const category = String(formData.get('category') || '').trim() || null
  const note = String(formData.get('note') || '').trim() || null
  const { normalizeFundPoolInput } = await import('@/lib/ledger-fund-pools')
  const fundPool = normalizeFundPoolInput(formData.get('fundPool'))
  const dateRaw = String(formData.get('date') || '').trim()
  const date = dateRaw ? parseHkDateInput(dateRaw) : new Date()
  if (!date) throw new Error('日期無效')
  const { fx } = await resolvePersonalFx(formData)

  await prisma.personalLedgerEntry.create({
    data: {
      userId: session.userId,
      type,
      amount,
      currency: fx.currency,
      fxRate: fx.fxRate,
      amountBase: fx.amountBaseFor(amount),
      category,
      note,
      fundPool,
      date,
    },
  })
  revalidatePath('/personal')
}

export async function updatePersonalLedgerEntry(id: string, formData: FormData) {
  const session = await requirePersonalUser()
  const row = await prisma.personalLedgerEntry.findFirst({
    where: { id, userId: session.userId },
  })
  if (!row) throw new Error('找不到私帳')
  const typeRaw = String(formData.get('type') || 'EXPENSE').toUpperCase()
  const type = typeRaw === 'INCOME' ? 'INCOME' : 'EXPENSE'
  const amount = Number(String(formData.get('amount') || '').replace(/,/g, ''))
  if (!(amount > 0)) throw new Error('請填寫金額')
  const category = String(formData.get('category') || '').trim() || null
  const note = String(formData.get('note') || '').trim() || null
  const { normalizeFundPoolInput } = await import('@/lib/ledger-fund-pools')
  const fundPool = normalizeFundPoolInput(formData.get('fundPool'))
  const dateRaw = String(formData.get('date') || '').trim()
  const date = dateRaw ? parseHkDateInput(dateRaw) : null
  if (!date) throw new Error('日期無效')
  const { fx } = await resolvePersonalFx(formData)

  await prisma.personalLedgerEntry.update({
    where: { id },
    data: {
      type,
      amount,
      currency: fx.currency,
      fxRate: fx.fxRate,
      amountBase: fx.amountBaseFor(amount),
      category,
      note,
      fundPool,
      date,
    },
  })
  revalidatePath('/personal')
}

export async function deletePersonalLedgerEntry(id: string) {
  const session = await requirePersonalUser()
  await prisma.personalLedgerEntry.deleteMany({
    where: { id, userId: session.userId },
  })
  revalidatePath('/personal')
}

export async function importPersonalLedgerCsv(formData: FormData) {
  const session = await requirePersonalUser()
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
  const { rows, errors } = parseLedgerCsvText(text)
  if (!rows.length && errors.length) {
    return { imported: 0, skipped: errors.length, errors }
  }

  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const { isModuleActive } = await import('@/lib/modules')
  const multiCurrencyOn = await isModuleActive('multi-currency')
  const { resolveCompanyCurrencies, resolveEntryFx } = await import('@/lib/currency')
  const { normalizeFundPoolInput } = await import('@/lib/ledger-fund-pools')
  const { baseCurrency, allowed } = resolveCompanyCurrencies(company)

  let imported = 0
  const rowErrors = [...errors]
  for (const row of rows) {
    try {
      const fx = resolveEntryFx({
        multiCurrencyOn,
        rawCurrency: row.currency || baseCurrency,
        rawFxRate: row.fxRate,
        allowed,
        baseCurrency,
      })
      await prisma.personalLedgerEntry.create({
        data: {
          userId: session.userId,
          type: row.type,
          amount: row.amount,
          currency: fx.currency,
          fxRate: fx.fxRate,
          amountBase: fx.amountBaseFor(row.amount),
          category: row.category,
          note: row.note,
          fundPool: normalizeFundPoolInput(row.fundPool),
          date: row.date,
        },
      })
      imported++
    } catch (e) {
      rowErrors.push({
        lineNo: row.lineNo,
        message: e instanceof Error ? e.message : '寫入失敗',
      })
    }
  }

  revalidatePath('/personal')
  return {
    imported,
    skipped: rowErrors.length,
    errors: rowErrors,
  }
}
