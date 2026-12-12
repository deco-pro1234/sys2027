import Link from 'next/link'
import { redirect } from 'next/navigation'
import { QuoteStatus } from '@prisma/client'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'
import {
  QUOTE_TABS,
  QUOTE_TAB_LABELS,
  QUOTE_TAB_STATUSES,
  parseQuoteTab,
  type QuoteTab,
} from '@/lib/quote-tabs'
import QuoteTabNav from '@/components/QuoteTabNav'
import { QUOTE_STATUS_ZH } from '@/app/actions/quotes/quotes-shared'

export const dynamic = 'force-dynamic'

function emptyTabCounts(): Record<QuoteTab, number> {
  return {
    open: 0,
    accepted: 0,
    rejected: 0,
    void: 0,
    all: 0,
  }
}

export default async function QuotesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'manageQuotes')) redirect('/')

  const sp = await searchParams
  const allowedTabs: QuoteTab[] = [...QUOTE_TABS]
  const activeTab = parseQuoteTab(sp.tab, allowedTabs)
  const statusFilter = QUOTE_TAB_STATUSES[activeTab]

  let quotes: Array<{
    id: string
    number: string
    title: string
    status: QuoteStatus
    createdAt: Date
    customer: { name: string; companyName: string | null } | null
    lines: Array<{ amount: number }>
  }> = []
  let tabCounts = emptyTabCounts()
  let dbError = ''

  try {
    const [rows, grouped] = await Promise.all([
      prisma.quote.findMany({
        where: statusFilter ? { status: { in: statusFilter } } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          lines: { select: { amount: true } },
          customer: { select: { name: true, companyName: true } },
        },
      }),
      prisma.quote.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ])
    quotes = rows

    const byStatus: Partial<Record<QuoteStatus, number>> = {}
    let all = 0
    for (const row of grouped) {
      const n = row._count._all
      byStatus[row.status] = n
      all += n
    }
    tabCounts = {
      open: (byStatus.DRAFT || 0) + (byStatus.SENT || 0),
      accepted: byStatus.ACCEPTED || 0,
      rejected: byStatus.REJECTED || 0,
      void: byStatus.VOID || 0,
      all,
    }
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900">報價</h1>
          <p className="mt-1 text-sm text-zinc-500">建立 → 期數 100% → PDF → 接受轉項目。</p>
        </div>
        <Link
          href="/quotes/new"
          className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
        >
          新增
        </Link>
      </div>

      <QuoteTabNav active={activeTab} tabs={allowedTabs} counts={tabCounts} />

      {dbError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          資料庫尚未就緒：{dbError}
        </div>
      ) : quotes.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          {activeTab === 'all' ? '暫無報價。' : `「${QUOTE_TAB_LABELS[activeTab]}」暫無報價。`}
          {activeTab === 'open' || activeTab === 'all' ? (
            <div className="mt-3">
              <Link href="/quotes/new" className="font-semibold text-zinc-900 underline">
                建立第一張
              </Link>
            </div>
          ) : null}
        </div>
      ) : (
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
          {quotes.map((q) => {
            const total = q.lines.reduce((s, l) => s + l.amount, 0)
            return (
              <li key={q.id}>
                <Link href={`/quotes/${q.id}`} className="block px-4 py-3 active:bg-zinc-50">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-500">{q.number}</div>
                      <div className="mt-0.5 truncate font-medium text-zinc-900">{q.title}</div>
                      <div className="mt-0.5 text-xs text-zinc-500">
                        {q.customer
                          ? q.customer.companyName
                            ? `${q.customer.companyName} · ${q.customer.name}`
                            : q.customer.name
                          : '未指定客戶'}
                        <span className="mx-1">·</span>
                        {QUOTE_STATUS_ZH[q.status] || q.status}
                      </div>
                    </div>
                    <div className="shrink-0 text-sm font-semibold text-zinc-900">{formatHkd(total)}</div>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
