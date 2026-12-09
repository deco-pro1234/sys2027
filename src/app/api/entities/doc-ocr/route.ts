import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import {
  extractEntityContractFromImage,
  extractEntityTaskFromImage,
} from '@/lib/ai/entity-doc-ocr'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function bad(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status })
}

/**
 * Vision OCR for entity contract / task documents.
 * Body: { kind: 'contract'|'task', dataBase64: string }
 */
export async function POST(request: Request) {
  try {
    const session = await getSession().catch(() => null)
    if (!session) return bad('未登入', 401)

    const { requireModule, ModuleDisabledError, isModuleActive } = await import(
      '@/lib/modules'
    )
    try {
      await requireModule('entities')
    } catch (e) {
      if (e instanceof ModuleDisabledError) return bad(e.message, 403)
      throw e
    }
    if (!(await isModuleActive('ai'))) {
      return bad('「AI」板塊尚未開通，無法辨識文件', 403)
    }

    const body = (await request.json()) as {
      kind?: string
      dataBase64?: string
    }
    const kind = String(body.kind || '').trim()
    const b64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '')
    if (!b64) return bad('缺少圖像資料')
    let buffer: Buffer
    try {
      buffer = Buffer.from(b64, 'base64')
    } catch {
      return bad('base64 解碼失敗')
    }
    if (!buffer.length) return bad('圖像為空')
    if (buffer.length > 12 * 1024 * 1024) return bad('檔案過大')

    if (kind === 'contract') {
      const result = await extractEntityContractFromImage({ buffer })
      if (!result) return bad('AI 未能辨識（請檢查 AI 設定或改手動輸入）', 502)
      return NextResponse.json({ ok: true, kind, ...result })
    }
    if (kind === 'task') {
      const result = await extractEntityTaskFromImage({ buffer })
      if (!result) return bad('AI 未能辨識（請檢查 AI 設定或改手動輸入）', 502)
      return NextResponse.json({ ok: true, kind, ...result })
    }
    return bad('kind 須為 contract 或 task')
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[entities/doc-ocr]', msg)
    return bad(`辨識失敗：${msg}`, 500)
  }
}
