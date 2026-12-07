'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { can, requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'
import { resolveOwnerId } from '@/lib/staff'
import { parseHkDatetimeLocal, scheduleKindLabel, SCHEDULE_KINDS } from '@/lib/schedule'

function readScheduleForm(formData: FormData) {
  const kindRaw = String(formData.get('kind') || 'OTHER').trim().toUpperCase()
  const kind = SCHEDULE_KINDS.some((k) => k.value === kindRaw) ? kindRaw : 'OTHER'
  const title = String(formData.get('title') || '').trim()
  const location = String(formData.get('location') || '').trim() || null
  const notes = String(formData.get('notes') || '').trim() || null
  const startsAt = parseHkDatetimeLocal(String(formData.get('startsAt') || ''))
  const endsRaw = String(formData.get('endsAt') || '').trim()
  const endsAt = endsRaw ? parseHkDatetimeLocal(endsRaw) : null
  if (endsAt && endsAt.getTime() < startsAt.getTime()) {
    throw new Error('結束時間不可早於開始時間')
  }
  if (!title) throw new Error('請填寫工作名稱／內容標題')
  return { kind, title, location, notes, startsAt, endsAt }
}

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

export async function addProjectScheduleItem(projectId: string, formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'updateProjectLog')

  const project = await prisma.project.findUnique({ where: { id: projectId } })
  if (!project) throw new Error('項目不存在')

  const data = readScheduleForm(formData)
  const maxSort = await prisma.scheduleItem.aggregate({
    where: { projectId },
    _max: { sortOrder: true },
  })

  const item = await prisma.scheduleItem.create({
    data: {
      projectId,
      kind: data.kind,
      title: data.title,
      location: data.location,
      notes: data.notes,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
      sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
    },
  })

  await writeAudit({
    entityType: 'ScheduleItem',
    entityId: item.id,
    projectId,
    action: 'CREATE',
    summary: `新增工作：${scheduleKindLabel(data.kind)} · ${data.title}`,
    actorId: session.userId,
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/schedule')
}

export async function updateProjectScheduleItem(
  projectId: string,
  itemId: string,
  formData: FormData
) {
  const session = await requireSession()
  requireCapability(session, 'updateProjectLog')

  const existing = await prisma.scheduleItem.findFirst({
    where: { id: itemId, projectId },
  })
  if (!existing) throw new Error('工作項目不存在')

  const data = readScheduleForm(formData)
  await prisma.scheduleItem.update({
    where: { id: itemId },
    data: {
      kind: data.kind,
      title: data.title,
      location: data.location,
      notes: data.notes,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
    },
  })

  await writeAudit({
    entityType: 'ScheduleItem',
    entityId: itemId,
    projectId,
    action: 'UPDATE',
    summary: `更新工作：${scheduleKindLabel(data.kind)} · ${data.title}`,
    actorId: session.userId,
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/schedule')
}

export async function toggleProjectScheduleComplete(projectId: string, itemId: string) {
  const session = await requireSession()
  requireCapability(session, 'updateProjectLog')

  const existing = await prisma.scheduleItem.findFirst({
    where: { id: itemId, projectId },
  })
  if (!existing) throw new Error('工作項目不存在')

  const completedAt = existing.completedAt ? null : new Date()
  await prisma.scheduleItem.update({
    where: { id: itemId },
    data: { completedAt },
  })

  await writeAudit({
    entityType: 'ScheduleItem',
    entityId: itemId,
    projectId,
    action: completedAt ? 'COMPLETE' : 'REOPEN',
    summary: `${completedAt ? '完成' : '重開'}工作：${existing.title}`,
    actorId: session.userId,
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/schedule')
}

export async function deleteProjectScheduleItem(projectId: string, itemId: string) {
  const session = await requireSession()
  requireCapability(session, 'updateProjectLog')

  const existing = await prisma.scheduleItem.findFirst({
    where: { id: itemId, projectId },
  })
  if (!existing) throw new Error('工作項目不存在')

  await prisma.scheduleItem.delete({ where: { id: itemId } })

  await writeAudit({
    entityType: 'ScheduleItem',
    entityId: itemId,
    projectId,
    action: 'DELETE',
    summary: `刪除工作：${existing.title}`,
    actorId: session.userId,
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/schedule')
}

const MAX_SCHEDULE_ATTACHMENTS = 20
const MAX_ATTACHMENT_BYTES = 3.5 * 1024 * 1024

export async function uploadScheduleItemAttachments(
  projectId: string,
  itemId: string,
  formData: FormData
) {
  const session = await requireSession()
  requireCapability(session, 'updateProjectLog')

  const item = await prisma.scheduleItem.findFirst({
    where: { id: itemId, projectId },
    include: { _count: { select: { attachments: true } } },
  })
  if (!item) throw new Error('工作項目不存在')

  const { bufferToWebp, webpDataUrl } = await import('@/lib/media/server-webp')
  const files = formData.getAll('files').filter((f): f is File => f instanceof File && f.size > 0)
  const sourceNames = formData.getAll('sourceNames').map((v) => String(v || ''))
  if (files.length === 0) throw new Error('請選擇檔案')

  if (item._count.attachments + files.length > MAX_SCHEDULE_ATTACHMENTS) {
    throw new Error(`每項工作最多 ${MAX_SCHEDULE_ATTACHMENTS} 張附件`)
  }

  let saved = 0
  for (let i = 0; i < files.length; i++) {
    const file = files[i]
    const raw = Buffer.from(await file.arrayBuffer())
    if (raw.length > MAX_ATTACHMENT_BYTES * 2) {
      throw new Error(`檔案過大：${file.name}`)
    }
    const converted = await bufferToWebp(raw)
    if (converted.size > MAX_ATTACHMENT_BYTES) {
      throw new Error(`壓縮後仍過大：${file.name}`)
    }
    const sourceName = sourceNames[i] || file.name
    const baseName = (sourceName.replace(/\.[^.]+$/, '') || 'drawing').slice(0, 80)
    await prisma.attachment.create({
      data: {
        projectId,
        scheduleItemId: itemId,
        fileUrl: webpDataUrl(converted.buffer),
        fileName: `${baseName}.webp`,
        mimeType: 'image/webp',
        size: converted.size,
        sourceName: sourceName.slice(0, 200),
        note: `webp ${converted.width}×${converted.height}`,
      },
    })
    saved += 1
  }

  await writeAudit({
    entityType: 'ScheduleItem',
    entityId: itemId,
    projectId,
    action: 'ATTACH',
    summary: `工作附件＋${saved}（WebP）：${item.title}`,
    actorId: session.userId,
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath(`/schedule/items/${itemId}/print`)
  revalidatePath('/schedule')
}

export async function deleteScheduleItemAttachment(
  projectId: string,
  itemId: string,
  attachmentId: string
) {
  const session = await requireSession()
  requireCapability(session, 'updateProjectLog')

  const existing = await prisma.attachment.findFirst({
    where: { id: attachmentId, scheduleItemId: itemId, projectId },
  })
  if (!existing) throw new Error('附件不存在')

  await prisma.attachment.delete({ where: { id: attachmentId } })

  await writeAudit({
    entityType: 'Attachment',
    entityId: attachmentId,
    projectId,
    action: 'DELETE',
    summary: `刪除工作附件：${existing.fileName || attachmentId}`,
    actorId: session.userId,
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath(`/schedule/items/${itemId}/print`)
  revalidatePath('/schedule')
}
