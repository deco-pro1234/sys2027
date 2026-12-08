import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { aiEnabled } from '@/lib/ai/config'
import {
  extractQuoteScopeFromImages,
  __quoteScopeOcrLimits,
} from '@/lib/ai/quote-scope-ocr'
import { recordOpsInteraction } from '@/lib/ops-log/write'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function bad(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status })
}

/**
 * Vision OCR: client work-scope images/PDF pages → quote line drafts.
 * Body: { files: [{ dataBase64, mimeType? }] }  (max MAX_PAGES)
 */
export async function POST(request: Request) {
  try {
    const session = await getSession().catch(() => null)
    if (!session) return bad('未登入', 401)
    if (!can(session, 'manageQuotes') && !can(session, 'viewQuotes')) {
      return bad('權限不足', 403)
    }
    if (!aiEnabled()) {
      return bad('未設定 OPENAI_API_KEY，無法辨識工程範圍', 503)
    }

    const body = (await request.json()) as {
      files?: Array<{ dataBase64?: string; mimeType?: string }>
      dataBase64?: string
    }

    const fileParts =
      Array.isArray(body.files) && body.files.length
        ? body.files
        : body.dataBase64
          ? [{ dataBase64: body.dataBase64 }]
          : []

    const buffers: Buffer[] = []
    for (const part of fileParts.slice(0, __quoteScopeOcrLimits.MAX_PAGES)) {
      const b64 = String(part.dataBase64 || '').replace(/^data:[^;]+;base64,/, '')
      if (!b64) continue
      let buffer: Buffer
      try {
        buffer = Buffer.from(b64, 'base64')
      } catch {
        return bad('base64 解碼失敗')
      }
      if (!buffer.length || buffer.length > 12 * 1024 * 1024) {
        return bad('圖像過大或空白')
      }
      buffers.push(buffer)
    }

    if (!buffers.length) return bad('請上載圖像或 PDF（轉圖後）')

    const result = await extractQuoteScopeFromImages(buffers)
    if (!result) {
      recordOpsInteraction({
        channel: 'WEB',
        kind: 'WEB_QUOTE_OCR',
        outcome: 'FAILED',
        actorUserId: session.userId,
        path: '/api/quotes/scope-ocr',
        narrative: `${session.name} 報價範圍 OCR 無模型回應`,
      })
      return bad('辨識失敗或模型無回應，請人手填寫明細', 502)
    }

    recordOpsInteraction({
      channel: 'WEB',
      kind: 'WEB_QUOTE_OCR',
      outcome: result.lines.length ? 'OK' : 'NEED_INFO',
      actorUserId: session.userId,
      path: '/api/quotes/scope-ocr',
      narrative: `${session.name} 報價範圍 OCR：${result.lines.length} 行草稿（${buffers.length} 頁）`,
      metrics: {
        lineCount: result.lines.length,
        pageCount: buffers.length,
        warningCount: result.warnings.length,
      },
    })

    return NextResponse.json({
      ok: true,
      title: result.title,
      notes: result.notes,
      lines: result.lines,
      warnings: result.warnings,
      pageCount: buffers.length,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[quotes/scope-ocr]', msg)
    return bad(`辨識失敗：${msg}`, 500)
  }
}
