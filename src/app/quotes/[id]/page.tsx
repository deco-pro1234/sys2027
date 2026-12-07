import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'
import { acceptQuote, setQuoteStatus } from '@/app/actions/quotes'
import QuotePdfButton from '@/components/QuotePdfButton'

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
      installments: { orderBy: { sortOrder: 'asc' } },
      customer: true,
      order: { include: { project: true } },
      createdBy: { select: { name: true } },
    },
  })
  if (!quote) notFound()

  const total = quote.lines.reduce((sum, line) => sum + line.amount, 0)
  const canEdit =
    can(session, 'manageQuotes') && (quote.status === 'DRAFT' || quote.status === 'SENT')
  const canAccept = can(session, 'acceptQuotes') && canEdit && !quote.order
  const percentSum = quote.installments.reduce((s, i) => s + i.percent, 0)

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
  async function acceptAction() {
    'use server'
    await acceptQuote(id)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{quote.number}</p>
          <h1 className="mt-1 text-xl font-semibold text-zinc-900">{quote.title}</h1>
          <p className="mt-1 text-sm text-zinc-500">
            狀態 {quote.status} · {quote.createdBy.name}
            {quote.customer
              ? ` · ${quote.customer.companyName ? `${quote.customer.companyName}／` : ''}${quote.customer.name}`
              : ''}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto">
          <div className="flex flex-wrap gap-2">
            <Link
              href="/quotes"
              className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-700"
            >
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
          <QuotePdfButton quoteId={quote.id} quoteNumber={quote.number} />
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
        <div className="divide-y divide-zinc-100 sm:hidden">
          {quote.lines.map((line) => (
            <div key={line.id} className="px-4 py-3 text-sm">
              <div className="font-medium text-zinc-900">{line.description}</div>
              <div className="mt-1 text-zinc-500">
                {line.quantity} × {formatHkd(line.unitPrice)}
              </div>
              <div className="mt-1 text-right font-semibold">{formatHkd(line.amount)}</div>
            </div>
          ))}
        </div>
        <table className="hidden w-full text-left text-sm sm:table">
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

      {quote.installments.length > 0 ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900">付款期數</h2>
            <span
              className={`text-xs font-semibold ${
                Math.abs(percentSum - 100) <= 0.01 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              合計 {percentSum}%
            </span>
          </div>
          <ul className="mt-3 divide-y divide-zinc-100 text-sm">
            {quote.installments.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  {item.label}
                  <span className="ml-2 text-zinc-400">{item.percent}%</span>
                </span>
                <span className="font-medium">{formatHkd(item.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {quote.terms ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-700">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">條款細則</div>
          <p className="mt-2 whitespace-pre-wrap">{quote.terms}</p>
        </section>
      ) : null}

      {quote.paymentMethod ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-700">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">付款方法</div>
          <p className="mt-2 whitespace-pre-wrap">{quote.paymentMethod}</p>
        </section>
      ) : null}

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

      <section className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white p-4 sm:flex-row sm:flex-wrap">
        {quote.status === 'DRAFT' && can(session, 'manageQuotes') ? (
          <form action={markSent} className="w-full sm:w-auto">
            <button
              type="submit"
              className="w-full rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-800"
            >
              標為已送出
            </button>
          </form>
        ) : null}
        {canAccept ? (
          <form action={acceptAction} className="w-full sm:w-auto">
            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white"
            >
              確認接受 → 建訂單＋項目
            </button>
          </form>
        ) : null}
        {canEdit ? (
          <form action={markRejected} className="w-full sm:w-auto">
            <button
              type="submit"
              className="w-full rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-700"
            >
              拒絕
            </button>
          </form>
        ) : null}
        {quote.status !== 'ACCEPTED' &&
        quote.status !== 'VOID' &&
        can(session, 'manageQuotes') ? (
          <form action={markVoid} className="w-full sm:w-auto">
            <button
              type="submit"
              className="w-full rounded-xl bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700"
            >
              作廢
            </button>
          </form>
        ) : null}
      </section>
    </div>
  )
}
