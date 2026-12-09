'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { requireModule } from '@/lib/modules'
import { writeAudit } from '@/lib/audit'
import { assertEntityAccess, newL1Key } from '@/lib/entities'
import { ENTITY_MAX_DEPTH } from '@/lib/entity-tree'
import { parseHkDateInput } from '@/lib/hk-date-input'
import { parseHkDatetimeLocal } from '@/lib/schedule'
import type { EntityContractStatus, EntityMemberRole, LedgerType } from '@prisma/client'

function revalidateEntityPaths(entityId?: string | null) {
  revalidatePath('/entities')
  revalidatePath('/finance')
  if (entityId) {
    revalidatePath(`/entities/${entityId}`)
    revalidatePath(`/entities/${entityId}/finance-report/print`)
  }
}

export async function createEntity(formData: FormData) {
  const session = await requireSession()
  await requireModule('entities')
  requireCapability(session, 'manageEntities')

  const name = String(formData.get('name') || '').trim()
  if (!name) throw new Error('請填寫實體名稱')
  const code = String(formData.get('code') || '').trim() || null
  const note = String(formData.get('note') || '').trim() || null
  const parentId = String(formData.get('parentId') || '').trim() || null

  let depth = 1
  if (parentId) {
    const parent = await prisma.entity.findUnique({
      where: { id: parentId },
      select: { id: true, depth: true, name: true, status: true },
    })
    if (!parent) throw new Error('上層實體不存在')
    if (parent.status !== 'ACTIVE') throw new Error('上層實體已封存，不可新增分支')
    if (parent.depth >= ENTITY_MAX_DEPTH) {
      throw new Error(`最多 ${ENTITY_MAX_DEPTH} 層（實體／分支／單元）`)
    }
    depth = parent.depth + 1
  }

  const row = await prisma.entity.create({
    data: {
      name,
      code,
      note,
      depth,
      parentId,
      createdById: session.userId,
    },
  })

  const layer =
    depth === 1 ? '實體' : depth === 2 ? '分支' : '單元'
  await writeAudit({
    entityType: 'Entity',
    entityId: row.id,
    action: 'CREATE',
    summary: `建立${layer}「${name}」${parentId ? `（上層 ${parentId}）` : ''}`,
    actorId: session.userId,
  })

  revalidateEntityPaths(row.id)
  if (parentId) revalidateEntityPaths(parentId)
  return row.id
}

export async function updateEntity(entityId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('entities')
  requireCapability(session, 'manageEntities')

  const existing = await prisma.entity.findUnique({ where: { id: entityId } })
  if (!existing) throw new Error('實體不存在')

  const name = String(formData.get('name') || '').trim()
  if (!name) throw new Error('請填寫實體名稱')
  const code = String(formData.get('code') || '').trim() || null
  const note = String(formData.get('note') || '').trim() || null
  const statusRaw = String(formData.get('status') || '').trim().toUpperCase()
  const status = statusRaw === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE'

  await prisma.entity.update({
    where: { id: entityId },
    data: { name, code, note, status },
  })

  await writeAudit({
    entityType: 'Entity',
    entityId,
    action: 'UPDATE',
    summary: `更新實體「${name}」`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}

/**
 * Bind or clear an L1 category to an entity.
 * Form: ledgerType, l1Name, entityId (empty = unbind)
 */
export async function setEntityCategoryBinding(formData: FormData) {
  const session = await requireSession()
  await requireModule('entities')
  requireCapability(session, 'manageEntities')

  const ledgerTypeRaw = String(formData.get('ledgerType') || '').trim().toUpperCase()
  if (ledgerTypeRaw !== 'INCOME' && ledgerTypeRaw !== 'EXPENSE') {
    throw new Error('請選擇收入或支出')
  }
  const ledgerType = ledgerTypeRaw as LedgerType
  const l1Name = String(formData.get('l1Name') || '').trim()
  if (!l1Name) throw new Error('缺少 L1 分類名稱')
  const entityId = String(formData.get('entityId') || '').trim() || null

  const existing = await prisma.entityCategoryBinding.findUnique({
    where: { ledgerType_l1Name: { ledgerType, l1Name } },
  })

  if (!entityId) {
    if (existing) {
      await prisma.entityCategoryBinding.delete({ where: { id: existing.id } })
      await writeAudit({
        entityType: 'EntityCategoryBinding',
        entityId: existing.id,
        action: 'DELETE',
        summary: `解除 ${ledgerType} L1「${l1Name}」實體掛鉤`,
        actorId: session.userId,
      })
      revalidateEntityPaths(existing.entityId)
    }
    return
  }

  const entity = await prisma.entity.findUnique({ where: { id: entityId } })
  if (!entity || entity.status !== 'ACTIVE') throw new Error('實體不存在或已封存')

  const otherOnEntity = await prisma.entityCategoryBinding.findUnique({
    where: { entityId_ledgerType: { entityId, ledgerType } },
  })
  if (otherOnEntity && otherOnEntity.l1Name !== l1Name) {
    throw new Error(
      `此實體已掛另一個${ledgerType === 'INCOME' ? '收入' : '支出'} L1「${otherOnEntity.l1Name}」。請先解除後再掛。`
    )
  }

  if (existing && existing.entityId === entityId) {
    revalidateEntityPaths(entityId)
    return
  }

  if (existing) {
    await prisma.entityCategoryBinding.update({
      where: { id: existing.id },
      data: { entityId, l1Name },
    })
  } else {
    await prisma.entityCategoryBinding.create({
      data: {
        entityId,
        ledgerType,
        l1Name,
        l1Key: newL1Key(),
      },
    })
  }

  await writeAudit({
    entityType: 'Entity',
    entityId,
    action: 'BIND_L1',
    summary: `掛鉤 ${ledgerType} L1「${l1Name}」→ 實體「${entity.name}」`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}

export async function deleteEntityAttachment(entityId: string, attachmentId: string) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const existing = await prisma.attachment.findFirst({
    where: {
      id: attachmentId,
      entityId,
      entityContractId: null,
      entityTaskId: null,
    },
  })
  if (!existing) throw new Error('文件不存在')

  await prisma.attachment.delete({ where: { id: attachmentId } })

  await writeAudit({
    entityType: 'Attachment',
    entityId: attachmentId,
    action: 'DELETE',
    summary: `刪除實體文件：${existing.sourceName || existing.fileName || attachmentId}`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}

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

/* ─── E5 EntityContract ─── */

const CONTRACT_STATUSES: EntityContractStatus[] = ['DRAFT', 'ACTIVE', 'EXPIRED', 'TERMINATED']

function parseContractStatus(raw: string): EntityContractStatus {
  const s = raw.trim().toUpperCase() as EntityContractStatus
  if (!CONTRACT_STATUSES.includes(s)) return 'DRAFT'
  return s
}

export async function createEntityContract(entityId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const title = String(formData.get('title') || '').trim()
  if (!title) throw new Error('請填寫合約標題')
  const counterparty = String(formData.get('counterparty') || '').trim() || null
  const note = String(formData.get('note') || '').trim() || null
  const status = parseContractStatus(String(formData.get('status') || ''))
  const startAt = parseHkDateInput(String(formData.get('startAt') || '')) || null
  const endAt = parseHkDateInput(String(formData.get('endAt') || '')) || null

  const row = await prisma.entityContract.create({
    data: {
      entityId,
      title,
      counterparty,
      note,
      status,
      startAt,
      endAt,
      createdById: session.userId,
    },
  })

  await writeAudit({
    entityType: 'EntityContract',
    entityId: row.id,
    action: 'CREATE',
    summary: `建立實體合約「${title}」`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
  return row.id
}

export async function updateEntityContract(
  entityId: string,
  contractId: string,
  formData: FormData
) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const existing = await prisma.entityContract.findFirst({
    where: { id: contractId, entityId },
  })
  if (!existing) throw new Error('合約不存在')

  const title = String(formData.get('title') || '').trim()
  if (!title) throw new Error('請填寫合約標題')
  const counterparty = String(formData.get('counterparty') || '').trim() || null
  const note = String(formData.get('note') || '').trim() || null
  const status = parseContractStatus(String(formData.get('status') || ''))
  const startAt = parseHkDateInput(String(formData.get('startAt') || '')) || null
  const endAt = parseHkDateInput(String(formData.get('endAt') || '')) || null

  await prisma.entityContract.update({
    where: { id: contractId },
    data: { title, counterparty, note, status, startAt, endAt },
  })

  await writeAudit({
    entityType: 'EntityContract',
    entityId: contractId,
    action: 'UPDATE',
    summary: `更新實體合約「${title}」`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}

export async function deleteEntityContract(entityId: string, contractId: string) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const existing = await prisma.entityContract.findFirst({
    where: { id: contractId, entityId },
  })
  if (!existing) throw new Error('合約不存在')

  await prisma.entityContract.delete({ where: { id: contractId } })

  await writeAudit({
    entityType: 'EntityContract',
    entityId: contractId,
    action: 'DELETE',
    summary: `刪除實體合約「${existing.title}」`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}

export async function deleteEntityContractAttachment(
  entityId: string,
  contractId: string,
  attachmentId: string
) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const existing = await prisma.attachment.findFirst({
    where: { id: attachmentId, entityId, entityContractId: contractId },
  })
  if (!existing) throw new Error('附件不存在')

  await prisma.attachment.delete({ where: { id: attachmentId } })

  await writeAudit({
    entityType: 'Attachment',
    entityId: attachmentId,
    action: 'DELETE',
    summary: `刪除合約附件：${existing.sourceName || existing.fileName || attachmentId}`,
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

/** Apply OCR-filled fields onto an existing contract (partial update). */
export async function applyEntityContractOcr(
  entityId: string,
  contractId: string,
  fields: {
    title?: string
    counterparty?: string
    startAt?: string
    endAt?: string
    note?: string
  }
) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const existing = await prisma.entityContract.findFirst({
    where: { id: contractId, entityId },
  })
  if (!existing) throw new Error('合約不存在')

  const title = String(fields.title || '').trim() || existing.title
  const counterparty =
    fields.counterparty !== undefined
      ? String(fields.counterparty || '').trim() || null
      : existing.counterparty
  const note =
    fields.note !== undefined ? String(fields.note || '').trim() || null : existing.note
  const startAt =
    fields.startAt !== undefined
      ? parseHkDateInput(String(fields.startAt || '')) || null
      : existing.startAt
  const endAt =
    fields.endAt !== undefined
      ? parseHkDateInput(String(fields.endAt || '')) || null
      : existing.endAt

  await prisma.entityContract.update({
    where: { id: contractId },
    data: { title, counterparty, note, startAt, endAt },
  })

  await writeAudit({
    entityType: 'EntityContract',
    entityId: contractId,
    action: 'UPDATE',
    summary: `OCR 更新實體合約「${title}」`,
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

/* ─── E6 EntityMember ─── */

export async function upsertEntityMember(entityId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('entities')
  requireCapability(session, 'manageEntities')

  const entity = await prisma.entity.findUnique({ where: { id: entityId } })
  if (!entity) throw new Error('實體不存在')

  const userId = String(formData.get('userId') || '').trim()
  if (!userId) throw new Error('請選擇用戶')
  const roleRaw = String(formData.get('role') || 'VIEW').trim().toUpperCase()
  const role: EntityMemberRole = roleRaw === 'EDIT' ? 'EDIT' : 'VIEW'

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, role: true },
  })
  if (!user) throw new Error('用戶不存在')
  if (user.role === 'ADMIN' || user.role === 'FINANCE') {
    throw new Error('管理員／財務員預設可見全部實體，無需加入成員')
  }

  await prisma.entityMember.upsert({
    where: { entityId_userId: { entityId, userId } },
    create: { entityId, userId, role },
    update: { role },
  })

  await writeAudit({
    entityType: 'EntityMember',
    entityId,
    action: 'UPSERT',
    summary: `授權 ${user.name}（${role}）→ 實體「${entity.name}」`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}

export async function removeEntityMember(entityId: string, userId: string) {
  const session = await requireSession()
  await requireModule('entities')
  requireCapability(session, 'manageEntities')

  const existing = await prisma.entityMember.findUnique({
    where: { entityId_userId: { entityId, userId } },
  })
  if (!existing) throw new Error('成員不存在')

  await prisma.entityMember.delete({ where: { id: existing.id } })

  await writeAudit({
    entityType: 'EntityMember',
    entityId,
    action: 'DELETE',
    summary: `移除實體成員 ${userId}`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}

/* ─── Entity contacts（通訊錄） ─── */

export async function createEntityContact(entityId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')
  requireCapability(session, 'manageContacts')

  const { createContactRecord } = await import('@/lib/contacts')
  const contact = await createContactRecord(session, {
    name: String(formData.get('name') || '').trim(),
    companyName: String(formData.get('companyName') || '').trim() || null,
    title: String(formData.get('title') || '').trim() || null,
    phone: String(formData.get('phone') || '').trim() || null,
    email: String(formData.get('email') || '').trim() || null,
    address: String(formData.get('address') || '').trim() || null,
    taxId: String(formData.get('taxId') || '').trim() || null,
    note: String(formData.get('note') || '').trim() || null,
  })

  const roleLabel = String(formData.get('roleLabel') || '').trim() || null
  const linkNote = String(formData.get('linkNote') || '').trim() || null

  await prisma.entityContact.create({
    data: {
      entityId,
      customerId: contact.id,
      roleLabel,
      note: linkNote,
    },
  })

  await writeAudit({
    entityType: 'EntityContact',
    entityId,
    action: 'CREATE',
    summary: `通訊錄加入 ${contact.name}`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
  revalidatePath('/contacts')
}

export async function linkEntityContact(entityId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')
  requireCapability(session, 'manageContacts')

  const customerId = String(formData.get('customerId') || '').trim()
  if (!customerId) throw new Error('請選擇聯絡人')

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true, name: true },
  })
  if (!customer) throw new Error('聯絡人不存在')

  const roleLabel = String(formData.get('roleLabel') || '').trim() || null
  const linkNote = String(formData.get('linkNote') || '').trim() || null

  await prisma.entityContact.upsert({
    where: { entityId_customerId: { entityId, customerId } },
    create: { entityId, customerId, roleLabel, note: linkNote },
    update: { roleLabel, note: linkNote },
  })

  await writeAudit({
    entityType: 'EntityContact',
    entityId,
    action: 'UPSERT',
    summary: `通訊錄掛入 ${customer.name}`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}

export async function unlinkEntityContact(entityId: string, customerId: string) {
  const session = await requireSession()
  await requireModule('entities')
  await assertEntityAccess(session, entityId, 'EDIT')

  const existing = await prisma.entityContact.findUnique({
    where: { entityId_customerId: { entityId, customerId } },
    include: { customer: { select: { name: true } } },
  })
  if (!existing) throw new Error('通訊錄中無此聯絡人')

  await prisma.entityContact.delete({ where: { id: existing.id } })

  await writeAudit({
    entityType: 'EntityContact',
    entityId,
    action: 'DELETE',
    summary: `通訊錄移除 ${existing.customer.name}（不刪全域聯絡人）`,
    actorId: session.userId,
  })

  revalidateEntityPaths(entityId)
}
