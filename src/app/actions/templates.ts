'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'

function readTemplate(formData: FormData) {
  return {
    name: String(formData.get('name') || '').trim(),
    terms: String(formData.get('terms') || '').trim() || null,
    paymentMethod: String(formData.get('paymentMethod') || '').trim() || null,
    notes: String(formData.get('notes') || '').trim() || null,
    isDefault: formData.get('isDefault') === 'on' || formData.get('isDefault') === '1',
  }
}

export async function createTemplate(formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'manageTemplates')
  const data = readTemplate(formData)
  if (!data.name) throw new Error('請填寫模版名稱')

  const template = await prisma.$transaction(async (tx) => {
    if (data.isDefault) {
      await tx.quoteTemplate.updateMany({ data: { isDefault: false } })
    }
    return tx.quoteTemplate.create({ data })
  })

  await writeAudit({
    entityType: 'QuoteTemplate',
    entityId: template.id,
    action: 'CREATE',
    summary: `建立報價模版 ${template.name}`,
    actorId: session.userId,
  })

  revalidatePath('/settings/templates')
  redirect('/settings/templates')
}

export async function updateTemplate(id: string, formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'manageTemplates')
  const data = readTemplate(formData)
  if (!data.name) throw new Error('請填寫模版名稱')

  await prisma.$transaction(async (tx) => {
    if (data.isDefault) {
      await tx.quoteTemplate.updateMany({ data: { isDefault: false } })
    }
    await tx.quoteTemplate.update({ where: { id }, data })
  })

  await writeAudit({
    entityType: 'QuoteTemplate',
    entityId: id,
    action: 'UPDATE',
    summary: `更新報價模版 ${data.name}`,
    actorId: session.userId,
  })

  revalidatePath('/settings/templates')
  redirect('/settings/templates')
}

export async function deleteTemplate(id: string) {
  const session = await requireSession()
  requireCapability(session, 'manageTemplates')
  const template = await prisma.quoteTemplate.findUnique({ where: { id } })
  if (!template) throw new Error('模版不存在')

  await prisma.quoteTemplate.delete({ where: { id } })
  await writeAudit({
    entityType: 'QuoteTemplate',
    entityId: id,
    action: 'DELETE',
    summary: `刪除報價模版 ${template.name}`,
    actorId: session.userId,
  })

  revalidatePath('/settings/templates')
}

export async function setDefaultTemplate(id: string) {
  const session = await requireSession()
  requireCapability(session, 'manageTemplates')
  await prisma.$transaction([
    prisma.quoteTemplate.updateMany({ data: { isDefault: false } }),
    prisma.quoteTemplate.update({ where: { id }, data: { isDefault: true } }),
  ])
  revalidatePath('/settings/templates')
}
