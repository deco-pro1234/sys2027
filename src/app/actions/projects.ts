'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireSession } from '@/lib/auth'
import { requireCapability } from '@/lib/roles'
import { writeAudit } from '@/lib/audit'

export async function addProjectUpdate(projectId: string, formData: FormData) {
  const session = await requireSession()
  requireCapability(session, 'updateProjectLog')

  const body = String(formData.get('body') || '').trim()
  if (!body) throw new Error('請輸入日誌內容')

  const project = await prisma.project.findUnique({ where: { id: projectId } })
  if (!project) throw new Error('項目不存在')

  const update = await prisma.projectUpdate.create({
    data: {
      projectId,
      authorId: session.userId,
      body,
    },
  })

  await writeAudit({
    entityType: 'ProjectUpdate',
    entityId: update.id,
    projectId,
    action: 'CREATE',
    summary: `項目日誌：${body.slice(0, 80)}`,
    actorId: session.userId,
  })

  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/projects')
}
