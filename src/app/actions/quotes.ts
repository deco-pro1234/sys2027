'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { QuoteStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { writeAudit } from '@/lib/audit'
import { roundMoney } from '@/lib/money'
import { nextOrderNumber, nextProjectCode, nextQuoteNumber } from '@/lib/ids'

export type QuoteLineInput = {
  description: string
  quantity: number
  unitPrice: number
}

function parseLines(raw: FormDataEntryValue | null): QuoteLineInput[] {
  if (!raw || typeof raw !== 'string') return []
  try {
    const parsed = JSON.parse(raw) as QuoteLineInput[]
    return parsed
      .map((line) => ({
        description: String(line.description || '').trim(),
        quantity: Number(line.quantity) || 0,
        unitPrice: Number(line.unitPrice) || 0,
      }))
      .filter((line) => line.description && line.quantity > 0)
  } catch {
    return []
  }
}

async function ensureCustomer(opts: {
  customerId?: string
  customerName?: string
  customerPhone?: string
}) {
  if (opts.customerId) {
    const existing = await prisma.customer.findUnique({ where: { id: opts.customerId } })
    if (existing) return existing.id
  }
  const name = opts.customerName?.trim()
  if (!name) return null
  const created = await prisma.customer.create({
    data: {
      name,
      phone: opts.customerPhone?.trim() || null,
    },
  })
  return created.id
}

export async function createQuote(formData: FormData) {
  const session = await requireSession()
  const title = String(formData.get('title') || '').trim()
  const notes = String(formData.get('notes') || '').trim()
  const lines = parseLines(formData.get('linesJson'))
  if (!title) throw new Error('請填寫報價標題')
  if (lines.length === 0) throw new Error('請至少新增一行明細')

  const customerId = await ensureCustomer({
    customerId: String(formData.get('customerId') || '') || undefined,
    customerName: String(formData.get('customerName') || ''),
    customerPhone: String(formData.get('customerPhone') || ''),
  })

  const number = await nextQuoteNumber()
  const quote = await prisma.quote.create({
    data: {
      number,
      title,
      notes: notes || null,
      status: 'DRAFT',
      customerId,
      createdById: session.userId,
      lines: {
        create: lines.map((line, index) => ({
          sortOrder: index + 1,
          description: line.description,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          amount: roundMoney(line.quantity * line.unitPrice),
        })),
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

  revalidatePath('/quotes')
  redirect(`/quotes/${quote.id}`)
}

export async function updateQuote(quoteId: string, formData: FormData) {
  const session = await requireSession()
  const existing = await prisma.quote.findUnique({ where: { id: quoteId } })
  if (!existing) throw new Error('報價不存在')
  if (existing.status !== 'DRAFT' && existing.status !== 'SENT') {
    throw new Error('此狀態不可編輯')
  }

  const title = String(formData.get('title') || '').trim()
  const notes = String(formData.get('notes') || '').trim()
  const lines = parseLines(formData.get('linesJson'))
  if (!title) throw new Error('請填寫報價標題')
  if (lines.length === 0) throw new Error('請至少新增一行明細')

  const customerId = await ensureCustomer({
    customerId: String(formData.get('customerId') || '') || undefined,
    customerName: String(formData.get('customerName') || ''),
    customerPhone: String(formData.get('customerPhone') || ''),
  })

  await prisma.$transaction(async (tx) => {
    await tx.quoteLine.deleteMany({ where: { quoteId } })
    await tx.quote.update({
      where: { id: quoteId },
      data: {
        title,
        notes: notes || null,
        customerId,
        lines: {
          create: lines.map((line, index) => ({
            sortOrder: index + 1,
            description: line.description,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            amount: roundMoney(line.quantity * line.unitPrice),
          })),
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

  revalidatePath('/quotes')
  revalidatePath(`/quotes/${quoteId}`)
}

/** Accept quote → create Order + Project (+ optional deposit receivable). */
export async function acceptQuote(quoteId: string, formData?: FormData) {
  const session = await requireSession()
  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    include: { lines: true, order: true },
  })
  if (!quote) throw new Error('報價不存在')
  if (quote.order) throw new Error('此報價已轉過訂單')
  if (!['DRAFT', 'SENT'].includes(quote.status)) throw new Error('此狀態不可接受')

  const depositPctRaw = formData ? Number(formData.get('depositPercent') || 30) : 30
  const depositPercent = Number.isFinite(depositPctRaw) ? Math.min(Math.max(depositPctRaw, 0), 100) : 30
  const total = roundMoney(quote.lines.reduce((sum, line) => sum + line.amount, 0))
  const depositAmount = roundMoney((total * depositPercent) / 100)
  const finalAmount = roundMoney(total - depositAmount)

  const orderNumber = await nextOrderNumber()
  const projectCode = await nextProjectCode()

  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        number: orderNumber,
        title: quote.title,
        status: 'ACTIVE',
        totalAmount: total,
        notes: quote.notes,
        quoteId: quote.id,
        customerId: quote.customerId,
      },
    })

    const project = await tx.project.create({
      data: {
        code: projectCode,
        title: quote.title,
        status: 'ACTIVE',
        customerId: quote.customerId,
        orderId: order.id,
        notes: `由報價 ${quote.number} 轉入`,
        members: {
          create: {
            userId: session.userId,
            roleLabel: 'owner',
          },
        },
      },
    })

    if (depositAmount > 0) {
      await tx.receivable.create({
        data: {
          projectId: project.id,
          kind: 'DEPOSIT',
          label: '訂金',
          amount: depositAmount,
          status: 'DUE',
          dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      })
    }
    if (finalAmount > 0) {
      await tx.receivable.create({
        data: {
          projectId: project.id,
          kind: 'FINAL',
          label: '尾數',
          amount: finalAmount,
          status: 'DUE',
        },
      })
    }

    await tx.quote.update({
      where: { id: quote.id },
      data: { status: 'ACCEPTED', acceptedAt: new Date() },
    })

    return { order, project }
  })

  await writeAudit({
    entityType: 'Quote',
    entityId: quote.id,
    action: 'ACCEPT',
    summary: `接受報價 ${quote.number} → 訂單 ${result.order.number}／項目 ${result.project.code}`,
    projectId: result.project.id,
    actorId: session.userId,
    payload: { orderId: result.order.id, projectId: result.project.id, total },
  })
  await writeAudit({
    entityType: 'Order',
    entityId: result.order.id,
    action: 'CREATE',
    summary: `建立訂單 ${result.order.number}`,
    projectId: result.project.id,
    actorId: session.userId,
  })
  await writeAudit({
    entityType: 'Project',
    entityId: result.project.id,
    action: 'CREATE',
    summary: `建立項目 ${result.project.code}`,
    projectId: result.project.id,
    actorId: session.userId,
  })

  revalidatePath('/quotes')
  revalidatePath('/projects')
  revalidatePath(`/quotes/${quoteId}`)
  redirect(`/projects/${result.project.id}`)
}
