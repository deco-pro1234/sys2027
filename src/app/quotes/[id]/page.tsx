import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'
import { acceptQuote, setQuoteStatus } from '@/app/actions/quotes'

export const dynamic = 'force-dynamic'

export default async function QuoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')

  const { id } = await params
  const quote = await prisma.quote.findUnique({
    where: { id },
    include: {
      lines: { orderBy: { sortOrder: 'asc' } },
      customer: true,
      order: { include: { project: true } },
      createdBy: { select: { name: true } },
    },
  })
  if (!quote) notFound()

  const total = quote.lines.reduce((sum, line) => sum + line.amount, 0)
  const canEdit = quote.status === 'DRAFT' || quote.status === 'SENT'
  const canAccept = canEdit && !quote.order

  async function markSent() {
    'use server'
    await setQuoteStatus(id, 'SENT')
  }
  async function markRejected() {
    'use server'
    await setQuoteStatus(id, 'REJECTED')
  }
  async function markVoid() {
    'use server'
    await setQuoteStatus(id, 'VOID')
  }
  async function acceptAction(formData: FormData) {
    'use server'
    await acceptQuote(id, formData)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{quote.number}</p>
          <h1 className="mt-1 text-xl font-semibold text-zinc-900">{quote.title}</h1>
          <p className="mt-1 text-sm text-zinc-500">
            狀態 {quote.status} · 建立者 {quote.createdBy.name}
            {quote.customer ? ` · 客戶 ${quote.customer.name}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/quotes" className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-700">
            列表
          </Link>
          {canEdit ? (
            <Link
              href={`/quotes/${quote.id}/edit`}
              className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white"
            >
              編輯
            </Link>
          ) : null}
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-50 text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-4 py-3">說明</th>
              <th className="px-4 py-3">數量</th>
              <th className="px-4 py-3">單價</th>
              <th className="px-4 py-3 text-right">小計</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {quote.lines.map((line) => (
              <tr key={line.id}>
                <td className="px-4 py-3">{line.description}</td>
                <td className="px-4 py-3">{line.quantity}</td>
                <td className="px-4 py-3">{formatHkd(line.unitPrice)}</td>
                <td className="px-4 py-3 text-right">{formatHkd(line.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="border-t border-zinc-100 px-4 py-3 text-right text-sm font-semibold">
          合計 {formatHkd(total)}
        </div>
      </section>

      {quote.notes ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-700">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">備註</div>
          <p className="mt-2 whitespace-pre-wrap">{quote.notes}</p>
        </section>
      ) : null}

      {quote.order?.project ? (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          已轉正式訂單 {quote.order.number}／項目{' '}
          <Link href={`/projects/${quote.order.project.id}`} className="font-semibold underline">
            {quote.order.project.code}
          </Link>
        </section>
      ) : null}

      <section className="flex flex-wrap gap-2 rounded-2xl border border-zinc-200 bg-white p-4">
        {quote.status === 'DRAFT' ? (
          <form action={markSent}>
            <button type="submit" className="rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-800">
              標為已送出
            </button>
          </form>
        ) : null}
        {canAccept ? (
          <form action={acceptAction} className="flex flex-wrap items-end gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                訂金％
              </label>
              <input
                name="depositPercent"
                type="number"
                min="0"
                max="100"
                defaultValue={30}
                className="w-24 rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <button type="submit" className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
              確認接受 → 建訂單＋項目
            </button>
          </form>
        ) : null}
        {canEdit ? (
          <form action={markRejected}>
            <button type="submit" className="rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-700">
              拒絕
            </button>
          </form>
        ) : null}
        {quote.status !== 'ACCEPTED' && quote.status !== 'VOID' ? (
          <form action={markVoid}>
            <button type="submit" className="rounded-xl bg-red-50 px-4 py-2 text-sm font-semibold text-red-700">
              作廢
            </button>
          </form>
        ) : null}
      </section>
    </div>
  )
}
