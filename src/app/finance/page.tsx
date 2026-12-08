import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'
import FinanceReceivablesMonth from '@/components/FinanceReceivablesMonth'
import {
  hkMonthRange,
  listOverdueReceivablesBefore,
  listReceivablesDueInRange,
  monthInputValue,
  monthLabel,
  parseMonthParam,
  shiftMonth,
  sumRemaining,
} from '@/lib/finance-receivables'

export const dynamic = 'force-dynamic'

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'viewFinance')) redirect('/')

  const sp = await searchParams
  const { year, month } = parseMonthParam(sp.month)
  const { from, to } = hkMonthRange(year, month)
  const prev = shiftMonth(year, month, -1)
  const next = shiftMonth(year, month, 1)

  let income = 0
  let expense = 0
  let dbError = ''
  let dueInMonth: Awaited<ReturnType<typeof listReceivablesDueInRange>> = []
  let overdueBefore: Awaited<ReturnType<typeof listOverdueReceivablesBefore>> = []

  try {
    const entries = await prisma.ledgerEntry.findMany({ select: { type: true, amount: true } })
    for (const e of entries) {
      if (e.type === 'INCOME') income += e.amount
      else expense += e.amount
    }
    dueInMonth = await listReceivablesDueInRange(from, to)
    overdueBefore = await listOverdueReceivablesBefore(from)
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">財務</h1>
        <p className="mt-1 text-sm text-zinc-500">
          全局收支總覽；下方「應收款預算」按各項目付款期數之應付日期匯總（與項目應收／付款通知同一資料）。
        </p>
      </div>

      {dbError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          資料庫尚未就緒：{dbError}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-zinc-200 bg-white p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">總收入</div>
              <div className="mt-2 text-xl font-semibold text-zinc-900">{formatHkd(income)}</div>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">總支出</div>
              <div className="mt-2 text-xl font-semibold text-zinc-900">{formatHkd(expense)}</div>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">結餘</div>
              <div className="mt-2 text-xl font-semibold text-zinc-900">
                {formatHkd(income - expense)}
              </div>
            </div>
          </div>

          <FinanceReceivablesMonth
            monthValue={monthInputValue(year, month)}
            monthLabel={monthLabel(year, month)}
            dueInMonth={dueInMonth}
            dueInMonthTotal={sumRemaining(dueInMonth)}
            overdueBefore={overdueBefore}
            overdueTotal={sumRemaining(overdueBefore)}
            prevMonth={monthInputValue(prev.year, prev.month)}
            nextMonth={monthInputValue(next.year, next.month)}
          />

          <p className="text-xs text-zinc-500">
            登記實收、更新已付金額屬下一期功能；而家可先用應付日同{' '}
            <Link href="/projects" className="underline">
              項目付款通知
            </Link>{' '}
            做預算同催繳。
          </p>
        </>
      )}
    </div>
  )
}
