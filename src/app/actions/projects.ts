'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { can, requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'
import { resolveOwnerId } from '@/lib/staff'

export async function addProjectUpdate(projectId: string, formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'updateProjectLog')

  const body = String(formData.get('body') || '').trim()
  if (!body) throw new Error('請輸入日誌內容')

  const project = await prisma.project.findUnique({ where: { id: projectId } })
  if (!project) throw new Error('項目不存在')

  const update = await prisma.projectUpdate.create({
    data: {
      projectId,
      authorId: session.userId,
      body,
    },
  })

  await writeAudit({
    entityType: 'ProjectUpdate',
    entityId: update.id,
    projectId,
    action: 'CREATE',
    summary: `項目日誌：${body.slice(0, 80)}`,
    actorId: session.userId,
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/projects')
}

/** Change project-stage owner; optionally mirror to linked order. */
export async function updateProjectOwner(projectId: string, formData: FormData) {
  const session = await requireSession()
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
