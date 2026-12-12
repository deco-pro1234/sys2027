'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { canCreateScheduleItem, requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'
import { scheduleKindLabel } from '@/lib/schedule'
import {
  enqueueNotify,
  notifyFinanceStaff,
  notifyProjectOpsGroup,
} from '@/lib/reminders/event-notify'
import { requireModule } from '@/lib/modules'
import {
  MAX_ATTACHMENT_BYTES,
  MAX_SCHEDULE_ATTACHMENTS,
  collectUploadBlobs,
  readScheduleForm,
} from './projects-shared'

/** Expected failures return `{ ok:false }` so production UI can show the real message (thrown errors become React #441). */
export type ScheduleActionResult = { ok: true } | { ok: false; error: string }

function scheduleFail(error: unknown): ScheduleActionResult {
  return {
    ok: false,
    error: error instanceof Error ? error.message : '操作失敗',
  }
}

export async function addProjectScheduleItem(
  projectId: string,
  formData: FormData
): Promise<ScheduleActionResult> {
  try {
    const session = await requireSession()
    await requireModule('projects')
    requireCapability(session, 'updateProjectLog')

    const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
    if (
      !canCreateScheduleItem(session, {
        updaterCanCreateScheduleItems: company?.updaterCanCreateScheduleItems ?? true,
      })
    ) {
      return { ok: false, error: '此角色未開放「新增工作行」（可於用戶設定開關）' }
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } })
    if (!project) return { ok: false, error: '項目不存在' }

    const data = readScheduleForm(formData)
    const maxSort = await prisma.scheduleItem.aggregate({
      where: { projectId },
      _max: { sortOrder: true },
    })

    const item = await prisma.scheduleItem.create({
      data: {
        projectId,
        kind: data.kind,
        title: data.title,
        location: data.location,
        notes: data.notes,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
      },
    })

    await writeAudit({
      entityType: 'ScheduleItem',
      entityId: item.id,
      projectId,
      action: 'CREATE',
      summary: `新增工作：${scheduleKindLabel(data.kind)} · ${data.title}`,
      actorId: session.userId,
    })

    enqueueNotify(() =>
      notifyProjectOpsGroup({
        projectId,
        eventKey: `schedule:create:${item.id}`,
        headline: `【排程新增】${project.code} ${project.title}`,
        lines: [`${scheduleKindLabel(data.kind)} · ${data.title}`],
        linkPath: `/projects/${projectId}`,
        actorName: session.name,
      })
    )

    revalidatePath(`/projects/${projectId}`)
    revalidatePath('/schedule')
    return { ok: true }
  } catch (err) {
    return scheduleFail(err)
  }
}

export async function updateProjectScheduleItem(
  projectId: string,
  itemId: string,
  formData: FormData
): Promise<ScheduleActionResult> {
  try {
    const session = await requireSession()
    await requireModule('projects')
    requireCapability(session, 'updateProjectLog')

    const existing = await prisma.scheduleItem.findFirst({
      where: { id: itemId, projectId },
    })
    if (!existing) return { ok: false, error: '工作項目不存在' }
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { code: true, title: true },
    })

    const data = readScheduleForm(formData)
    await prisma.scheduleItem.update({
      where: { id: itemId },
      data: {
        kind: data.kind,
        title: data.title,
        location: data.location,
        notes: data.notes,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
      },
    })

    await writeAudit({
      entityType: 'ScheduleItem',
      entityId: itemId,
      projectId,
      action: 'UPDATE',
      summary: `更新工作：${scheduleKindLabel(data.kind)} · ${data.title}`,
      actorId: session.userId,
    })

    const label = project ? `${project.code} ${project.title}` : projectId
    enqueueNotify(() =>
      notifyProjectOpsGroup({
        projectId,
        eventKey: `schedule:update:${itemId}:${Date.now()}`,
        headline: `【排程變更】${label}`,
        lines: [`更新：${scheduleKindLabel(data.kind)} · ${data.title}`],
        linkPath: `/projects/${projectId}`,
        actorName: session.name,
      })
    )

    revalidatePath(`/projects/${projectId}`)
    revalidatePath('/schedule')
    return { ok: true }
  } catch (err) {
    return scheduleFail(err)
  }
}

export async function toggleProjectScheduleComplete(projectId: string, itemId: string) {
  const session = await requireSession()
  await requireModule('projects')
  requireCapability(session, 'updateProjectLog')

  const existing = await prisma.scheduleItem.findFirst({
    where: { id: itemId, projectId },
  })
  if (!existing) throw new Error('工作項目不存在')
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { code: true, title: true },
  })

  const completedAt = existing.completedAt ? null : new Date()
  await prisma.scheduleItem.update({
    where: { id: itemId },
    data: { completedAt },
  })

  await writeAudit({
    entityType: 'ScheduleItem',
    entityId: itemId,
    projectId,
    action: completedAt ? 'COMPLETE' : 'REOPEN',
    summary: `${completedAt ? '完成' : '重開'}工作：${existing.title}`,
    actorId: session.userId,
  })

  const label = project ? `${project.code} ${project.title}` : projectId
  enqueueNotify(() =>
    notifyProjectOpsGroup({
      projectId,
      eventKey: `schedule:${completedAt ? 'complete' : 'reopen'}:${itemId}:${Date.now()}`,
      headline: `【排程變更】${label}`,
      lines: [`${completedAt ? '完成' : '重開'}：${existing.title}`],
      linkPath: `/projects/${projectId}`,
      actorName: session.name,
    })
  )

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/schedule')
}

export async function deleteProjectScheduleItem(projectId: string, itemId: string) {
  const session = await requireSession()
  await requireModule('projects')
  requireCapability(session, 'updateProjectLog')

  const existing = await prisma.scheduleItem.findFirst({
    where: { id: itemId, projectId },
  })
  if (!existing) throw new Error('工作項目不存在')
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { code: true, title: true },
  })

  await prisma.scheduleItem.delete({ where: { id: itemId } })

  await writeAudit({
    entityType: 'ScheduleItem',
    entityId: itemId,
    projectId,
    action: 'DELETE',
    summary: `刪除工作：${existing.title}`,
    actorId: session.userId,
  })

  enqueueNotify(async () => {
    const label = project ? `${project.code} ${project.title}` : projectId
    await notifyProjectOpsGroup({
      projectId,
      eventKey: `schedule:delete:${itemId}`,
      headline: `【排程刪除】${label}`,
      lines: [`已刪除工作：${existing.title}`],
      linkPath: `/projects/${projectId}`,
      actorName: session.name,
    })
    await notifyFinanceStaff({
      eventKey: `schedule:delete:${itemId}:fin`,
      headline: `【工作刪除】${label}`,
      lines: [`項目工作已刪除：${existing.title}`],
      linkPath: `/projects/${projectId}`,
      actorName: session.name,
      projectId,
    })
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/schedule')
}

export async function uploadScheduleItemAttachments(
  projectId: string,
  itemId: string,
  formData: FormData
) {
  const session = await requireSession()
  await requireModule('projects')
  requireCapability(session, 'updateProjectLog')

  const item = await prisma.scheduleItem.findFirst({
    where: { id: itemId, projectId },
    include: { _count: { select: { attachments: true } } },
  })
  if (!item) throw new Error('工作項目不存在')

  const { bufferToWebp, imageDataUrl } = await import('@/lib/media/server-webp')
  const files = collectUploadBlobs(formData)
  const sourceNames = formData.getAll('sourceNames').map((v) => String(v || ''))
  if (files.length === 0) {
    throw new Error('請選擇檔案（未收到上傳內容，請再試一次）')
  }

  if (item._count.attachments + files.length > MAX_SCHEDULE_ATTACHMENTS) {
    throw new Error(`每項工作最多 ${MAX_SCHEDULE_ATTACHMENTS} 張附件`)
  }

  let saved = 0
  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      const raw = Buffer.from(await file.blob.arrayBuffer())
      if (raw.length > 12 * 1024 * 1024) {
        throw new Error(`檔案過大：${file.name}`)
      }
      let converted
      try {
        converted = await bufferToWebp(raw)
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        throw new Error(`無法處理圖片（${sourceNames[i] || file.name}）：${msg}`)
      }
      if (converted.size > MAX_ATTACHMENT_BYTES) {
        throw new Error(`壓縮後仍過大：${file.name}`)
      }
      const sourceName = sourceNames[i] || file.name
      const baseName = (sourceName.replace(/\.[^.]+$/, '') || 'drawing').slice(0, 80)
      const ext =
        converted.mimeType === 'image/png'
          ? 'png'
          : converted.mimeType === 'image/jpeg'
            ? 'jpg'
            : 'webp'
      await prisma.attachment.create({
        data: {
          projectId,
          scheduleItemId: itemId,
          fileUrl: imageDataUrl(converted.buffer, converted.mimeType),
          fileName: `${baseName}.${ext}`,
          mimeType: converted.mimeType,
          size: converted.size,
          sourceName: sourceName.slice(0, 200),
          note:
            converted.width && converted.height
              ? `${converted.mimeType} ${converted.width}×${converted.height}`
              : converted.mimeType,
        },
      })
      saved += 1
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (/scheduleItemId|Unknown argument|column .* does not exist/i.test(msg)) {
      throw new Error('資料庫尚未更新（請部署 migration：schedule_item_attachments）')
    }
    throw err instanceof Error ? err : new Error(msg)
  }

  await writeAudit({
    entityType: 'ScheduleItem',
    entityId: itemId,
    projectId,
    action: 'ATTACH',
    summary: `工作附件＋${saved}（WebP）：${item.title}`,
    actorId: session.userId,
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath(`/schedule/items/${itemId}/print`)
  revalidatePath('/schedule')
}

export async function deleteScheduleItemAttachment(
  projectId: string,
  itemId: string,
  attachmentId: string
) {
  const session = await requireSession()
  await requireModule('projects')
  requireCapability(session, 'updateProjectLog')

  const existing = await prisma.attachment.findFirst({
    where: { id: attachmentId, scheduleItemId: itemId, projectId },
  })
  if (!existing) throw new Error('附件不存在')

  await prisma.attachment.delete({ where: { id: attachmentId } })

  await writeAudit({
    entityType: 'Attachment',
    entityId: attachmentId,
    projectId,
    action: 'DELETE',
    summary: `刪除工作附件：${existing.fileName || attachmentId}`,
    actorId: session.userId,
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath(`/schedule/items/${itemId}/print`)
  revalidatePath('/schedule')
}
