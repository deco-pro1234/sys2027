import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { ProjectStatus } from '@prisma/client'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { listStaffOptions } from '@/lib/staff'
import {
  PROJECT_LIST_FILTERS,
  PROJECT_STATUS_LABELS,
  parseProjectListFilter,
  projectStatusesForFilter,
} from '@/lib/project-status'
import ProjectListCard from '@/components/ProjectListCard'
import ProjectCreateForm from '@/components/ProjectCreateForm'
import CollapsibleCreatePanel from '@/components/CollapsibleCreatePanel'
import {
  earliestSetupStartsAt,
  resolveProjectCardDate,
} from '@/lib/project-card'
import { isArchivedStatus } from '@/lib/project-status'

export const dynamic = 'force-dynamic'

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'viewProjects')) redirect('/')

  const sp = await searchParams
  const filter = parseProjectListFilter(sp.filter)
  const statusIn = projectStatusesForFilter(filter)
  const canCreate = can(session, 'manageQuotes')

  let projects: Array<{
    id: string
    code: string
    title: string
    status: ProjectStatus
    startDate: Date | null
    endDate: Date | null
    createdAt: Date
    customer: { name: string; companyName: string | null } | null
    owner: { name: string } | null
    scheduleItems: Array<{ kind: string; startsAt: Date }>
  }> = []
  let customers: Array<{ id: string; name: string; companyName: string | null }> = []
  let staff: Awaited<ReturnType<typeof listStaffOptions>> = []
  let dbError = ''

  try {
    ;[projects, customers, staff] = await Promise.all([
      prisma.project.findMany({
        where: statusIn ? { status: { in: statusIn } } : undefined,
        orderBy: { updatedAt: 'desc' },
        take: 80,
        select: {
          id: true,
          code: true,
          title: true,
          status: true,
          startDate: true,
          endDate: true,
          createdAt: true,
          customer: { select: { name: true, companyName: true } },
          owner: { select: { name: true } },
          scheduleItems: {
            where: { kind: 'SET' },
            select: { kind: true, startsAt: true },
            orderBy: { startsAt: 'asc' },
            take: 1,
          },
        },
      }),
      canCreate
        ? prisma.customer.findMany({
            orderBy: { name: 'asc' },
            take: 300,
            select: { id: true, name: true, companyName: true },
          })
        : Promise.resolve([]),
      canCreate ? listStaffOptions() : Promise.resolve([]),
    ])
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">項目</h1>
        <p className="mt-1 text-sm text-zinc-500">
          預設顯示進行中。可獨立新增，或由已確認報價／訂單晉升。已完成／已取消為封存狀態。
        </p>
      </div>

      {canCreate ? (
        <CollapsibleCreatePanel buttonLabel="＋ 新增項目">
          <ProjectCreateForm staff={staff} customers={customers} />
        </CollapsibleCreatePanel>
      ) : null}

      <nav className="flex gap-1 overflow-x-auto border-b border-zinc-200" aria-label="項目篩選">
        {PROJECT_LIST_FILTERS.map((f) => {
          const active = f.id === filter
          return (
            <Link
              key={f.id}
              href={f.id === 'open' ? '/projects' : `/projects?filter=${f.id}`}
              className={`whitespace-nowrap px-3 py-2 text-sm font-semibold ${
                active
                  ? 'border-b-2 border-zinc-900 text-zinc-900'
                  : 'border-b-2 border-transparent text-zinc-500'
              }`}
            >
              {f.label}
            </Link>
          )
        })}
      </nav>

      {dbError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          資料庫尚未就緒：{dbError}
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          {filter === 'open' ? (
            <>
              暫無進行中項目。可按上方「新增項目」，或到{' '}
              <Link href="/quotes" className="font-semibold text-zinc-900 underline">
                報價
              </Link>{' '}
              確認接受一張單（報價＋項目都開通時會一步建項目）。
            </>
          ) : (
            `此篩選下暫無項目。`
          )}
        </div>
      ) : (
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
          {projects.map((p) => {
            const cardDate = resolveProjectCardDate({
              setupStartsAt: earliestSetupStartsAt(p.scheduleItems),
              startDate: p.startDate,
              createdAt: p.createdAt,
            })
            const dueAt =
              p.endDate ||
              resolveProjectCardDate({
                setupStartsAt: earliestSetupStartsAt(p.scheduleItems),
                startDate: p.startDate,
              })
            return (
              <li key={p.id}>
                <ProjectListCard
                  id={p.id}
                  code={p.code}
                  title={p.title}
                  date={cardDate}
                  dueAt={dueAt}
                  urgencySkip={isArchivedStatus(p.status)}
                  companyName={p.customer?.companyName}
                  customerName={p.customer?.name}
                  ownerName={p.owner?.name}
                  href={`/projects/${p.id}`}
                  metaExtra={PROJECT_STATUS_LABELS[p.status]}
                />
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
