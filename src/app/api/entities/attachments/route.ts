import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { writeAudit } from '@/lib/audit'
import {
  bufferToWebp,
  imageDataUrl,
  isPdfBuffer,
  pdfDataUrl,
} from '@/lib/media/server-webp'
import { assertEntityAccess } from '@/lib/entities'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_ENTITY_ATTACHMENTS = 40
const MAX_CONTRACT_ATTACHMENTS = 20
const MAX_TASK_ATTACHMENTS = 20
const MAX_ATTACHMENT_BYTES = 3.5 * 1024 * 1024
/** Multi-page PDF originals (stored as data URLs in DB). */
const MAX_PDF_BYTES = 8 * 1024 * 1024

type JsonUpload = {
  entityId?: string
  entityContractId?: string
  entityTaskId?: string
  files?: Array<{
    displayName?: string
    sourceName?: string
    fileName?: string
    mimeType?: string
    dataBase64?: string
  }>
}

function bad(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status })
}

export async function POST(request: Request) {
  try {
    const session = await getSession().catch(() => null)
    if (!session) return bad('未登入', 401)
    const { requireModule, ModuleDisabledError } = await import('@/lib/modules')
    try {
      await requireModule('entities')
    } catch (e) {
      if (e instanceof ModuleDisabledError) return bad(e.message, 403)
      throw e
    }

    const contentType = request.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      return bad('請以 JSON 上傳')
    }

    const body = (await request.json()) as JsonUpload
    const entityId = String(body.entityId || '').trim()
    if (!entityId) return bad('缺少 entityId')
    const entityContractId = String(body.entityContractId || '').trim() || null
    const entityTaskId = String(body.entityTaskId || '').trim() || null
    if (entityContractId && entityTaskId) {
      return bad('不可同時指定合約與事項附件')
    }

    try {
      await assertEntityAccess(session, entityId, 'EDIT')
    } catch (e) {
      return bad(e instanceof Error ? e.message : '權限不足', 403)
    }

    if (entityContractId) {
      const contract = await prisma.entityContract.findFirst({
        where: { id: entityContractId, entityId },
        include: { _count: { select: { attachments: true } } },
      })
      if (!contract) return bad('合約不存在', 404)

      const uploads = await collectUploads(body)
      if (uploads.length === 0) return bad('請選擇檔案（未收到上傳內容）')
      if (contract._count.attachments + uploads.length > MAX_CONTRACT_ATTACHMENTS) {
        return bad(`每個合約最多 ${MAX_CONTRACT_ATTACHMENTS} 個附件`)
      }

      const created = await persistUploads(uploads, {
        entityId,
        entityContractId,
        entityTaskId: null,
      })
      await writeAudit({
        entityType: 'EntityContract',
        entityId: entityContractId,
        action: 'ATTACH',
        summary: `合約附件＋${created.length}`,
        actorId: session.userId,
      })
      return NextResponse.json({ ok: true, count: created.length, attachments: created })
    }

    if (entityTaskId) {
      const task = await prisma.entityTask.findFirst({
        where: { id: entityTaskId, entityId },
        include: { _count: { select: { attachments: true } } },
      })
      if (!task) return bad('事項不存在', 404)

      const uploads = await collectUploads(body)
      if (uploads.length === 0) return bad('請選擇檔案（未收到上傳內容）')
      if (task._count.attachments + uploads.length > MAX_TASK_ATTACHMENTS) {
        return bad(`每個事項最多 ${MAX_TASK_ATTACHMENTS} 個附件`)
      }

      const created = await persistUploads(uploads, {
        entityId,
        entityContractId: null,
        entityTaskId,
      })
      await writeAudit({
        entityType: 'EntityTask',
        entityId: entityTaskId,
        action: 'ATTACH',
        summary: `事項附件＋${created.length}`,
        actorId: session.userId,
      })
      return NextResponse.json({ ok: true, count: created.length, attachments: created })
    }

    const entity = await prisma.entity.findUnique({
      where: { id: entityId },
      select: {
        id: true,
        name: true,
        _count: {
          select: {
            attachments: {
              where: { entityContractId: null, entityTaskId: null },
            },
          },
        },
      },
    })
    if (!entity) return bad('實體不存在', 404)

    const uploads = await collectUploads(body)
    if (uploads.length === 0) return bad('請選擇檔案（未收到上傳內容）')
    if (entity._count.attachments + uploads.length > MAX_ENTITY_ATTACHMENTS) {
      return bad(`每個實體最多 ${MAX_ENTITY_ATTACHMENTS} 個文件`)
    }

    const created = await persistUploads(uploads, {
      entityId,
      entityContractId: null,
      entityTaskId: null,
    })
    await writeAudit({
      entityType: 'Entity',
      entityId,
      action: 'ATTACH',
      summary: `實體文件＋${created.length}：${entity.name}`,
      actorId: session.userId,
    })

    return NextResponse.json({ ok: true, count: created.length, attachments: created })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[entities/attachments]', msg)
    if (/entityId|entityContractId|entityTaskId|Unknown argument|column .* does not exist/i.test(msg)) {
      return bad(
        '資料庫尚未更新（請部署 migration：entity_task_attachments／entity_hub）',
        500
      )
    }
    return bad(`轉換／儲存失敗：${msg}`, 500)
  }
}

async function collectUploads(body: JsonUpload) {
  const uploads: Array<{
    buffer: Buffer
    displayName: string
    originalName: string
    mimeType: string
  }> = []
  for (const file of body.files || []) {
    const b64 = String(file.dataBase64 || '').replace(/^data:[^;]+;base64,/, '')
    if (!b64) continue
    let buffer: Buffer
    try {
      buffer = Buffer.from(b64, 'base64')
    } catch {
      throw new Error('base64 解碼失敗')
    }
    if (!buffer.length) continue
    const originalName = String(file.sourceName || file.fileName || 'upload').slice(0, 200)
    const displayName =
      String(file.displayName || '').trim() || originalName.replace(/\.[^.]+$/, '')
    const mimeType = String(file.mimeType || '').toLowerCase()
    uploads.push({
      buffer,
      displayName: displayName.slice(0, 120),
      originalName,
      mimeType,
    })
  }
  return uploads
}

async function persistUploads(
  uploads: Array<{
    buffer: Buffer
    displayName: string
    originalName: string
    mimeType: string
  }>,
  scope: {
    entityId: string
    entityContractId: string | null
    entityTaskId: string | null
  }
) {
  const created: Array<{ id: string; fileName: string | null; sourceName: string | null }> = []
  for (const file of uploads) {
    if (file.buffer.length > 12 * 1024 * 1024) {
      throw new Error(`檔案過大：${file.displayName}`)
    }

    const asPdf =
      file.mimeType === 'application/pdf' ||
      isPdfBuffer(file.buffer) ||
      /\.pdf$/i.test(file.originalName)

    if (asPdf) {
      if (file.buffer.length > MAX_PDF_BYTES) {
        throw new Error(
          `PDF 超過 ${Math.round(MAX_PDF_BYTES / (1024 * 1024))}MB：${file.displayName}`
        )
      }
      if (!isPdfBuffer(file.buffer)) {
        throw new Error(`不是有效的 PDF：${file.displayName}`)
      }
      const baseName = (file.displayName.replace(/\.pdf$/i, '') || 'document').slice(0, 80)
      const row = await prisma.attachment.create({
        data: {
          entityId: scope.entityId,
          entityContractId: scope.entityContractId,
          entityTaskId: scope.entityTaskId,
          fileUrl: pdfDataUrl(file.buffer),
          fileName: `${baseName}.pdf`,
          mimeType: 'application/pdf',
          size: file.buffer.length,
          sourceName: (file.originalName || `${baseName}.pdf`).slice(0, 200),
          note: [
            file.originalName && file.originalName !== file.displayName
              ? `來源 ${file.originalName}`
              : null,
            'application/pdf（原檔）',
          ]
            .filter(Boolean)
            .join(' · '),
        },
        select: { id: true, fileName: true, sourceName: true },
      })
      created.push(row)
      continue
    }

    const converted = await bufferToWebp(file.buffer)
    if (converted.size > MAX_ATTACHMENT_BYTES) {
      throw new Error(`壓縮後仍過大：${file.displayName}`)
    }
    const baseName = (file.displayName.replace(/\.[^.]+$/, '') || 'document').slice(0, 80)
    const ext =
      converted.mimeType === 'image/png'
        ? 'png'
        : converted.mimeType === 'image/jpeg'
          ? 'jpg'
          : 'webp'
    const row = await prisma.attachment.create({
      data: {
        entityId: scope.entityId,
        entityContractId: scope.entityContractId,
        entityTaskId: scope.entityTaskId,
        fileUrl: imageDataUrl(converted.buffer, converted.mimeType),
        fileName: `${baseName}.${ext}`,
        mimeType: converted.mimeType,
        size: converted.size,
        sourceName: file.displayName.slice(0, 200),
        note: [
          file.originalName !== file.displayName ? `來源 ${file.originalName}` : null,
          converted.width && converted.height
            ? `${converted.mimeType} ${converted.width}×${converted.height}`
            : converted.mimeType,
        ]
          .filter(Boolean)
          .join(' · '),
      },
      select: { id: true, fileName: true, sourceName: true },
    })
    created.push(row)
  }
  return created
}
