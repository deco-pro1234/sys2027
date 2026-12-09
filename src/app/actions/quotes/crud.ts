'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { QuoteStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'
import { roundMoney } from '@/lib/money'
import { nextQuoteNumber } from '@/lib/ids'
import {
  assertInstallmentsComplete,
  normalizeInstallments,
} from '@/lib/installments'
import { resolveOwnerId } from '@/lib/staff'
import { enqueueNotify, notifyFinanceStaff } from '@/lib/reminders/event-notify'
import { requireModule } from '@/lib/modules'
import {
  QUOTE_STATUS_ZH,
  ensureCustomer,
  parseInstallments,
  parseLines,
  parseQuoteWorkDate,
} from './quotes-shared'

export async function createQuote(formData: FormData) {
  const session = await requireSession()
  await requireModule('quotes')
  requireCapability(session, 'manageQuotes')

  const title = String(formData.get('title') || '').trim()
  const notes = String(formData.get('notes') || '').trim()
  const terms = String(formData.get('terms') || '').trim()
  const paymentMethod = String(formData.get('paymentMethod') || '').trim()
  const workDate = parseQuoteWorkDate(formData.get('workDate'))
  const location = String(formData.get('location') || '').trim() || null
  const lines = parseLines(formData.get('linesJson'))
  if (!title) throw new Error('請填寫報價標題')
  if (lines.length === 0) throw new Error('請至少新增一行明細')

  const quoteTotal = roundMoney(
    lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
  )
  const installments = normalizeInstallments(parseInstallments(formData.get('installmentsJson')), quoteTotal)
  if (installments.length === 0) throw new Error('請至少設定一期付款')
  assertInstallmentsComplete(installments)

  const customerId = await ensureCustomer({
    customerId: String(formData.get('customerId') || '') || undefined,
    customerName: String(formData.get('customerName') || ''),
    customerPhone: String(formData.get('customerPhone') || ''),
    customerCompany: String(formData.get('customerCompany') || ''),
  })

  const ownerId = await resolveOwnerId(formData.get('ownerId'), session.userId)

  const number = await nextQuoteNumber()
  const quote = await prisma.quote.create({
    data: {
      number,
      title,
      notes: notes || null,
      terms: terms || null,
      paymentMethod: paymentMethod || null,
      workDate,
      location,
      status: 'DRAFT',
      customerId,
      createdById: session.userId,
      ownerId,
      lines: {
        create: lines.map((line, index) => ({
          sortOrder: index + 1,
          description: line.description,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          amount: roundMoney(line.quantity * line.unitPrice),
        })),
      },
      installments: {
        create: installments,
      },
    },
  })

  await writeAudit({
    entityType: 'Quote',
    entityId: quote.id,
    action: 'CREATE',
    summary: `建立報價 ${quote.number}`,
    actorId: session.userId,
  })

  enqueueNotify(() =>
    notifyFinanceStaff({
      eventKey: `quote:create:${quote.id}`,
      headline: `【新增報價】${quote.number} ${title}`,
      lines: [`合計約 ${quoteTotal.toFixed(2)}（詳見報價頁）`],
      linkPath: `/quotes/${quote.id}`,
      actorName: session.name,
    })
  )

  revalidatePath('/quotes')
  redirect(`/quotes/${quote.id}`)
}

export async function updateQuote(quoteId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('quotes')
  requireCapability(session, 'manageQuotes')

  const existing = await prisma.quote.findUnique({ where: { id: quoteId } })
  if (!existing) throw new Error('報價不存在')
  if (existing.status !== 'DRAFT' && existing.status !== 'SENT') {
    throw new Error('此狀態不可編輯')
  }

  const title = String(formData.get('title') || '').trim()
  const notes = String(formData.get('notes') || '').trim()
  const terms = String(formData.get('terms') || '').trim()
  const paymentMethod = String(formData.get('paymentMethod') || '').trim()
  const workDate = parseQuoteWorkDate(formData.get('workDate'))
  const location = String(formData.get('location') || '').trim() || null
  const lines = parseLines(formData.get('linesJson'))
  if (!title) throw new Error('請填寫報價標題')
  if (lines.length === 0) throw new Error('請至少新增一行明細')

  const quoteTotal = roundMoney(
    lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
  )
  const installments = normalizeInstallments(parseInstallments(formData.get('installmentsJson')), quoteTotal)
  if (installments.length === 0) throw new Error('請至少設定一期付款')
  assertInstallmentsComplete(installments)

  const customerId = await ensureCustomer({
    customerId: String(formData.get('customerId') || '') || undefined,
    customerName: String(formData.get('customerName') || ''),
    customerPhone: String(formData.get('customerPhone') || ''),
    customerCompany: String(formData.get('customerCompany') || ''),
  })
  const ownerId = await resolveOwnerId(
    formData.get('ownerId'),
    existing.ownerId || existing.createdById
  )

  await prisma.$transaction(async (tx) => {
    await tx.quoteLine.deleteMany({ where: { quoteId } })
    await tx.quoteInstallment.deleteMany({ where: { quoteId } })
    await tx.quote.update({
      where: { id: quoteId },
      data: {
        title,
        notes: notes || null,
        terms: terms || null,
        paymentMethod: paymentMethod || null,
        workDate,
        location,
        customerId,
        ownerId,
        lines: {
          create: lines.map((line, index) => ({
            sortOrder: index + 1,
            description: line.description,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            amount: roundMoney(line.quantity * line.unitPrice),
          })),
        },
        installments: {
          create: installments,
        },
      },
    })
  })

  await writeAudit({
    entityType: 'Quote',
    entityId: quoteId,
    action: 'UPDATE',
    summary: `更新報價 ${existing.number}`,
    actorId: session.userId,
  })

  revalidatePath('/quotes')
  revalidatePath(`/quotes/${quoteId}`)
  redirect(`/quotes/${quoteId}`)
}

export async function setQuoteStatus(quoteId: string, status: QuoteStatus) {
  const session = await requireSession()
  await requireModule('quotes')
  requireCapability(session, 'manageQuotes')
  const quote = await prisma.quote.findUnique({ where: { id: quoteId } })
  if (!quote) throw new Error('報價不存在')

  if (status === 'SENT' && quote.status !== 'DRAFT') throw new Error('只有草稿可標為已送出')
  if (status === 'VOID' && quote.status === 'ACCEPTED') throw new Error('已接受報價不可作廢')
  if (status === 'REJECTED' && !['DRAFT', 'SENT'].includes(quote.status)) {
    throw new Error('此狀態不可拒絕')
  }

  await prisma.quote.update({ where: { id: quoteId }, data: { status } })
  await writeAudit({
    entityType: 'Quote',
    entityId: quoteId,
    action: 'STATUS',
    summary: `報價 ${quote.number} → ${status}`,
    actorId: session.userId,
  })

  enqueueNotify(() =>
    notifyFinanceStaff({
      eventKey: `quote:status:${quoteId}:${status}`,
      headline: `【報價狀態】${quote.number} ${quote.title}`,
      lines: [
        `${QUOTE_STATUS_ZH[quote.status] || quote.status} → ${QUOTE_STATUS_ZH[status] || status}`,
        status === 'VOID' || status === 'REJECTED' ? '（作廢／拒絕）' : '',
      ].filter(Boolean),
      linkPath: `/quotes/${quoteId}`,
      actorName: session.name,
    })
  )

  revalidatePath('/quotes')
  revalidatePath(`/quotes/${quoteId}`)
}

/** Accept quote → create Order + Project + receivables from installments. */
/**
 * Accept quote → always create Order.
 * When `projects` module is on: one-step also create Project + receivables (+ optional schedule).
 * When off: stay at order confirmation; no AR / finance link until promote later.
 */
