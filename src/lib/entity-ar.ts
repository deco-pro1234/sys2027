import { prisma } from '@/lib/prisma'
import { listEntitySubtreeIds } from '@/lib/entity-tree'
import {
  customerArTotals,
  displayCompanyName,
  mapCustomerArProjects,
  type CustomerArStatement,
} from '@/lib/customer-ar'

/** Contact ids linked to this entity and descendants. */
export async function listEntityLinkedCustomerIds(entityId: string): Promise<string[]> {
  const subtreeIds = await listEntitySubtreeIds(entityId)
  const rows = await prisma.entityContact.findMany({
    where: { entityId: { in: subtreeIds } },
    select: { customerId: true },
  })
  return [...new Set(rows.map((r) => r.customerId))]
}

export async function listEntityArProjectIds(entityId: string): Promise<string[]> {
  const customerIds = await listEntityLinkedCustomerIds(entityId)
  if (!customerIds.length) return []
  const projects = await prisma.project.findMany({
    where: { customerId: { in: customerIds } },
    select: { id: true },
  })
  return projects.map((p) => p.id)
}

/** AR for projects whose customer is linked to this entity (incl. descendants). */
export async function loadEntityArStatement(
  entityId: string
): Promise<CustomerArStatement | null> {
  const entity = await prisma.entity.findUnique({
    where: { id: entityId },
    select: { id: true, name: true, code: true },
  })
  if (!entity) return null

  const customerIds = await listEntityLinkedCustomerIds(entityId)
  const contacts = customerIds.length
    ? await prisma.customer.findMany({
        where: { id: { in: customerIds } },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          companyName: true,
          title: true,
          phone: true,
          email: true,
          projects: {
            include: {
              receivables: { orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] },
              customer: { select: { name: true, companyName: true } },
              owner: { select: { name: true } },
              scheduleItems: {
                where: { kind: 'SET' },
                select: { kind: true, startsAt: true },
                orderBy: { startsAt: 'asc' },
                take: 1,
              },
            },
            orderBy: { updatedAt: 'desc' },
          },
        },
      })
    : []

  const projects = mapCustomerArProjects(contacts.flatMap((c) => c.projects))
  const byId = new Map(projects.map((p) => [p.projectId, p]))
  const uniqueProjects = [...byId.values()].sort((a, b) => a.code.localeCompare(b.code))
  const t = customerArTotals(uniqueProjects)

  return {
    scope: 'entity',
    title: entity.name,
    subtitle: `實體 · ${contacts.length} 位通訊錄聯絡人`,
    contacts: contacts.map((c) => ({
      id: c.id,
      name: c.name,
      companyName: displayCompanyName(c.companyName),
      title: c.title,
      phone: c.phone,
      email: c.email,
    })),
    projects: uniqueProjects,
    ...t,
    companyName: entity.name,
  }
}
