import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { assertEntityAccess } from '@/lib/entities'
import { attachmentContentDisposition } from '@/lib/content-disposition'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function parseDataUrl(fileUrl: string): { mime: string; buffer: Buffer } | null {
  const m = fileUrl.match(/^data:([^;,]+)?(?:;charset=[^;,]+)?;base64,(.+)$/i)
  if (!m) return null
  try {
    return {
      mime: (m[1] || 'application/octet-stream').trim(),
      buffer: Buffer.from(m[2], 'base64'),
    }
  } catch {
    return null
  }
}

/**
 * Serve entity attachment bytes (preview / download).
 * data: URLs opened via <a target=_blank> often show a blank tab; this route
 * returns real Content-Type (+ optional Content-Disposition).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession().catch(() => null)
    if (!session) {
      return NextResponse.json({ ok: false, error: '未登入' }, { status: 401 })
    }
    const { requireModule, ModuleDisabledError } = await import('@/lib/modules')
    try {
      await requireModule('entities')
    } catch (e) {
      if (e instanceof ModuleDisabledError) {
        return NextResponse.json({ ok: false, error: e.message }, { status: 403 })
      }
      throw e
    }

    const { id } = await context.params
    const attachment = await prisma.attachment.findFirst({
      where: { id, entityId: { not: null } },
      select: {
        id: true,
        entityId: true,
        fileUrl: true,
        fileName: true,
        sourceName: true,
        mimeType: true,
      },
    })
    if (!attachment?.entityId) {
      return NextResponse.json({ ok: false, error: '附件不存在' }, { status: 404 })
    }

    try {
      await assertEntityAccess(session, attachment.entityId, 'VIEW')
    } catch (e) {
      return NextResponse.json(
        { ok: false, error: e instanceof Error ? e.message : '權限不足' },
        { status: 403 }
      )
    }

    const parsed = parseDataUrl(attachment.fileUrl)
    if (!parsed) {
      // Legacy / unexpected: redirect to stored URL
      return NextResponse.redirect(attachment.fileUrl)
    }

    const mime = attachment.mimeType || parsed.mime || 'application/octet-stream'
    const download = new URL(request.url).searchParams.get('download') === '1'
    const filename =
      attachment.fileName ||
      attachment.sourceName ||
      `attachment-${attachment.id}`

    const headers = new Headers({
      'Content-Type': mime,
      'Content-Length': String(parsed.buffer.length),
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    })
    if (download) {
      headers.set('Content-Disposition', attachmentContentDisposition(filename))
    } else {
      // inline: ASCII fallback + UTF-8 filename* (same ByteString safety)
      headers.set(
        'Content-Disposition',
        attachmentContentDisposition(filename).replace(/^attachment/, 'inline')
      )
    }

    return new NextResponse(new Uint8Array(parsed.buffer), { status: 200, headers })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[entities/attachments/GET]', msg)
    return NextResponse.json({ ok: false, error: msg }, { status: 500 })
  }
}
