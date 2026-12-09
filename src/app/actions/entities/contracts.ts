'use server'

import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireModule } from '@/lib/modules'
import { writeAudit } from '@/lib/audit'
import { assertEntityAccess } from '@/lib/entities'
import { parseHkDateInput } from '@/lib/hk-date-input'
import type { EntityContractStatus } from '@prisma/client'
import { revalidateEntityPaths } from './entities-shared'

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
