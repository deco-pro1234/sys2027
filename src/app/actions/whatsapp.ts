'use server'

import { revalidatePath } from 'next/cache'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { getGatewayHealth, getRouting } from '@/lib/whatsapp/gateway'
import { trySyncRoutingToGateway } from '@/lib/whatsapp/targets'

export async function syncWhatsAppRoutingAction() {
  const session = await requireSession()
  requireCapability(session, 'manageWhatsApp')
  const result = await trySyncRoutingToGateway()
  revalidatePath('/settings/whatsapp')
  if (!result.ok) throw new Error(result.error || 'Gateway 同步失敗')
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
