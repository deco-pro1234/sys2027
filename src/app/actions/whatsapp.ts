'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'
import { getGatewayHealth, getRouting } from '@/lib/whatsapp/gateway'
import { normalizeGroupJid } from '@/lib/whatsapp/group-jid'
import { upsertGroupTarget } from '@/lib/whatsapp/ops-routing'
import { trySyncRoutingToGateway } from '@/lib/whatsapp/targets'

export async function syncWhatsAppRoutingAction() {
  const session = await requireSession()
  requireCapability(session, 'manageWhatsApp')
  const result = await trySyncRoutingToGateway()
  revalidatePath('/settings/whatsapp')
  if (!result.ok) throw new Error(result.error || 'Gateway 同步失敗')
}

/** Save company-wide default WhatsApp group (大眾群) from Settings → WhatsApp. */
export async function saveWhatsAppDefaultGroupAction(formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'manageWhatsApp')

  await prisma.companyProfile.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default', companyName: '' },
  })
  const existing = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const previous = existing?.whatsappDefaultGroupJid || null
  const raw = String(formData.get('whatsappDefaultGroupJid') || '').trim()
  const jid = raw ? normalizeGroupJid(raw) : null

  await prisma.companyProfile.update({
    where: { id: 'default' },
    data: { whatsappDefaultGroupJid: jid },
  })
  await upsertGroupTarget({
    jid,
    previousJid: previous,
    label: '大眾群組',
  })
  await trySyncRoutingToGateway()

  await writeAudit({
    entityType: 'CompanyProfile',
    entityId: 'default',
    action: 'UPDATE',
    summary: jid ? `設定 WhatsApp 大眾群 ${jid}` : '清除 WhatsApp 大眾群',
    actorId: session.userId,
  })

  revalidatePath('/settings/whatsapp')
  revalidatePath('/settings/company')
}

export async function probeWhatsAppGatewayAction() {
  const session = await requireSession()
  requireCapability(session, 'manageWhatsApp')

  const baseUrl = process.env.WA_GATEWAY_BASE_URL || 'https://wa-bot-2424242.up.railway.app'
  const hasToken = Boolean(process.env.WA_PROJECT_TOKEN)
  const hasSecret = Boolean(process.env.WA_INBOUND_WEBHOOK_SECRET)

  let health: unknown = null
  let healthError: string | null = null
  try {
    health = await getGatewayHealth()
  } catch (err) {
    healthError = err instanceof Error ? err.message : 'health_failed'
  }

  let routing: unknown = null
  let routingError: string | null = null
  if (hasToken) {
    try {
      const res = await getRouting()
      routing = { ok: res.ok, status: res.status, json: res.json }
      if (!res.ok) routingError = `HTTP ${res.status}`
    } catch (err) {
      routingError = err instanceof Error ? err.message : 'routing_failed'
    }
  } else {
    routingError = 'WA_PROJECT_TOKEN 未設定'
  }

  return {
    baseUrl,
    projectId: process.env.WA_PROJECT_ID || null,
    hasToken,
    hasSecret,
    health,
    healthError,
    routing,
    routingError,
  }
}
