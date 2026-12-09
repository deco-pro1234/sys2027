'use server'

import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { requireModule } from '@/lib/modules'
import { writeAudit } from '@/lib/audit'
import { assertEntityAccess, newL1Key } from '@/lib/entities'
import { ENTITY_MAX_DEPTH } from '@/lib/entity-tree'
import type { EntityMemberRole, LedgerType } from '@prisma/client'
import { revalidateEntityPaths } from './entities-shared'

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
