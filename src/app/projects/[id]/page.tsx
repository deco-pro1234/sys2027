import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'
import { listStaffOptions } from '@/lib/staff'
import { addProjectUpdate, updateProjectOwner } from '@/app/actions/projects'
import ProjectScheduleSection from '@/components/ProjectScheduleSection'
import ProjectChangeOrderSection from '@/components/ProjectChangeOrderSection'

export const dynamic = 'force-dynamic'

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'viewProjects')) redirect('/')

  const { id } = await params
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      customer: true,
      owner: { select: { id: true, name: true, email: true, phoneDigits: true } },
      order: {
        include: {
          quote: { include: { owner: { select: { name: true } } } },
          owner: { select: { name: true } },
        },
      },
      receivables: { orderBy: { createdAt: 'asc' } },
      changeOrders: {
        orderBy: { createdAt: 'desc' },
        include: {
          lines: { orderBy: { sortOrder: 'asc' } },
          createdBy: { select: { name: true } },
        },
      },
      scheduleItems: {
        orderBy: [{ startsAt: 'asc' }, { sortOrder: 'asc' }],
        include: { attachments: { orderBy: { createdAt: 'asc' } } },
      },
      updates: {
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: { author: { select: { name: true } } },
      },
    },
  })
  if (!project) notFound()

  const staff = await listStaffOptions()
  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const audit = await prisma.auditEvent.findMany({
    where: { projectId: project.id },
    orderBy: { createdAt: 'desc' },
    take: 20,
    include: { actor: { select: { name: true } } },
  })

  const receivableTotal = project.receivables.reduce((s, r) => s + r.amount, 0)
  const paidTotal = project.receivables.reduce((s, r) => s + r.paidAmount, 0)
  const canUpdate = can(session, 'updateProjectLog')
  const canSeeFinance = can(session, 'viewReceivables')
  const canManageChangeOrders = can(session, 'manageQuotes')
  const canChangeOwner = ['ADMIN', 'FINANCE', 'QUOTER'].includes(session.role)
  const confirmedDelta = project.changeOrders
    .filter((c) => c.status === 'CONFIRMED')
    .reduce((s, c) => s + c.amountDelta, 0)

  async function postUpdate(formData: FormData) {
    'use server'
    await addProjectUpdate(id, formData)
  }

  async function changeOwner(formData: FormData) {
    'use server'
    await updateProjectOwner(id, formData)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{project.code}</p>
          <h1 className="mt-1 text-xl font-semibold text-zinc-900">{project.title}</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {project.status}
            {project.owner ? ` · 負責人 ${project.owner.name}` : ''}
            {project.customer ? ` · ${project.customer.name}` : ''}
            {project.order ? ` · 訂單 ${project.order.number}` : ''}
          </p>
        </div>
        <Link href="/projects" className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-700">
          項目列表
        </Link>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
        <h2 className="text-sm font-semibold text-zinc-900">本公司負責人（可按進程更換）</h2>
        <dl className="mt-3 space-y-2 text-zinc-600">
          <div>
            <dt className="text-xs text-zinc-400">報價階段</dt>
            <dd>{project.order?.quote?.owner?.name || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-400">訂單階段</dt>
            <dd>{project.order?.owner?.name || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-400">項目階段</dt>
            <dd>
              {project.owner
                ? `${project.owner.name}${project.owner.phoneDigits ? ` · ${project.owner.phoneDigits}` : ''}`
                : '—'}
            </dd>
          </div>
        </dl>
        {canChangeOwner ? (
          <form action={changeOwner} className="mt-4 space-y-2">
            <select
              name="ownerId"
              defaultValue={project.ownerId || ''}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
            >
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.role}
                  {s.phoneDigits ? ` · ${s.phoneDigits}` : ''}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white sm:w-auto"
            >
              更新項目負責人
            </button>
          </form>
        ) : null}
      </section>

      {canSeeFinance ? (
        <section className="space-y-2">
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            <div className="rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 sm:text-xs">
                應收
              </div>
              <div className="mt-1 text-sm font-semibold sm:text-lg">{formatHkd(receivableTotal)}</div>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 sm:text-xs">
                已收
              </div>
              <div className="mt-1 text-sm font-semibold sm:text-lg">{formatHkd(paidTotal)}</div>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 sm:text-xs">
                未收
              </div>
              <div className="mt-1 text-sm font-semibold sm:text-lg">
                {formatHkd(receivableTotal - paidTotal)}
              </div>
            </div>
          </div>
          {confirmedDelta !== 0 ? (
            <p className="text-xs text-zinc-500">
              已確認後加／減單淨額 {confirmedDelta >= 0 ? '+' : ''}
              {formatHkd(confirmedDelta)}（已反映於應收）
            </p>
          ) : null}
        </section>
      ) : null}

      {project.order?.quote ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
          來源報價{' '}
          {can(session, 'viewQuotes') ? (
            <Link href={`/quotes/${project.order.quote.id}`} className="font-semibold underline">
              {project.order.quote.number}
            </Link>
          ) : (
            <span className="font-semibold">{project.order.quote.number}</span>
          )}
        </section>
      ) : null}

      <ProjectScheduleSection
        projectId={project.id}
        canEdit={canUpdate}
        items={project.scheduleItems.map((item) => ({
          id: item.id,
          kind: item.kind,
          title: item.title,
          location: item.location,
          notes: item.notes,
          startsAt: item.startsAt.toISOString(),
          endsAt: item.endsAt ? item.endsAt.toISOString() : null,
          completedAt: item.completedAt ? item.completedAt.toISOString() : null,
          attachments: item.attachments.map((a) => ({
            id: a.id,
            fileUrl: a.fileUrl,
            fileName: a.fileName,
            sourceName: a.sourceName,
            size: a.size,
          })),
        }))}
      />

      <ProjectChangeOrderSection
        projectId={project.id}
        canManage={canManageChangeOrders}
        defaultTerms={company?.defaultChangeOrderTerms}
        items={project.changeOrders.map((co) => ({
          id: co.id,
          number: co.number,
          type: co.type,
          status: co.status,
          title: co.title,
          description: co.description,
          terms: co.terms,
          remarks: co.remarks,
          amountDelta: co.amountDelta,
          confirmedAt: co.confirmedAt ? co.confirmedAt.toISOString() : null,
          createdAt: co.createdAt.toISOString(),
          createdByName: co.createdBy.name,
          lines: co.lines.map((line) => ({
            id: line.id,
            description: line.description,
            amountDelta: line.amountDelta,
          })),
        }))}
      />

      {canUpdate ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-zinc-900">新增項目日誌</h2>
          <form action={postUpdate} className="mt-3 space-y-3">
            <textarea
              name="body"
              required
              rows={3}
              placeholder="現場進度、材料到貨、客戶溝通…"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-base sm:text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white sm:w-auto"
            >
              發佈更新
            </button>
          </form>
        </section>
      ) : null}

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-zinc-900">項目日誌</h2>
        {project.updates.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">尚無日誌</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {project.updates.map((u) => (
              <li key={u.id} className="rounded-xl bg-zinc-50 px-3 py-2">
                <div className="whitespace-pre-wrap text-zinc-900">{u.body}</div>
                <div className="mt-1 text-xs text-zinc-500">
                  {u.createdAt.toLocaleString('zh-HK', { timeZone: 'Asia/Hong_Kong' })} · {u.author.name}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {canSeeFinance ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-zinc-900">應收帳（依報價期數）</h2>
          {project.receivables.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-500">尚無應收</p>
          ) : (
            <ul className="mt-3 divide-y divide-zinc-100 text-sm">
              {project.receivables.map((r) => (
                <li key={r.id} className="flex justify-between gap-3 py-2">
                  <span>
                    {r.label}
                    <span className="ml-2 text-xs text-zinc-400">{r.status}</span>
                  </span>
                  <span className="font-medium">
                    {formatHkd(r.paidAmount)} / {formatHkd(r.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-zinc-900">系統審計</h2>
        {audit.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">尚無紀錄</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {audit.map((e) => (
              <li key={e.id} className="rounded-xl bg-zinc-50 px-3 py-2">
                <div className="font-medium text-zinc-900">{e.summary}</div>
                <div className="text-xs text-zinc-500">
                  {e.createdAt.toLocaleString('zh-HK', { timeZone: 'Asia/Hong_Kong' })}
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
