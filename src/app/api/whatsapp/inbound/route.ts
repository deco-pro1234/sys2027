import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { verifyInboundHmac } from '@/lib/whatsapp/hmac'
import {
  processInboundEvent,
  type InboundPayload,
} from '@/lib/whatsapp/process-inbound'

/**
 * WhatsApp Gateway inbound webhook.
 * Verifies HMAC, dedupes by eventId, then runs multi-intent command pipeline
 * (whitelist → system user/role → AI/heuristic → capability → confirm → skill).
 */
export async function POST(request: Request) {
  const secret = process.env.WA_INBOUND_WEBHOOK_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'webhook_not_configured' }, { status: 503 })
  }

  const rawBodyUtf8 = await request.text()
  const timestamp = request.headers.get('x-wa-timestamp') || ''
  const signature = request.headers.get('x-wa-signature') || ''

  const verified = verifyInboundHmac({
    secret,
    timestamp,
    signatureHex: signature,
    rawBodyUtf8,
  })
  if (!verified.ok) {
    return NextResponse.json({ error: verified.error }, { status: 401 })
  }

  let payload: InboundPayload
  try {
    payload = JSON.parse(rawBodyUtf8) as InboundPayload
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const eventId = String(payload.eventId || '')
  if (!eventId) {
    return NextResponse.json({ error: 'missing_eventId' }, { status: 400 })
  }

  const existing = await prisma.inboundWhatsAppEvent.findUnique({ where: { eventId } })
  if (existing) {
    return NextResponse.json({ ok: true, deduped: true })
  }

  const row = await prisma.inboundWhatsAppEvent.create({
    data: {
      eventId,
      payload,
    },
  })

  try {
    const result = await processInboundEvent(payload)
    await prisma.inboundWhatsAppEvent.update({
      where: { id: row.id },
      data: {
        processed: true,
        processedAt: new Date(),
        processError: result.handled ? null : result.reason,
      },
    })
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'process_failed'
    await prisma.inboundWhatsAppEvent.update({
      where: { id: row.id },
      data: {
        processed: false,
        processedAt: new Date(),
        processError: message,
      },
    })
    // Still 200 so gateway does not treat business errors as delivery failure storms.
    return NextResponse.json({ ok: true, handled: false, error: message })
  }
}
