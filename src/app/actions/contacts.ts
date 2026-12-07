'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'

function readContact(formData: FormData) {
  return {
    name: String(formData.get('name') || '').trim(),
    companyName: String(formData.get('companyName') || '').trim() || null,
    title: String(formData.get('title') || '').trim() || null,
    phone: String(formData.get('phone') || '').trim() || null,
    email: String(formData.get('email') || '').trim() || null,
    address: String(formData.get('address') || '').trim() || null,
    taxId: String(formData.get('taxId') || '').trim() || null,
    note: String(formData.get('note') || '').trim() || null,
  }
}

export async function createContact(formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'manageContacts')
  const data = readContact(formData)
  if (!data.name) throw new Error('請填寫聯絡人姓名')

  const contact = await prisma.customer.create({ data })
  await writeAudit({
    entityType: 'Customer',
    entityId: contact.id,
    action: 'CREATE',
    summary: `新增聯絡人 ${contact.name}`,
    actorId: session.userId,
  })

  revalidatePath('/contacts')
  redirect(`/contacts/${contact.id}`)
}

export async function updateContact(id: string, formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'manageContacts')
  const data = readContact(formData)
  if (!data.name) throw new Error('請填寫聯絡人姓名')

  const contact = await prisma.customer.update({ where: { id }, data })
  await writeAudit({
    entityType: 'Customer',
    entityId: contact.id,
    action: 'UPDATE',
    summary: `更新聯絡人 ${contact.name}`,
    actorId: session.userId,
  })

  revalidatePath('/contacts')
  revalidatePath(`/contacts/${id}`)
  redirect(`/contacts/${id}`)
}

export async function deleteContact(id: string) {
  const session = await requireSession()
  requireCapability(session, 'manageContacts')
  const contact = await prisma.customer.findUnique({ where: { id } })
  if (!contact) throw new Error('聯絡人不存在')

  const usage = await prisma.quote.count({ where: { customerId: id } })
  if (usage > 0) throw new Error('此聯絡人已用於報價，無法刪除')

  await prisma.customer.delete({ where: { id } })
  await writeAudit({
    entityType: 'Customer',
    entityId: id,
    action: 'DELETE',
    summary: `刪除聯絡人 ${contact.name}`,
    actorId: session.userId,
  })

  revalidatePath('/contacts')
  redirect('/contacts')
}
