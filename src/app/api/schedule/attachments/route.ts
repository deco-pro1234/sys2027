import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { writeAudit } from '@/lib/audit'
import { bufferToWebp, webpDataUrl } from '@/lib/media/server-webp'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_SCHEDULE_ATTACHMENTS = 20
const MAX_ATTACHMENT_BYTES = 3.5 * 1024 * 1024

export async function POST(request: Request) {
  const session = await getSession().catch(() => null)
  if (!session) {
    return NextResponse.json({ error: '未登入' }, { status: 401 })
  }
  if (!can(session, 'updateProjectLog')) {
    return NextResponse.json({ error: '權限不足' }, { status: 403 })
  }

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json(
      { error: '上傳內容過大或格式錯誤（請用較小檔案／較少頁數）' },
      { status: 413 }
    )
  }

  const projectId = String(formData.get('projectId') || '').trim()
  const itemId = String(formData.get('itemId') || '').trim()
  if (!projectId || !itemId) {
    return NextResponse.json({ error: '缺少 projectId／itemId' }, { status: 400 })
  }

  const item = await prisma.scheduleItem.findFirst({
    where: { id: itemId, projectId },
    include: { _count: { select: { attachments: true } } },
  })
  if (!item) {
    return NextResponse.json({ error: '工作項目不存在' }, { status: 404 })
  }

  const files: Array<Blob & { name?: string }> = []
  for (const entry of formData.getAll('files')) {
    if (typeof entry === 'string') continue
    const blob = entry as Blob & { name?: string }
    if (!blob || typeof blob.arrayBuffer !== 'function' || !blob.size) continue
    files.push(blob)
  }
  const sourceNames = formData.getAll('sourceNames').map((v) => String(v || ''))

  if (files.length === 0) {
    return NextResponse.json({ error: '請選擇檔案' }, { status: 400 })
  }
  if (item._count.attachments + files.length > MAX_SCHEDULE_ATTACHMENTS) {
    return NextResponse.json(
      { error: `每項工作最多 ${MAX_SCHEDULE_ATTACHMENTS} 張附件` },
      { status: 400 }
    )
  }

  const created: Array<{ id: string; fileName: string | null }> = []

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      const raw = Buffer.from(await file.arrayBuffer())
      if (raw.length > 12 * 1024 * 1024) {
        return NextResponse.json({ error: `檔案過大：第 ${i + 1} 個` }, { status: 400 })
      }
      const converted = await bufferToWebp(raw)
      if (converted.size > MAX_ATTACHMENT_BYTES) {
        return NextResponse.json({ error: `壓縮後仍過大：第 ${i + 1} 個` }, { status: 400 })
      }
      const sourceName = sourceNames[i] || file.name || `upload-${i + 1}`
      const baseName = (sourceName.replace(/\.[^.]+$/, '') || 'drawing').slice(0, 80)
      const row = await prisma.attachment.create({
        data: {
          projectId,
          scheduleItemId: itemId,
          fileUrl: webpDataUrl(converted.buffer),
          fileName: `${baseName}.webp`,
          mimeType: 'image/webp',
          size: converted.size,
          sourceName: sourceName.slice(0, 200),
          note: `webp ${converted.width}×${converted.height}`,
        },
        select: { id: true, fileName: true },
      })
      created.push(row)
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (/scheduleItemId|Unknown argument|column .* does not exist/i.test(msg)) {
      return NextResponse.json(
        { error: '資料庫尚未更新（請部署 migration：schedule_item_attachments）' },
        { status: 500 }
      )
    }
    return NextResponse.json({ error: `轉換／儲存失敗：${msg}` }, { status: 500 })
  }

  await writeAudit({
    entityType: 'ScheduleItem',
    entityId: itemId,
    projectId,
    action: 'ATTACH',
    summary: `工作附件＋${created.length}（WebP）：${item.title}`,
    actorId: session.userId,
  })

  return NextResponse.json({ ok: true, count: created.length, attachments: created })
}
