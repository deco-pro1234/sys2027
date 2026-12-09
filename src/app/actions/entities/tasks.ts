'use server'

import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireModule } from '@/lib/modules'
import { writeAudit } from '@/lib/audit'
import { assertEntityAccess } from '@/lib/entities'
import { parseHkDatetimeLocal } from '@/lib/schedule'
import { revalidateEntityPaths } from './entities-shared'

/* ─── E4 EntityTask ─── */

export async function createEntityTask(entityId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const title = String(formData.get('title') || '').trim()
  if (!title) throw new Error('請填寫事項標題')
  const content = String(formData.get('content') || '').trim() || null
  const dueRaw = String(formData.get('dueAt') || '').trim()
  const dueAt = dueRaw ? parseHkDatetimeLocal(dueRaw) : null
  const assigneeId = String(formData.get('assigneeId') || '').trim() || null

  if (assigneeId) {
    const u = await prisma.user.findUnique({ where: { id: assigneeId }, select: { id: true } })
    if (!u) throw new Error('指派用戶不存在')
  }

  const row = await prisma.entityTask.create({
    data: {
      entityId,
      title,
      content,
      dueAt,
      assigneeId,
      createdById: session.userId,
    },
  })

  await writeAudit({
    entityType: 'EntityTask',
    entityId: row.id,
    action: 'CREATE',
    summary: `建立實體事項「${title}」`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
  return row.id
}

export async function updateEntityTask(entityId: string, taskId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const existing = await prisma.entityTask.findFirst({ where: { id: taskId, entityId } })
  if (!existing) throw new Error('事項不存在')

  const title = String(formData.get('title') || '').trim()
  if (!title) throw new Error('請填寫事項標題')
  const content = String(formData.get('content') || '').trim() || null
  const dueRaw = String(formData.get('dueAt') || '').trim()
  const dueAt = dueRaw ? parseHkDatetimeLocal(dueRaw) : null
  const assigneeId = String(formData.get('assigneeId') || '').trim() || null

  await prisma.entityTask.update({
    where: { id: taskId },
    data: { title, content, dueAt, assigneeId },
  })

  await writeAudit({
    entityType: 'EntityTask',
    entityId: taskId,
    action: 'UPDATE',
    summary: `更新實體事項「${title}」`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}

export async function toggleEntityTaskComplete(entityId: string, taskId: string) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const existing = await prisma.entityTask.findFirst({ where: { id: taskId, entityId } })
  if (!existing) throw new Error('事項不存在')

  const done = existing.status !== 'DONE'
  await prisma.entityTask.update({
    where: { id: taskId },
    data: {
      status: done ? 'DONE' : 'OPEN',
      completedAt: done ? new Date() : null,
    },
  })

  await writeAudit({
    entityType: 'EntityTask',
    entityId: taskId,
    action: done ? 'COMPLETE' : 'REOPEN',
    summary: `${done ? '完成' : '重開'}實體事項「${existing.title}」`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}

export async function deleteEntityTask(entityId: string, taskId: string) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const existing = await prisma.entityTask.findFirst({ where: { id: taskId, entityId } })
  if (!existing) throw new Error('事項不存在')

  await prisma.entityTask.delete({ where: { id: taskId } })

  await writeAudit({
    entityType: 'EntityTask',
    entityId: taskId,
    action: 'DELETE',
    summary: `刪除實體事項「${existing.title}」`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}

export async function deleteEntityTaskAttachment(
  entityId: string,
  taskId: string,
  attachmentId: string
) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const existing = await prisma.attachment.findFirst({
    where: { id: attachmentId, entityId, entityTaskId: taskId },
  })
  if (!existing) throw new Error('附件不存在')

  await prisma.attachment.delete({ where: { id: attachmentId } })

  await writeAudit({
    entityType: 'Attachment',
    entityId: attachmentId,
    action: 'DELETE',
    summary: `刪除事項附件：${existing.sourceName || existing.fileName || attachmentId}`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}

/** Apply OCR-filled fields onto an existing task (partial update). */
export async function applyEntityTaskOcr(
  entityId: string,
  taskId: string,
  fields: { title?: string; content?: string; dueAt?: string }
) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const existing = await prisma.entityTask.findFirst({
    where: { id: taskId, entityId },
  })
  if (!existing) throw new Error('事項不存在')

  const title = String(fields.title || '').trim() || existing.title
  const content =
    fields.content !== undefined
      ? String(fields.content || '').trim() || null
      : existing.content
  let dueAt = existing.dueAt
  if (fields.dueAt !== undefined) {
    const raw = String(fields.dueAt || '').trim()
    if (!raw) dueAt = null
    else if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      dueAt = parseHkDatetimeLocal(`${raw}T09:00`)
    } else {
      dueAt = parseHkDatetimeLocal(raw)
    }
  }

  await prisma.entityTask.update({
    where: { id: taskId },
    data: { title, content, dueAt },
  })

  await writeAudit({
    entityType: 'EntityTask',
    entityId: taskId,
    action: 'UPDATE',
    summary: `OCR 更新實體事項「${title}」`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}
