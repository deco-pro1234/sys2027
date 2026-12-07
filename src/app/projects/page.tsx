import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export default async function ProjectsPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'viewProjects')) redirect('/')

  let projects: Array<{
    id: string
    code: string
    title: string
    status: string
    updatedAt: Date
    customer: { name: string } | null
  }> = []
  let dbError = ''

  try {
    projects = await prisma.project.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 50,
      select: {
        id: true,
        code: true,
        title: true,
        status: true,
        updatedAt: true,
        customer: { select: { name: true } },
      },
    })
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">項目</h1>
        <p className="mt-1 text-sm text-zinc-500">
          由報價確認後自動開立。項目內可加工作排程（日期／時間／地點）；後加單 UI 屬下一階段。
        </p>
      </div>

      {dbError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          資料庫尚未就緒：{dbError}
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          暫無項目。先到{' '}
          <Link href="/quotes" className="font-semibold text-zinc-900 underline">
            報價
          </Link>{' '}
          確認接受一張單。
        </div>
      ) : (
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
          {projects.map((p) => (
            <li key={p.id}>
              <Link
                href={`/projects/${p.id}`}
                className="flex items-center justify-between px-4 py-3 text-sm hover:bg-zinc-50"
              >
                <div>
                  <div className="font-medium text-zinc-900">
                    {p.code} · {p.title}
                  </div>
                  <div className="text-xs text-zinc-500">
                    {p.status}
                    {p.customer ? ` · ${p.customer.name}` : ''}
                  </div>
                </div>
                <div className="text-xs text-zinc-400">{p.updatedAt.toISOString().slice(0, 10)}</div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
