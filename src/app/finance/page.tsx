import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'

export const dynamic = 'force-dynamic'

export default async function FinancePage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'viewFinance')) redirect('/')

  let income = 0
  let expense = 0
  let dbError = ''

  try {
    const entries = await prisma.ledgerEntry.findMany({ select: { type: true, amount: true } })
    for (const e of entries) {
      if (e.type === 'INCOME') income += e.amount
      else expense += e.amount
    }
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">財務</h1>
        <p className="mt-1 text-sm text-zinc-500">全局收支；項目應收／已收總結於項目詳情。</p>
      </div>

      {dbError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          資料庫尚未就緒：{dbError}
        </div>
      ) : (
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
            <div className="mt-2 text-xl font-semibold text-zinc-900">{formatHkd(income - expense)}</div>
          </div>
        </div>
      )}
    </div>
  )
}
