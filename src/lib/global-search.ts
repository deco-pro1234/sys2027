import type { SessionUser } from '@/lib/auth'
import { isEntityStaff } from '@/lib/entities'
import { buildEntityDetailTabHref } from '@/lib/entity-detail-tabs'
import { loadEntityForestForUser } from '@/lib/entity-tree'
import { formatHkd } from '@/lib/money'
import { isModuleActive } from '@/lib/modules'
import { prisma } from '@/lib/prisma'
import { can, canCreateLedger, canUsePersonalWorkspace } from '@/lib/roles'
import { formatHkDate } from '@/lib/working-days'

export type GlobalSearchKind =
  | 'project'
  | 'quote'
  | 'order'
  | 'contact'
  | 'entity'
  | 'entity_task'
  | 'entity_contract'
  | 'schedule'
  | 'change_order'
  | 'project_update'
  | 'receivable'
  | 'payment'
  | 'ledger'
  | 'attachment'
  | 'personal_note'
  | 'personal_ledger'

export type GlobalSearchHit = {
  id: string
  kind: GlobalSearchKind
  kindLabel: string
  title: string
  subtitle: string
  href: string
  score: number
}

const KIND_LABEL: Record<GlobalSearchKind, string> = {
  project: '項目',
  quote: '報價',
  order: '訂單',
  contact: '聯絡人',
  entity: '實體',
  entity_task: '實體事項',
  entity_contract: '實體合約',
  schedule: '排程',
  change_order: '後加項',
  project_update: '項目更新',
  receivable: '應收',
  payment: '收款',
  ledger: 'Ledger',
  attachment: '附件',
  personal_note: '個人記事',
  personal_ledger: '私人帳',
}

export function normalizeSearchQuery(raw: string) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

/** Higher is better: exact → prefix → contains. */
export function scoreMatch(query: string, ...haystacks: Array<string | null | undefined>) {
  const q = normalizeSearchQuery(query)
  if (!q) return 0
  let best = 0
  for (const raw of haystacks) {
    const s = normalizeSearchQuery(String(raw || ''))
    if (!s) continue
    if (s === q) best = Math.max(best, 100)
    else if (s.startsWith(q)) best = Math.max(best, 80)
    else if (s.includes(q)) best = Math.max(best, 55)
  }
  const qDigits = q.replace(/\D/g, '')
  if (qDigits.length >= 4) {
    for (const raw of haystacks) {
      const digits = String(raw || '').replace(/\D/g, '')
      if (!digits) continue
      if (digits === qDigits) best = Math.max(best, 95)
      else if (digits.includes(qDigits)) best = Math.max(best, 60)
    }
  }
  return best
}

function snippet(text: string, max = 48) {
  const t = String(text || '').trim()
  if (!t) return ''
  return t.length > max ? `${t.slice(0, max)}…` : t
}

function hit(
  kind: GlobalSearchKind,
  id: string,
  title: string,
  subtitle: string,
  href: string,
  score: number
): GlobalSearchHit {
  return { id, kind, kindLabel: KIND_LABEL[kind], title, subtitle, href, score }
}

function collectEntityIds(
  nodes: Array<{ id: string; children: unknown[] }>
): string[] {
  const out: string[] = []
  const walk = (list: Array<{ id: string; children: unknown[] }>) => {
    for (const n of list) {
      out.push(n.id)
      walk(n.children as Array<{ id: string; children: unknown[] }>)
    }
  }
  walk(nodes)
  return out
}

/**
 * Permission-aware global search across business records the user can see,
 * plus personal notes / private ledger when the personal module + seat are on.
 * Uses case-insensitive substring match + local ranking (fuzzy-lite).
 */
export async function runGlobalSearch(
  actor: SessionUser,
  rawQuery: string,
  opts?: { take?: number; perKind?: number }
): Promise<GlobalSearchHit[]> {
  const query = String(rawQuery || '').trim()
  if (query.length < 1) return []

  const take = Math.min(Math.max(opts?.take ?? 40, 1), 80)
  const perKind = Math.min(Math.max(opts?.perKind ?? 10, 1), 30)
  const hits: GlobalSearchHit[] = []

  const [projectsOn, quotesOn, contactsOn, financeOn, entitiesOn, personalOn] =
    await Promise.all([
      isModuleActive('projects'),
      isModuleActive('quotes'),
      isModuleActive('contacts'),
      isModuleActive('finance'),
      isModuleActive('entities'),
      isModuleActive('personal'),
    ])

  const tasks: Array<Promise<void>> = []

  let allowedEntityIds: string[] | null = null
  async function entityScopeIds() {
    if (allowedEntityIds) return allowedEntityIds
    if (!entitiesOn || !can(actor, 'viewEntities')) {
      allowedEntityIds = []
      return allowedEntityIds
    }
    const forest = await loadEntityForestForUser({
      staff: isEntityStaff(actor),
      userId: actor.userId,
    })
    allowedEntityIds = collectEntityIds(forest)
    return allowedEntityIds
  }

  if (projectsOn && can(actor, 'viewProjects')) {
    tasks.push(
      (async () => {
        const rows = await prisma.project.findMany({
          where: {
            OR: [
              { code: { contains: query, mode: 'insensitive' } },
              { title: { contains: query, mode: 'insensitive' } },
              { notes: { contains: query, mode: 'insensitive' } },
              { customer: { name: { contains: query, mode: 'insensitive' } } },
              {
                customer: {
                  companyName: { contains: query, mode: 'insensitive' },
                },
              },
            ],
          },
          take: perKind,
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            code: true,
            title: true,
            status: true,
            notes: true,
            customer: { select: { name: true, companyName: true } },
          },
        })
        for (const r of rows) {
          const cust = r.customer?.companyName || r.customer?.name || ''
          const score = scoreMatch(query, r.code, r.title, r.notes, cust)
          if (score <= 0) continue
          hits.push(
            hit(
              'project',
              r.id,
              `${r.code} ${r.title}`,
              [r.status, cust].filter(Boolean).join(' · '),
              `/projects/${r.id}`,
              score
            )
          )
        }
      })()
    )

    tasks.push(
      (async () => {
        const rows = await prisma.scheduleItem.findMany({
          where: {
            AND: [
              { projectId: { not: null } },
              {
                OR: [
                  { title: { contains: query, mode: 'insensitive' } },
                  { location: { contains: query, mode: 'insensitive' } },
                  { notes: { contains: query, mode: 'insensitive' } },
                ],
              },
            ],
          },
          take: perKind,
          orderBy: { startsAt: 'desc' },
          select: {
            id: true,
            title: true,
            location: true,
            notes: true,
            kind: true,
            projectId: true,
            project: { select: { code: true, title: true } },
          },
        })
        for (const r of rows) {
          if (!r.projectId || !r.project) continue
          const score = scoreMatch(query, r.title, r.location, r.notes, r.project.code)
          if (score <= 0) continue
          hits.push(
            hit(
              'schedule',
              r.id,
              r.title,
              [r.project.code, r.location, r.kind].filter(Boolean).join(' · '),
              `/projects/${r.projectId}?tab=work`,
              score
            )
          )
        }
      })()
    )

    tasks.push(
      (async () => {
        const rows = await prisma.changeOrder.findMany({
          where: {
            OR: [
              { number: { contains: query, mode: 'insensitive' } },
              { title: { contains: query, mode: 'insensitive' } },
              { description: { contains: query, mode: 'insensitive' } },
              {
                lines: {
                  some: {
                    description: { contains: query, mode: 'insensitive' },
                  },
                },
              },
            ],
          },
          take: perKind,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            number: true,
            title: true,
            status: true,
            description: true,
            projectId: true,
            project: { select: { code: true } },
            lines: {
              where: {
                description: { contains: query, mode: 'insensitive' },
              },
              take: 2,
              select: { description: true },
            },
          },
        })
        for (const r of rows) {
          const lineSnippets = r.lines.map((l) => l.description)
          const score = scoreMatch(
            query,
            r.number,
            r.title,
            r.description,
            ...lineSnippets
          )
          if (score <= 0) continue
          const lineHint = lineSnippets[0] ? `明細：${snippet(lineSnippets[0], 40)}` : ''
          hits.push(
            hit(
              'change_order',
              r.id,
              `${r.number} ${r.title}`,
              [r.project.code, r.status, lineHint].filter(Boolean).join(' · '),
              `/projects/${r.projectId}?tab=changes`,
              score
            )
          )
        }
      })()
    )

    tasks.push(
      (async () => {
        const rows = await prisma.projectUpdate.findMany({
          where: {
            body: { contains: query, mode: 'insensitive' },
          },
          take: perKind,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            body: true,
            projectId: true,
            project: { select: { code: true, title: true } },
            author: { select: { name: true } },
          },
        })
        for (const r of rows) {
          const score = scoreMatch(query, r.body, r.project.code, r.project.title)
          if (score <= 0) continue
          hits.push(
            hit(
              'project_update',
              r.id,
              snippet(r.body, 56) || '項目更新',
              [r.project.code, r.author?.name].filter(Boolean).join(' · '),
              `/projects/${r.projectId}`,
              score
            )
          )
        }
      })()
    )

    tasks.push(
      (async () => {
        const rows = await prisma.receivable.findMany({
          where: {
            OR: [
              { label: { contains: query, mode: 'insensitive' } },
              { notes: { contains: query, mode: 'insensitive' } },
              { project: { code: { contains: query, mode: 'insensitive' } } },
              { project: { title: { contains: query, mode: 'insensitive' } } },
            ],
          },
          take: perKind,
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            label: true,
            notes: true,
            status: true,
            amount: true,
            projectId: true,
            project: { select: { code: true } },
          },
        })
        for (const r of rows) {
          const score = scoreMatch(query, r.label, r.notes, r.project.code)
          if (score <= 0) continue
          hits.push(
            hit(
              'receivable',
              r.id,
              r.label,
              [r.project.code, r.status, formatHkd(r.amount)].filter(Boolean).join(' · '),
              `/projects/${r.projectId}?tab=receivables`,
              score
            )
          )
        }
      })()
    )
  }

  if (quotesOn && can(actor, 'viewQuotes')) {
    tasks.push(
      (async () => {
        const rows = await prisma.quote.findMany({
          where: {
            OR: [
              { number: { contains: query, mode: 'insensitive' } },
              { title: { contains: query, mode: 'insensitive' } },
              { location: { contains: query, mode: 'insensitive' } },
              { notes: { contains: query, mode: 'insensitive' } },
              { terms: { contains: query, mode: 'insensitive' } },
              { paymentMethod: { contains: query, mode: 'insensitive' } },
              { customer: { name: { contains: query, mode: 'insensitive' } } },
              {
                customer: {
                  companyName: { contains: query, mode: 'insensitive' },
                },
              },
              {
                lines: {
                  some: {
                    description: { contains: query, mode: 'insensitive' },
                  },
                },
              },
            ],
          },
          take: perKind,
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            number: true,
            title: true,
            status: true,
            location: true,
            notes: true,
            terms: true,
            paymentMethod: true,
            customer: { select: { name: true, companyName: true } },
            lines: {
              where: {
                description: { contains: query, mode: 'insensitive' },
              },
              take: 3,
              orderBy: { sortOrder: 'asc' },
              select: { description: true },
            },
          },
        })
        for (const r of rows) {
          const cust = r.customer?.companyName || r.customer?.name || ''
          const lineSnippets = r.lines.map((l) => l.description)
          const score = scoreMatch(
            query,
            r.number,
            r.title,
            r.location,
            r.notes,
            r.terms,
            r.paymentMethod,
            cust,
            ...lineSnippets
          )
          if (score <= 0) continue
          const lineHint = lineSnippets[0]
            ? `明細：${snippet(lineSnippets[0])}`
            : ''
          hits.push(
            hit(
              'quote',
              r.id,
              `${r.number} ${r.title}`,
              [r.status, cust, r.location, lineHint].filter(Boolean).join(' · '),
              `/quotes/${r.id}`,
              score
            )
          )
        }
      })()
    )

    tasks.push(
      (async () => {
        const rows = await prisma.order.findMany({
          where: {
            OR: [
              { number: { contains: query, mode: 'insensitive' } },
              { title: { contains: query, mode: 'insensitive' } },
              { notes: { contains: query, mode: 'insensitive' } },
              { customer: { name: { contains: query, mode: 'insensitive' } } },
              {
                customer: {
                  companyName: { contains: query, mode: 'insensitive' },
                },
              },
            ],
          },
          take: perKind,
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            number: true,
            title: true,
            status: true,
            notes: true,
            quoteId: true,
            project: { select: { id: true, code: true } },
            customer: { select: { name: true, companyName: true } },
          },
        })
        for (const r of rows) {
          const cust = r.customer?.companyName || r.customer?.name || ''
          const score = scoreMatch(query, r.number, r.title, r.notes, cust)
          if (score <= 0) continue
          const href = r.project?.id
            ? `/projects/${r.project.id}`
            : r.quoteId
              ? `/quotes/${r.quoteId}`
              : '/quotes'
          hits.push(
            hit(
              'order',
              r.id,
              `${r.number} ${r.title}`,
              [r.status, cust, r.project?.code].filter(Boolean).join(' · '),
              href,
              score
            )
          )
        }
      })()
    )
  }

  if (contactsOn && can(actor, 'manageContacts')) {
    tasks.push(
      (async () => {
        const rows = await prisma.customer.findMany({
          where: {
            OR: [
              { name: { contains: query, mode: 'insensitive' } },
              { companyName: { contains: query, mode: 'insensitive' } },
              { phone: { contains: query } },
              { email: { contains: query, mode: 'insensitive' } },
              { address: { contains: query, mode: 'insensitive' } },
              { note: { contains: query, mode: 'insensitive' } },
              { title: { contains: query, mode: 'insensitive' } },
            ],
          },
          take: perKind,
          orderBy: [{ companyName: 'asc' }, { name: 'asc' }],
          select: {
            id: true,
            name: true,
            companyName: true,
            phone: true,
            email: true,
            title: true,
            note: true,
            address: true,
          },
        })
        for (const r of rows) {
          const score = scoreMatch(
            query,
            r.name,
            r.companyName,
            r.phone,
            r.email,
            r.note,
            r.address,
            r.title
          )
          if (score <= 0) continue
          hits.push(
            hit(
              'contact',
              r.id,
              r.companyName ? `${r.companyName} · ${r.name}` : r.name,
              [r.title, r.phone, r.email].filter(Boolean).join(' · ') || '無聯絡資料',
              `/contacts/${r.id}`,
              score
            )
          )
        }
      })()
    )
  }

  if (entitiesOn && can(actor, 'viewEntities')) {
    tasks.push(
      (async () => {
        const allowed = await entityScopeIds()
        if (!allowed.length && !isEntityStaff(actor)) return

        const entityFilter =
          allowed.length > 0
            ? { id: { in: allowed } }
            : isEntityStaff(actor)
              ? {}
              : { id: '__none__' }

        const rows = await prisma.entity.findMany({
          where: {
            AND: [
              entityFilter,
              {
                OR: [
                  { name: { contains: query, mode: 'insensitive' } },
                  { code: { contains: query, mode: 'insensitive' } },
                  { note: { contains: query, mode: 'insensitive' } },
                ],
              },
            ],
          },
          take: perKind,
          orderBy: { updatedAt: 'desc' },
          select: { id: true, name: true, code: true, status: true, note: true, depth: true },
        })
        for (const r of rows) {
          const score = scoreMatch(query, r.name, r.code, r.note)
          if (score <= 0) continue
          hits.push(
            hit(
              'entity',
              r.id,
              r.code ? `${r.name}（${r.code}）` : r.name,
              [r.status, `層級 ${r.depth}`].join(' · '),
              `/entities/${r.id}`,
              score
            )
          )
        }
      })()
    )

    tasks.push(
      (async () => {
        const allowed = await entityScopeIds()
        if (!allowed.length && !isEntityStaff(actor)) return
        const entityIdFilter =
          allowed.length > 0
            ? { entityId: { in: allowed } }
            : isEntityStaff(actor)
              ? {}
              : { entityId: '__none__' }

        const rows = await prisma.entityTask.findMany({
          where: {
            AND: [
              entityIdFilter,
              {
                OR: [
                  { title: { contains: query, mode: 'insensitive' } },
                  { content: { contains: query, mode: 'insensitive' } },
                ],
              },
            ],
          },
          take: perKind,
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            title: true,
            content: true,
            status: true,
            entityId: true,
            entity: { select: { name: true, code: true } },
          },
        })
        for (const r of rows) {
          const score = scoreMatch(query, r.title, r.content, r.entity.name, r.entity.code)
          if (score <= 0) continue
          hits.push(
            hit(
              'entity_task',
              r.id,
              r.title,
              [r.entity.code || r.entity.name, r.status, snippet(r.content || '', 36)]
                .filter(Boolean)
                .join(' · '),
              buildEntityDetailTabHref(r.entityId, 'tasks'),
              score
            )
          )
        }
      })()
    )

    tasks.push(
      (async () => {
        const allowed = await entityScopeIds()
        if (!allowed.length && !isEntityStaff(actor)) return
        const entityIdFilter =
          allowed.length > 0
            ? { entityId: { in: allowed } }
            : isEntityStaff(actor)
              ? {}
              : { entityId: '__none__' }

        const rows = await prisma.entityContract.findMany({
          where: {
            AND: [
              entityIdFilter,
              {
                OR: [
                  { title: { contains: query, mode: 'insensitive' } },
                  { counterparty: { contains: query, mode: 'insensitive' } },
                  { note: { contains: query, mode: 'insensitive' } },
                ],
              },
            ],
          },
          take: perKind,
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            title: true,
            counterparty: true,
            note: true,
            status: true,
            entityId: true,
            entity: { select: { name: true, code: true } },
          },
        })
        for (const r of rows) {
          const score = scoreMatch(
            query,
            r.title,
            r.counterparty,
            r.note,
            r.entity.name,
            r.entity.code
          )
          if (score <= 0) continue
          hits.push(
            hit(
              'entity_contract',
              r.id,
              r.title,
              [r.entity.code || r.entity.name, r.status, r.counterparty]
                .filter(Boolean)
                .join(' · '),
              buildEntityDetailTabHref(r.entityId, 'contracts'),
              score
            )
          )
        }
      })()
    )
  }

  if (financeOn && (can(actor, 'viewFinance') || canCreateLedger(actor))) {
    tasks.push(
      (async () => {
        const ownOnly = !can(actor, 'viewFinance') && canCreateLedger(actor)
        const rows = await prisma.ledgerEntry.findMany({
          where: {
            AND: [
              ownOnly ? { createdById: actor.userId } : {},
              {
                OR: [
                  { content: { contains: query, mode: 'insensitive' } },
                  { note: { contains: query, mode: 'insensitive' } },
                  { category: { contains: query, mode: 'insensitive' } },
                  { paymentMethod: { contains: query, mode: 'insensitive' } },
                ],
              },
            ],
          },
          take: perKind,
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          select: {
            id: true,
            type: true,
            amount: true,
            content: true,
            note: true,
            category: true,
            paymentMethod: true,
            projectId: true,
            project: { select: { code: true } },
          },
        })
        for (const r of rows) {
          const score = scoreMatch(
            query,
            r.content,
            r.note,
            r.category,
            r.paymentMethod
          )
          if (score <= 0) continue
          const href = r.projectId
            ? `/projects/${r.projectId}?tab=receivables`
            : '/finance'
          hits.push(
            hit(
              'ledger',
              r.id,
              r.content || r.category || `${r.type} ${formatHkd(r.amount)}`,
              [r.project?.code, r.type, r.category, r.paymentMethod, r.note]
                .filter(Boolean)
                .join(' · '),
              href,
              score
            )
          )
        }
      })()
    )

    if (can(actor, 'viewFinance') || projectsOn) {
      tasks.push(
        (async () => {
          const rows = await prisma.payment.findMany({
            where: {
              AND: [
                { voidedAt: null },
                {
                  OR: [
                    { method: { contains: query, mode: 'insensitive' } },
                    { note: { contains: query, mode: 'insensitive' } },
                    {
                      receivable: {
                        label: { contains: query, mode: 'insensitive' },
                      },
                    },
                    {
                      receivable: {
                        project: {
                          code: { contains: query, mode: 'insensitive' },
                        },
                      },
                    },
                  ],
                },
              ],
            },
            take: perKind,
            orderBy: { paidAt: 'desc' },
            select: {
              id: true,
              amount: true,
              method: true,
              note: true,
              paidAt: true,
              receivable: {
                select: {
                  label: true,
                  projectId: true,
                  project: { select: { code: true } },
                },
              },
            },
          })
          for (const r of rows) {
            const score = scoreMatch(
              query,
              r.method,
              r.note,
              r.receivable.label,
              r.receivable.project.code
            )
            if (score <= 0) continue
            hits.push(
              hit(
                'payment',
                r.id,
                `${formatHkd(r.amount)} · ${r.receivable.label}`,
                [
                  r.receivable.project.code,
                  r.method,
                  formatHkDate(r.paidAt),
                  r.note,
                ]
                  .filter(Boolean)
                  .join(' · '),
                `/projects/${r.receivable.projectId}?tab=receivables`,
                score
              )
            )
          }
        })()
      )
    }
  }

  // Attachments / documents (projects, schedule, ledger, entity docs)
  if (
    (projectsOn && can(actor, 'viewProjects')) ||
    (financeOn && (can(actor, 'viewFinance') || canCreateLedger(actor))) ||
    (entitiesOn && can(actor, 'viewEntities'))
  ) {
    tasks.push(
      (async () => {
        const allowed =
          entitiesOn && can(actor, 'viewEntities') ? await entityScopeIds() : []
        const orScopes: Array<Record<string, unknown>> = []
        if (projectsOn && can(actor, 'viewProjects')) {
          orScopes.push({ projectId: { not: null } })
          orScopes.push({ scheduleItemId: { not: null } })
          orScopes.push({ quoteId: { not: null } })
        }
        if (financeOn && (can(actor, 'viewFinance') || canCreateLedger(actor))) {
          orScopes.push({ ledgerEntryId: { not: null } })
        }
        if (entitiesOn && can(actor, 'viewEntities')) {
          if (allowed.length || isEntityStaff(actor)) {
            orScopes.push(
              allowed.length
                ? { entityId: { in: allowed } }
                : { entityId: { not: null } }
            )
          }
        }
        if (!orScopes.length) return

        const rows = await prisma.attachment.findMany({
          where: {
            AND: [
              { OR: orScopes },
              {
                OR: [
                  { fileName: { contains: query, mode: 'insensitive' } },
                  { sourceName: { contains: query, mode: 'insensitive' } },
                  { note: { contains: query, mode: 'insensitive' } },
                ],
              },
            ],
          },
          take: perKind,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            fileName: true,
            sourceName: true,
            note: true,
            projectId: true,
            quoteId: true,
            scheduleItemId: true,
            ledgerEntryId: true,
            entityId: true,
            entityContractId: true,
            entityTaskId: true,
            project: { select: { code: true } },
            entity: { select: { name: true, code: true } },
          },
        })
        for (const r of rows) {
          const label = r.sourceName || r.fileName || r.note || r.id
          const score = scoreMatch(query, r.fileName, r.sourceName, r.note)
          if (score <= 0) continue
          let href = '/search'
          if (r.entityId) {
            href = r.entityContractId
              ? buildEntityDetailTabHref(r.entityId, 'contracts')
              : r.entityTaskId
                ? buildEntityDetailTabHref(r.entityId, 'tasks')
                : buildEntityDetailTabHref(r.entityId, 'documents')
          } else if (r.projectId) {
            href = `/projects/${r.projectId}`
          } else if (r.quoteId) {
            href = `/quotes/${r.quoteId}`
          } else if (r.ledgerEntryId) {
            href = '/finance'
          }
          hits.push(
            hit(
              'attachment',
              r.id,
              label,
              [
                r.project?.code,
                r.entity?.code || r.entity?.name,
                snippet(r.note || '', 28),
              ]
                .filter(Boolean)
                .join(' · '),
              href,
              score
            )
          )
        }
      })()
    )
  }

  if (personalOn && canUsePersonalWorkspace(actor)) {
    tasks.push(
      (async () => {
        const rows = await prisma.personalNote.findMany({
          where: {
            userId: actor.userId,
            OR: [
              { title: { contains: query, mode: 'insensitive' } },
              { body: { contains: query, mode: 'insensitive' } },
            ],
          },
          take: perKind,
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            title: true,
            body: true,
            dueAt: true,
            completedAt: true,
          },
        })
        for (const r of rows) {
          const score = scoreMatch(query, r.title, r.body)
          if (score <= 0) continue
          hits.push(
            hit(
              'personal_note',
              r.id,
              r.title,
              [
                r.completedAt ? '已完成' : '未完成',
                r.dueAt ? `到期 ${formatHkDate(r.dueAt)}` : '',
                snippet(r.body || '', 40),
              ]
                .filter(Boolean)
                .join(' · '),
              '/personal?tab=notes',
              score
            )
          )
        }
      })()
    )

    tasks.push(
      (async () => {
        const rows = await prisma.personalLedgerEntry.findMany({
          where: {
            userId: actor.userId,
            OR: [
              { category: { contains: query, mode: 'insensitive' } },
              { note: { contains: query, mode: 'insensitive' } },
            ],
          },
          take: perKind,
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          select: {
            id: true,
            type: true,
            amount: true,
            category: true,
            note: true,
            date: true,
          },
        })
        for (const r of rows) {
          const score = scoreMatch(query, r.category, r.note)
          if (score <= 0) continue
          hits.push(
            hit(
              'personal_ledger',
              r.id,
              r.category || `${r.type === 'INCOME' ? '收入' : '支出'} ${formatHkd(r.amount)}`,
              [
                r.type === 'INCOME' ? '收入' : '支出',
                formatHkd(r.amount),
                formatHkDate(r.date),
                r.note,
              ]
                .filter(Boolean)
                .join(' · '),
              '/personal?tab=ledger',
              score
            )
          )
        }
      })()
    )
  }

  await Promise.all(tasks)

  hits.sort(
    (a, b) => b.score - a.score || a.kindLabel.localeCompare(b.kindLabel, 'zh-HK')
  )
  return hits.slice(0, take)
}

export function searchPagePath(query?: string) {
  const q = String(query || '').trim()
  return q ? `/search?q=${encodeURIComponent(q)}` : '/search'
}
