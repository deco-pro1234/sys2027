'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { requireModule } from '@/lib/modules'
import { writeAudit } from '@/lib/audit'
import { assertEntityAccess } from '@/lib/entities'
import { revalidateEntityPaths } from './entities-shared'

/* ─── Entity contacts（通訊錄） ─── */

export async function createEntityContact(entityId: string, formData: FormData) {
  const session = await requireSession()
  await requireModule('entities')
  await requireModule('contacts')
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
