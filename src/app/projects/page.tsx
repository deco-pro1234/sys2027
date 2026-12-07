import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export default async function ProjectsPage() {
  let projects: Array<{
    id: string
    code: string
    title: string
    status: string
    updatedAt: Date
  }> = []
  let dbError = ''

  try {
    projects = await prisma.project.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 50,
      select: { id: true, code: true, title: true, status: true, updatedAt: true },
    })
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">項目</h1>
        <p className="mt-1 text-sm text-zinc-500">
          由正式訂單開立；支援動態、審計日誌、後加單與收款（詳情頁下一迭代）。
        </p>
      </div>

      {dbError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          資料庫尚未就緒：{dbError}
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          暫無項目。
        </div>
      ) : (
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
          {projects.map((p) => (
            <li key={p.id} className="flex items-center justify-between px-4 py-3 text-sm">
              <div>
                <div className="font-medium text-zinc-900">
                  {p.code} · {p.title}
                </div>
                <div className="text-xs text-zinc-500">{p.status}</div>
              </div>
              <div className="text-xs text-zinc-400">{p.updatedAt.toISOString().slice(0, 10)}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
