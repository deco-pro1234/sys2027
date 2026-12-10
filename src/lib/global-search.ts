import type { SessionUser } from '@/lib/auth'
import { isEntityStaff } from '@/lib/entities'
import { loadEntityForestForUser } from '@/lib/entity-tree'
import { isModuleActive } from '@/lib/modules'
import { prisma } from '@/lib/prisma'
import { can, canCreateLedger } from '@/lib/roles'

export type GlobalSearchKind =
  | 'project'
  | 'quote'
  | 'contact'
  | 'entity'
  | 'schedule'
  | 'change_order'
  | 'ledger'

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
  contact: '聯絡人',
  entity: '實體',
  schedule: '排程',
  change_order: '後加項',
  ledger: 'Ledger',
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
  // Phone-ish: digits only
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
 * Permission-aware global search across projects, quotes (incl. line descriptions),
 * contacts, entities, schedule items, change orders, and ledger (when allowed).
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
  const perKind = Math.min(Math.max(opts?.perKind ?? 12, 1), 30)
  const hits: GlobalSearchHit[] = []

  const [projectsOn, quotesOn, financeOn, entitiesOn] = await Promise.all([
    isModuleActive('projects'),
    isModuleActive('quotes'),
    isModuleActive('finance'),
    isModuleActive('entities'),
  ])

  const tasks: Array<Promise<void>> = []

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
          const lineHint = lineSnippets[0]
            ? `明細：${lineSnippets[0].slice(0, 40)}${
                lineSnippets[0].length > 40 ? '…' : ''
              }`
            : ''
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
              { customer: { name: { contains: query, mode: 'insensitive' } } },
              {
                customer: {
                  companyName: { contains: query, mode: 'insensitive' },
                },
              },
              // 工作項目／明細描述（例如「地膠」）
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
            cust,
            ...lineSnippets
          )
          if (score <= 0) continue
          const lineHint = lineSnippets[0]
            ? `明細：${lineSnippets[0].slice(0, 48)}${
                lineSnippets[0].length > 48 ? '…' : ''
              }`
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
  }

  if ((await isModuleActive('contacts')) && can(actor, 'manageContacts')) {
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
            r.address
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
        const forest = await loadEntityForestForUser({
          staff: isEntityStaff(actor),
          userId: actor.userId,
        })
        const allowed = new Set(collectEntityIds(forest))
        if (!allowed.size && !isEntityStaff(actor)) return

        const rows = await prisma.entity.findMany({
          where: {
            AND: [
              allowed.size
                ? { id: { in: [...allowed] } }
                : isEntityStaff(actor)
                  ? {}
                  : { id: '__none__' },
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
            projectId: true,
            project: { select: { code: true } },
          },
        })
        for (const r of rows) {
          const score = scoreMatch(query, r.content, r.note, r.category)
          if (score <= 0) continue
          const href = r.projectId
            ? `/projects/${r.projectId}?tab=receivables`
            : '/finance'
          hits.push(
            hit(
              'ledger',
              r.id,
              r.content || r.category || `${r.type} ${r.amount}`,
              [r.project?.code, r.type, r.category, r.note].filter(Boolean).join(' · '),
              href,
              score
            )
          )
        }
      })()
    )
  }

  await Promise.all(tasks)

  hits.sort((a, b) => b.score - a.score || a.kindLabel.localeCompare(b.kindLabel, 'zh-HK'))
  return hits.slice(0, take)
}

export function searchPagePath(query?: string) {
  const q = String(query || '').trim()
  return q ? `/search?q=${encodeURIComponent(q)}` : '/search'
}
