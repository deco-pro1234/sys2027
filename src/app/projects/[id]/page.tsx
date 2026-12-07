import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'

export const dynamic = 'force-dynamic'

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')

  const { id } = await params
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      customer: true,
      order: { include: { quote: true } },
      receivables: { orderBy: { createdAt: 'asc' } },
      changeOrders: { orderBy: { createdAt: 'desc' }, take: 5 },
      updates: {
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { author: { select: { name: true } } },
      },
    },
  })
  if (!project) notFound()

  const audit = await prisma.auditEvent.findMany({
    where: { projectId: project.id },
    orderBy: { createdAt: 'desc' },
    take: 20,
    include: { actor: { select: { name: true } } },
  })

  const receivableTotal = project.receivables.reduce((s, r) => s + r.amount, 0)
  const paidTotal = project.receivables.reduce((s, r) => s + r.paidAmount, 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{project.code}</p>
          <h1 className="mt-1 text-xl font-semibold text-zinc-900">{project.title}</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {project.status}
            {project.customer ? ` · ${project.customer.name}` : ''}
            {project.order ? ` · 訂單 ${project.order.number}` : ''}
          </p>
        </div>
        <Link href="/projects" className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-700">
          項目列表
        </Link>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-zinc-200 bg-white p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">應收合計</div>
          <div className="mt-2 text-lg font-semibold">{formatHkd(receivableTotal)}</div>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">已收</div>
          <div className="mt-2 text-lg font-semibold">{formatHkd(paidTotal)}</div>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">未收</div>
          <div className="mt-2 text-lg font-semibold">{formatHkd(receivableTotal - paidTotal)}</div>
        </div>
      </section>

      {project.order?.quote ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
          來源報價{' '}
          <Link href={`/quotes/${project.order.quote.id}`} className="font-semibold underline">
            {project.order.quote.number}
          </Link>
        </section>
      ) : null}

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-zinc-900">應收帳</h2>
        {project.receivables.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">尚無應收（Phase 3 可細管收款）。</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100 text-sm">
            {project.receivables.map((r) => (
              <li key={r.id} className="flex justify-between py-2">
                <span>
                  {r.label} · {r.kind} · {r.status}
                </span>
                <span className="font-medium">
                  {formatHkd(r.paidAmount)} / {formatHkd(r.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-900">更新日誌（系統）</h2>
          <span className="text-xs text-zinc-400">Phase 2 加人手動動態／後加單 UI</span>
        </div>
        {audit.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">尚無紀錄</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {audit.map((e) => (
              <li key={e.id} className="rounded-xl bg-zinc-50 px-3 py-2">
                <div className="font-medium text-zinc-900">{e.summary}</div>
                <div className="text-xs text-zinc-500">
                  {e.createdAt.toISOString().replace('T', ' ').slice(0, 16)}
                  {e.actor ? ` · ${e.actor.name}` : ''}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
