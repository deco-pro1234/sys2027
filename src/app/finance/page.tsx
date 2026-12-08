import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can, canCreateLedger } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { formatHkd, roundMoney } from '@/lib/money'
import { formatHkDate } from '@/lib/working-days'
import { resolveLedgerCategories } from '@/lib/ledger-categories'
import FinanceReceivablesMonth from '@/components/FinanceReceivablesMonth'
import FinanceLedgerPanel from '@/components/FinanceLedgerPanel'
import {
  hkMonthRange,
  listProjectReceivableBudgets,
  monthInputValue,
  monthLabel,
  parseMonthParam,
  shiftMonth,
  type FinanceProjectReceivableBudget,
} from '@/lib/finance-receivables'

export const dynamic = 'force-dynamic'

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  const canViewFinance = can(session, 'viewFinance')
  const canLedger = canCreateLedger(session)
  if (!canViewFinance && !canLedger) redirect('/')

  const sp = await searchParams
  const { year, month } = parseMonthParam(sp.month)
  const { from, to } = hkMonthRange(year, month)
  const prev = shiftMonth(year, month, -1)
  const next = shiftMonth(year, month, 1)
  const canManage = canLedger

  let income = 0
  let expense = 0
  let projectIncome = 0
  let projectExpense = 0
  let companyIncome = 0
  let companyExpense = 0
  let dbError = ''
  let dueInMonthProjects: FinanceProjectReceivableBudget[] = []
  let overdueProjects: FinanceProjectReceivableBudget[] = []
  let dueInMonthTotal = 0
  let overdueTotal = 0
  let ledgerRows: {
    id: string
    type: 'INCOME' | 'EXPENSE'
    dateLabel: string
    amount: number
    category: string | null
    note: string | null
    project: { id: string; code: string; title: string } | null
    attachments: Array<{
      id: string
      fileUrl: string
      fileName: string | null
      sourceName: string | null
      size: number | null
    }>
  }[] = []
  let projectOptions: { id: string; code: string; title: string }[] = []
  let incomeCategories: string[] = []
  let expenseCategories: string[] = []

  try {
    const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
    incomeCategories = resolveLedgerCategories('INCOME', company)
    expenseCategories = resolveLedgerCategories('EXPENSE', company)

    const entries = await prisma.ledgerEntry.findMany({
      where: canViewFinance ? undefined : { createdById: session.userId },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 80,
      include: {
        project: { select: { id: true, code: true, title: true } },
        attachments: { orderBy: { createdAt: 'asc' } },
      },
    })
    for (const e of entries) {
      if (e.type === 'INCOME') {
        income += e.amount
        if (e.projectId) projectIncome += e.amount
        else companyIncome += e.amount
      } else {
        expense += e.amount
        if (e.projectId) projectExpense += e.amount
        else companyExpense += e.amount
      }
    }
    income = roundMoney(income)
    expense = roundMoney(expense)
    projectIncome = roundMoney(projectIncome)
    projectExpense = roundMoney(projectExpense)
    companyIncome = roundMoney(companyIncome)
    companyExpense = roundMoney(companyExpense)

    ledgerRows = entries.map((e) => ({
      id: e.id,
      type: e.type,
      dateLabel: formatHkDate(e.date),
      amount: e.amount,
      category: e.category,
      note: e.note,
      project: e.project,
      attachments: e.attachments.map((a) => ({
        id: a.id,
        fileUrl: a.fileUrl,
        fileName: a.fileName,
        sourceName: a.sourceName,
        size: a.size,
      })),
    }))

    projectOptions = await prisma.project.findMany({
      where: { status: { in: ['ACTIVE', 'ON_HOLD'] } },
      orderBy: { updatedAt: 'desc' },
      take: 200,
      select: { id: true, code: true, title: true },
    })

    if (canViewFinance) {
      const budgets = await listProjectReceivableBudgets({ monthFrom: from, monthTo: to })
      dueInMonthProjects = budgets.dueInMonthProjects
      overdueProjects = budgets.overdueProjects
      dueInMonthTotal = budgets.dueInMonthTotal
      overdueTotal = budgets.overdueTotal
    }
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">財務</h1>
        <p className="mt-1 text-sm text-zinc-500">
          {canViewFinance
            ? 'Ledger 收支、按項目應收、客戶／公司名稱應收查詢與整筆分拆收款。'
            : '只可入帳與查詢自己建立的帳目；公司／項目盈虧僅財務／管理員可見。'}
        </p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-zinc-800">
          {canLedger ? (
            <Link href="/finance/my-entries" className="underline">
              我的帳目
            </Link>
          ) : null}
          {canViewFinance ? (
            <Link href="/finance/accounts" className="underline">
              客戶應收查詢（聯絡人／公司名稱）
            </Link>
          ) : null}
        </div>
      </div>

      {dbError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          資料庫尚未就緒：{dbError}
        </div>
      ) : (
        <>
          {canViewFinance ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Ledger 總收入
                </div>
                <div className="mt-2 text-xl font-semibold text-zinc-900">{formatHkd(income)}</div>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Ledger 總支出
                </div>
                <div className="mt-2 text-xl font-semibold text-zinc-900">{formatHkd(expense)}</div>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Ledger 結餘
                </div>
                <div className="mt-2 text-xl font-semibold text-zinc-900">
                  {formatHkd(income - expense)}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-600">
              下方列表只顯示你建立的最近帳目。完整篩選與列印請到{' '}
              <Link href="/finance/my-entries" className="font-semibold underline">
                我的帳目
              </Link>
              。
            </div>
          )}

          <FinanceLedgerPanel
            canManage={canManage}
            projects={projectOptions}
            incomeCategories={incomeCategories}
            expenseCategories={expenseCategories}
            entries={ledgerRows}
            projectIncome={projectIncome}
            projectExpense={projectExpense}
            companyIncome={companyIncome}
            companyExpense={companyExpense}
            showSummaryCards={canViewFinance}
          />

          {canViewFinance ? (
            <>
              <FinanceReceivablesMonth
                monthValue={monthInputValue(year, month)}
                monthLabel={monthLabel(year, month)}
                dueInMonthProjects={dueInMonthProjects}
                dueInMonthTotal={dueInMonthTotal}
                overdueProjects={overdueProjects}
                overdueTotal={overdueTotal}
                prevMonth={monthInputValue(prev.year, prev.month)}
                nextMonth={monthInputValue(next.year, next.month)}
              />
              <p className="text-xs text-zinc-500">
                按項目看餘款；指定某一期仍用項目「登記收款」。Ledger「應收收款」會由最早期數自動扣減。詳見{' '}
                <Link href="/projects" className="underline">
                  項目
                </Link>
                。
              </p>
            </>
          ) : (
            <p className="text-xs text-zinc-500">
              項目相關入帳亦可在項目頁操作。應收「登記收款」僅財務／管理員。
            </p>
          )}
        </>
      )}
    </div>
  )
}
