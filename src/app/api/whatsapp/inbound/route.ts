import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { verifyInboundHmac } from '@/lib/whatsapp/hmac'

/**
 * WhatsApp Gateway inbound webhook.
 * Verifies HMAC, dedupes by eventId, stores payload. Business commands come later.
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

  let payload: { eventId?: string }
  try {
    payload = JSON.parse(rawBodyUtf8)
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

  await prisma.inboundWhatsAppEvent.create({
    data: {
      eventId,
      payload,
      processed: false,
    },
  })

  // v1: acknowledge only. Command handling lands in a later iteration.
  return NextResponse.json({ ok: true })
}
