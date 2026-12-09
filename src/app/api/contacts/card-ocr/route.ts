import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { aiEnabled } from '@/lib/ai/config'
import { extractContactFieldsFromImage } from '@/lib/ai/contact-card-ocr'
import { recordOpsInteraction } from '@/lib/ops-log/write'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function bad(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status })
}

/**
 * Vision OCR for business card / contact photo (before save).
 * Body: { dataBase64, mimeType? }
 */
export async function POST(request: Request) {
  try {
    const session = await getSession().catch(() => null)
    if (!session) return bad('未登入', 401)
    const { requireModule, ModuleDisabledError } = await import('@/lib/modules')
    try {
      await requireModule('ai')
    } catch (e) {
      if (e instanceof ModuleDisabledError) return bad(e.message, 403)
      throw e
    }
    if (!can(session, 'manageContacts')) return bad('權限不足：無法新增聯絡人', 403)
    if (!aiEnabled()) {
      return bad('未設定 OPENAI_API_KEY，無法辨識名片', 503)
    }

    const body = (await request.json()) as {
      dataBase64?: string
      mimeType?: string
    }
    const b64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '')
    if (!b64) return bad('缺少圖像資料')

    let buffer: Buffer
    try {
      buffer = Buffer.from(b64, 'base64')
    } catch {
      return bad('base64 解碼失敗')
    }
    if (!buffer.length || buffer.length > 12 * 1024 * 1024) {
      return bad('圖像過大或空白')
    }

    const result = await extractContactFieldsFromImage({ buffer })
    if (!result) {
      recordOpsInteraction({
        channel: 'WEB',
        kind: 'WEB_CONTACT_OCR',
        outcome: 'FAILED',
        actorUserId: session.userId,
        path: '/api/contacts/card-ocr',
        narrative: `${session.name} 名片 OCR 無模型回應`,
      })
      return bad('辨識失敗或模型無回應，請人手填寫', 502)
    }

    recordOpsInteraction({
      channel: 'WEB',
      kind: 'WEB_CONTACT_OCR',
      outcome: 'OK',
      actorUserId: session.userId,
      path: '/api/contacts/card-ocr',
      narrative: `${session.name} 名片 OCR 成功（姓名${result.name ? '有' : '無'}／電話${result.phone ? '有' : '無'}）`,
      metrics: {
        hasName: Boolean(result.name),
        hasPhone: Boolean(result.phone),
        hasEmail: Boolean(result.email),
        hasCompany: Boolean(result.companyName),
      },
    })

    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[contacts/card-ocr]', msg)
    return bad(`辨識失敗：${msg}`, 500)
  }
}
