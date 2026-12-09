'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { QuoteStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'
import { roundMoney } from '@/lib/money'
import { nextOrderNumber, nextProjectCode } from '@/lib/ids'
import {
  assertInstallmentsComplete,
  normalizeInstallments,
} from '@/lib/installments'
import { resolveOwnerId } from '@/lib/staff'
import { enqueueNotify, notifyFinanceStaff } from '@/lib/reminders/event-notify'
import { isModuleActive, requireModule } from '@/lib/modules'
import {
  QUOTE_STATUS_ZH,
  parseInstallments,
  receivableKindFromLabel,
} from './quotes-shared'

export async function acceptQuote(quoteId: string, formData?: FormData) {
  const session = await requireSession()
  await requireModule('quotes')
  requireCapability(session, 'acceptQuotes')

  const projectsOn = await isModuleActive('projects')
  /** Default one-step open project when projects module is entitled. */
  const openProject = projectsOn

  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    include: {
      lines: true,
      installments: { orderBy: { sortOrder: 'asc' } },
      order: true,
      owner: { select: { id: true, name: true } },
    },
  })
  if (!quote) throw new Error('報價不存在')
  if (quote.order) throw new Error('此報價已轉過訂單')
  if (!['DRAFT', 'SENT'].includes(quote.status)) throw new Error('此狀態不可接受')

  const total = roundMoney(quote.lines.reduce((sum, line) => sum + line.amount, 0))
  const installments =
    quote.installments.length > 0
      ? quote.installments
      : [
          { sortOrder: 1, label: '訂金', percent: 30, amount: roundMoney(total * 0.3) },
          { sortOrder: 2, label: '尾數', percent: 70, amount: roundMoney(total * 0.7) },
        ]
  if (quote.installments.length > 0) {
    assertInstallmentsComplete(installments)
  }

  const ownerId = await resolveOwnerId(
    formData?.get('ownerId'),
    quote.ownerId || quote.createdById || session.userId
  )
  const ownerUser = await prisma.user.findUnique({
    where: { id: ownerId },
    select: { id: true, name: true },
  })

  const orderNumber = await nextOrderNumber()
  const projectCode = openProject ? await nextProjectCode() : null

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
        ownerId,
      },
    })

    let project: { id: string; code: string } | null = null
    let scheduleSeeded = 0

    if (openProject && projectCode) {
      const created = await tx.project.create({
        data: {
          code: projectCode,
          title: quote.title,
          status: 'ACTIVE',
          customerId: quote.customerId,
          orderId: order.id,
          ownerId,
          notes: `由報價 ${quote.number} 轉入`,
          members: {
            create: {
              userId: ownerId,
              roleLabel: 'owner',
            },
          },
        },
      })
      project = { id: created.id, code: created.code }

      if (session.userId !== ownerId) {
        await tx.projectMember.upsert({
          where: { projectId_userId: { projectId: project.id, userId: session.userId } },
          update: {},
          create: { projectId: project.id, userId: session.userId, roleLabel: 'member' },
        })
      }

      const acceptNow = Date.now()
      for (let i = 0; i < installments.length; i++) {
        const item = installments[i]
        if (item.amount <= 0) continue
        const offsetDays = 7 + i * 30
        await tx.receivable.create({
          data: {
            projectId: project.id,
            kind: receivableKindFromLabel(item.label, i, installments.length),
            label: `${item.label}（${item.percent}%）`,
            amount: roundMoney(item.amount),
            status: 'DUE',
            dueDate: new Date(acceptNow + offsetDays * 24 * 60 * 60 * 1000),
          },
        })
      }

      if (quote.workDate) {
        await tx.scheduleItem.create({
          data: {
            projectId: project.id,
            kind: 'SET',
            title: quote.title.slice(0, 200),
            location: quote.location,
            startsAt: quote.workDate,
            endsAt: null,
            allDay: true,
            notes: [`由報價 ${quote.number} 帶入`, quote.notes?.trim() || null]
              .filter(Boolean)
              .join('\n')
              .slice(0, 1000),
            sortOrder: 1,
          },
        })
        scheduleSeeded = 1
      }
    }

    await tx.quote.update({
      where: { id: quote.id },
      data: { status: 'ACCEPTED', acceptedAt: new Date() },
    })

    return { order, project, scheduleSeeded }
  })

  await writeAudit({
    entityType: 'Quote',
    entityId: quote.id,
    action: 'ACCEPT',
    summary: result.project
      ? `接受報價 ${quote.number} → 訂單 ${result.order.number}／項目 ${result.project.code}（負責人 ${ownerUser?.name || ownerId}）`
      : `接受報價 ${quote.number} → 訂單 ${result.order.number}（僅確認；未開項目板塊）（負責人 ${ownerUser?.name || ownerId}）`,
    projectId: result.project?.id,
    actorId: session.userId,
    payload: {
      orderId: result.order.id,
      projectId: result.project?.id ?? null,
      total,
      ownerId,
      quoteOwnerId: quote.ownerId,
      openProject,
    },
  })
  await writeAudit({
    entityType: 'Order',
    entityId: result.order.id,
    action: 'CREATE',
    summary: `建立訂單 ${result.order.number}`,
    projectId: result.project?.id,
    actorId: session.userId,
  })
  if (result.project) {
    await writeAudit({
      entityType: 'Project',
      entityId: result.project.id,
      action: 'CREATE',
      summary: `建立項目 ${result.project.code}`,
      projectId: result.project.id,
      actorId: session.userId,
    })
  }

  enqueueNotify(() =>
    notifyFinanceStaff({
      eventKey: `quote:accept:${quote.id}`,
      headline: `【報價確認】${quote.number} → 已接受`,
      lines: [
        result.project
          ? `訂單 ${result.order.number}／項目 ${result.project.code}`
          : `訂單 ${result.order.number}（尚未開項目；未產生應收）`,
        `合計 ${total.toFixed(2)} · 負責人 ${ownerUser?.name || ownerId}`,
        result.scheduleSeeded
          ? `已由報價施工日期寫入 ${result.scheduleSeeded} 筆工作排程`
          : '',
      ].filter(Boolean),
      linkPath: result.project
        ? `/projects/${result.project.id}`
        : `/quotes/${quoteId}`,
      actorName: session.name,
      projectId: result.project?.id,
    })
  )

  revalidatePath('/quotes')
  revalidatePath('/projects')
  revalidatePath(`/quotes/${quoteId}`)
  if (result.project) {
    redirect(`/projects/${result.project.id}`)
  }
  redirect(`/quotes/${quoteId}?accepted=order`)
}

/** Promote an accepted order (no project yet) into a project + receivables. */
export async function promoteOrderToProject(orderId: string, formData?: FormData) {
  const session = await requireSession()
  await requireModule('projects')
  requireCapability(session, 'acceptQuotes')

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      project: true,
      quote: {
        include: {
          installments: { orderBy: { sortOrder: 'asc' } },
          lines: true,
        },
      },
    },
  })
  if (!order) throw new Error('訂單不存在')
  if (order.project) throw new Error('此訂單已有項目')

  const ownerId = await resolveOwnerId(
    formData?.get('ownerId'),
    order.ownerId || order.quote?.ownerId || session.userId
  )
  const total =
    order.totalAmount > 0
      ? roundMoney(order.totalAmount)
      : roundMoney((order.quote?.lines || []).reduce((s, l) => s + l.amount, 0))

  const installments =
    order.quote && order.quote.installments.length > 0
      ? order.quote.installments
      : [
          { sortOrder: 1, label: '訂金', percent: 30, amount: roundMoney(total * 0.3) },
          { sortOrder: 2, label: '尾數', percent: 70, amount: roundMoney(total * 0.7) },
        ]

  const projectCode = await nextProjectCode()
  const quoteNumber = order.quote?.number

  const project = await prisma.$transaction(async (tx) => {
    const created = await tx.project.create({
      data: {
        code: projectCode,
        title: order.title,
        status: 'ACTIVE',
        customerId: order.customerId,
        orderId: order.id,
        ownerId,
        notes: quoteNumber ? `由報價 ${quoteNumber}／訂單 ${order.number} 晉升` : `由訂單 ${order.number} 晉升`,
        members: {
          create: { userId: ownerId, roleLabel: 'owner' },
        },
      },
    })
    if (session.userId !== ownerId) {
      await tx.projectMember.upsert({
        where: { projectId_userId: { projectId: created.id, userId: session.userId } },
        update: {},
        create: { projectId: created.id, userId: session.userId, roleLabel: 'member' },
      })
    }

    const now = Date.now()
    for (let i = 0; i < installments.length; i++) {
      const item = installments[i]
      if (item.amount <= 0) continue
      await tx.receivable.create({
        data: {
          projectId: created.id,
          kind: receivableKindFromLabel(item.label, i, installments.length),
          label: `${item.label}（${item.percent}%）`,
          amount: roundMoney(item.amount),
          status: 'DUE',
          dueDate: new Date(now + (7 + i * 30) * 24 * 60 * 60 * 1000),
        },
      })
    }

    if (order.quote?.workDate) {
      await tx.scheduleItem.create({
        data: {
          projectId: created.id,
          kind: 'SET',
          title: order.title.slice(0, 200),
          location: order.quote.location,
          startsAt: order.quote.workDate,
          endsAt: null,
          allDay: true,
          notes: quoteNumber
            ? `由報價 ${quoteNumber} 帶入`
            : `由訂單 ${order.number} 帶入`,
          sortOrder: 1,
        },
      })
    }

    return created
  })

  await writeAudit({
    entityType: 'Project',
    entityId: project.id,
    action: 'CREATE',
    summary: `訂單 ${order.number} 晉升為項目 ${project.code}`,
    projectId: project.id,
    actorId: session.userId,
  })

  revalidatePath('/quotes')
  revalidatePath('/projects')
  if (order.quoteId) revalidatePath(`/quotes/${order.quoteId}`)
  redirect(`/projects/${project.id}`)
}
