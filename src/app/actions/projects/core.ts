'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { can, requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'
import { companyNameKey } from '@/lib/customer-ar'
import { nextProjectCode } from '@/lib/ids'
import { resolveOwnerId } from '@/lib/staff'
import { PROJECT_STATUS_LABELS } from '@/lib/project-status'
import { addProjectUpdateForActor } from '@/lib/project-updates'
import { normalizeGroupJid } from '@/lib/whatsapp/group-jid'
import { upsertGroupTarget } from '@/lib/whatsapp/ops-routing'
import { trySyncRoutingToGateway } from '@/lib/whatsapp/targets'
import {
  enqueueNotify,
  notifyFinanceStaff,
  notifyProjectOpsGroup,
} from '@/lib/reminders/event-notify'
import { requireModule } from '@/lib/modules'
import { parseProjectStatus } from './projects-shared'

/** Create a project without a quote/order (projects module standalone). */
export async function createProject(formData: FormData) {
  const session = await requireSession()
  await requireModule('projects')
  requireCapability(session, 'manageQuotes')

  const title = String(formData.get('title') || '').trim()
  if (!title) throw new Error('請填寫項目名稱')
  const notes = String(formData.get('notes') || '').trim() || null
  const customerIdRaw = String(formData.get('customerId') || '').trim()
  const customerId = customerIdRaw || null
  if (customerId) {
    const c = await prisma.customer.findUnique({ where: { id: customerId }, select: { id: true } })
    if (!c) throw new Error('聯絡人不存在')
  }

  const ownerId = await resolveOwnerId(formData.get('ownerId'), session.userId)
  const code = await nextProjectCode()

  const project = await prisma.project.create({
    data: {
      code,
      title,
      status: 'ACTIVE',
      customerId,
      ownerId,
      notes,
      members: {
        create: { userId: ownerId, roleLabel: 'owner' },
      },
    },
  })

  if (session.userId !== ownerId) {
    await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: project.id, userId: session.userId } },
      update: {},
      create: { projectId: project.id, userId: session.userId, roleLabel: 'member' },
    })
  }

  await writeAudit({
    entityType: 'Project',
    entityId: project.id,
    action: 'CREATE',
    summary: `建立項目 ${project.code}（獨立，無報價）`,
    projectId: project.id,
    actorId: session.userId,
  })

  revalidatePath('/projects')
  return project.id
}

export async function addProjectUpdate(projectId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('projects')
  await addProjectUpdateForActor(session, {
    projectId,
    body: String(formData.get('body') || ''),
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/projects')
}

/** Bind / clear project WhatsApp group for ops reminders. */
export async function updateProjectWhatsAppGroup(projectId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('projects')
  if (!can(session, 'manageQuotes') && !can(session, 'viewFinance') && !can(session, 'manageWhatsApp')) {
    throw new Error('權限不足')
  }

  const project = await prisma.project.findUnique({ where: { id: projectId } })
  if (!project) throw new Error('項目不存在')

  const previous = project.whatsappGroupJid
  const raw = String(formData.get('whatsappGroupJid') || '').trim()
  const jid = raw ? normalizeGroupJid(raw) : null

  await prisma.project.update({
    where: { id: projectId },
    data: { whatsappGroupJid: jid },
  })

  await upsertGroupTarget({
    jid,
    previousJid: previous,
    label: `項目 ${project.code}`,
  })
  await trySyncRoutingToGateway()

  await writeAudit({
    entityType: 'Project',
    entityId: projectId,
    projectId,
    action: 'UPDATE',
    summary: jid ? `設定 WhatsApp 群組 ${jid}` : '清除項目 WhatsApp 群組',
    actorId: session.userId,
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/settings/whatsapp')
}

/** Change project-stage owner; optionally mirror to linked order. */
export async function updateProjectOwner(projectId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('projects')
  // Ops leads can reassign; UPDATER cannot.
  if (!can(session, 'manageQuotes') && !can(session, 'viewFinance')) {
    throw new Error('權限不足')
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { order: true, owner: { select: { name: true } } },
  })
  if (!project) throw new Error('項目不存在')

  const ownerId = await resolveOwnerId(formData.get('ownerId'), project.ownerId || session.userId)
  const owner = await prisma.user.findUnique({
    where: { id: ownerId },
    select: { id: true, name: true },
  })
  if (!owner) throw new Error('負責人無效')

  await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: projectId }, data: { ownerId } })
    if (project.orderId) {
      await tx.order.update({ where: { id: project.orderId }, data: { ownerId } })
    }
    await tx.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: ownerId } },
      update: { roleLabel: 'owner' },
      create: { projectId, userId: ownerId, roleLabel: 'owner' },
    })
  })

  await writeAudit({
    entityType: 'Project',
    entityId: projectId,
    projectId,
    action: 'OWNER',
    summary: `項目負責人 → ${owner.name}`,
    actorId: session.userId,
    payload: { ownerId, previousOwnerId: project.ownerId },
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/projects')
}

function contactLabel(c: { name: string; companyName: string | null } | null) {
  if (!c) return '未指定'
  return [c.companyName, c.name].filter(Boolean).join(' · ') || c.name
}

/**
 * Reassign (or clear) the project 聯絡人. In-progress and archived projects may change.
 * Also updates linked Order.customerId. Quote.customerId stays as the issued snapshot.
 * AR lookup groups by Project.customerId, so old/new contact and company pages must refresh.
 */
export async function updateProjectCustomer(projectId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('projects')
  if (!can(session, 'manageQuotes') && !can(session, 'viewFinance')) {
    throw new Error('權限不足')
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      customer: { select: { id: true, name: true, companyName: true } },
    },
  })
  if (!project) throw new Error('項目不存在')

  const customerIdRaw = String(formData.get('customerId') || '').trim()
  const customerId = customerIdRaw || null
  let next: { id: string; name: string; companyName: string | null } | null = null
  if (customerId) {
    next = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, name: true, companyName: true },
    })
    if (!next) throw new Error('聯絡人不存在')
  }

  if ((project.customerId || null) === customerId) return

  await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: projectId }, data: { customerId } })
    if (project.orderId) {
      await tx.order.update({ where: { id: project.orderId }, data: { customerId } })
    }
  })

  await writeAudit({
    entityType: 'Project',
    entityId: projectId,
    projectId,
    action: 'UPDATE',
    summary: `項目聯絡人 ${contactLabel(project.customer)} → ${contactLabel(next)}`,
    actorId: session.userId,
    payload: { customerId, previousCustomerId: project.customerId },
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/projects')
  revalidatePath('/finance/accounts')
  if (project.customerId) {
    revalidatePath(`/finance/accounts/contact/${project.customerId}`)
  }
  if (customerId) {
    revalidatePath(`/finance/accounts/contact/${customerId}`)
  }
  const prevKey = companyNameKey(project.customer?.companyName)
  const nextKey = companyNameKey(next?.companyName)
  if (prevKey) revalidatePath(`/finance/accounts/company/${prevKey}`)
  if (nextKey && nextKey !== prevKey) {
    revalidatePath(`/finance/accounts/company/${nextKey}`)
  }
}

/**
 * Soft archive / lifecycle — never hard-delete projects.
 * ADMIN／FINANCE only. COMPLETED／CANCELLED leave the default「進行中」列表.
 */
export async function updateProjectStatus(projectId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('projects')
  if (!can(session, 'viewFinance') && !can(session, 'manageUsers')) {
    throw new Error('權限不足（需財務員／管理員變更項目狀態）')
  }

  const status = parseProjectStatus(formData.get('status'))
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { order: { select: { id: true, status: true } } },
  })
  if (!project) throw new Error('項目不存在')
  if (project.status === status) return

  await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: projectId },
      data: {
        status,
        ...(status === 'COMPLETED' && !project.endDate ? { endDate: new Date() } : {}),
      },
    })
    if (project.orderId) {
      const orderStatus =
        status === 'COMPLETED' ? 'COMPLETED' : status === 'CANCELLED' ? 'CANCELLED' : 'ACTIVE'
      await tx.order.update({
        where: { id: project.orderId },
        data: { status: orderStatus },
      })
    }
  })

  await writeAudit({
    entityType: 'Project',
    entityId: projectId,
    projectId,
    action: 'STATUS',
    summary: `項目狀態 ${PROJECT_STATUS_LABELS[project.status]} → ${PROJECT_STATUS_LABELS[status]}`,
    actorId: session.userId,
    payload: { from: project.status, to: status },
  })

  enqueueNotify(() =>
    notifyFinanceStaff({
      eventKey: `project:status:${projectId}:${status}`,
      headline: `【項目狀態】${project.code} ${project.title}`,
      lines: [
        `${PROJECT_STATUS_LABELS[project.status]} → ${PROJECT_STATUS_LABELS[status]}`,
        status === 'COMPLETED' || status === 'CANCELLED' ? '（封存／離開進行中列表）' : '',
      ].filter(Boolean),
      linkPath: `/projects/${projectId}`,
      actorName: session.name,
      projectId,
    })
  )

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/projects')
}

