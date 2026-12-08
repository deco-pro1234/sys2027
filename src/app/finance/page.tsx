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
import FinancePayablesPanel from '@/components/FinancePayablesPanel'
import {
  listOpenPayables,
  sumOpenPayables,
  type OpenPayableRow,
} from '@/lib/accounts-payable'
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
  let arBilled = 0
  let arCollected = 0
  let openPayableTotal = 0
  let openPayables: OpenPayableRow[] = []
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

    if (canViewFinance) {
      const [incomeAgg, expenseAgg, projectIncomeAgg, projectExpenseAgg, companyIncomeAgg, companyExpenseAgg, arRows] =
        await Promise.all([
          prisma.ledgerEntry.aggregate({
            where: { type: 'INCOME' },
            _sum: { amount: true },
          }),
          prisma.ledgerEntry.aggregate({
            where: { type: 'EXPENSE' },
            _sum: { amount: true },
          }),
          prisma.ledgerEntry.aggregate({
            where: { type: 'INCOME', projectId: { not: null } },
            _sum: { amount: true },
          }),
          prisma.ledgerEntry.aggregate({
            where: { type: 'EXPENSE', projectId: { not: null } },
            _sum: { amount: true },
          }),
          prisma.ledgerEntry.aggregate({
            where: { type: 'INCOME', projectId: null },
            _sum: { amount: true },
          }),
          prisma.ledgerEntry.aggregate({
            where: { type: 'EXPENSE', projectId: null },
            _sum: { amount: true },
          }),
          prisma.receivable.findMany({
            where: { status: { not: 'WAIVED' } },
            select: { amount: true, paidAmount: true },
          }),
        ])

      income = roundMoney(incomeAgg._sum.amount || 0)
      expense = roundMoney(expenseAgg._sum.amount || 0)
      projectIncome = roundMoney(projectIncomeAgg._sum.amount || 0)
      projectExpense = roundMoney(projectExpenseAgg._sum.amount || 0)
      companyIncome = roundMoney(companyIncomeAgg._sum.amount || 0)
      companyExpense = roundMoney(companyExpenseAgg._sum.amount || 0)
      for (const r of arRows) {
        arBilled += r.amount
        arCollected += r.paidAmount
      }
      arBilled = roundMoney(arBilled)
      arCollected = roundMoney(arCollected)
    }

    const entries = await prisma.ledgerEntry.findMany({
      where: canViewFinance ? undefined : { createdById: session.userId },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 80,
      include: {
        project: { select: { id: true, code: true, title: true } },
        attachments: { orderBy: { createdAt: 'asc' } },
      },
    })

    if (!canViewFinance) {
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
    }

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
      openPayables = await listOpenPayables()
      openPayableTotal = await sumOpenPayables()
    } else if (canLedger) {
      openPayables = await listOpenPayables({ createdById: session.userId })
      openPayableTotal = await sumOpenPayables({ createdById: session.userId })
    }
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  const arOutstanding = roundMoney(Math.max(0, arBilled - arCollected))

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">財務</h1>
        <p className="mt-1 text-sm text-zinc-500">
          {canViewFinance
            ? '現金帳以 Ledger 為準（含登記收款同步入帳）；應收另列尚欠。可查客戶應收與公司期間報表。'
            : '只可入帳與查詢自己建立的帳目；公司／項目盈虧僅財務／管理員可見。'}
        </p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-zinc-800">
          {canLedger ? (
            <Link href="/finance/my-entries" className="underline">
              我的帳目
            </Link>
          ) : null}
          {canViewFinance ? (
            <>
              <Link href="/finance/report" className="underline">
                公司財務報表
              </Link>
              <Link href="/finance/accounts" className="underline">
                客戶應收查詢（聯絡人／公司名稱）
              </Link>
            </>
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
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-zinc-200 bg-white p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    應收合計
                  </div>
                  <div className="mt-1 text-lg font-semibold text-zinc-900">
                    {formatHkd(arBilled)}
                  </div>
                </div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    已收合計
                  </div>
                  <div className="mt-1 text-lg font-semibold text-zinc-900">
                    {formatHkd(arCollected)}
                  </div>
                </div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    未收合計
                  </div>
                  <div className="mt-1 text-lg font-semibold text-zinc-900">
                    {formatHkd(arOutstanding)}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Ledger 總收入
                  </div>
                  <div className="mt-2 text-xl font-semibold text-zinc-900">{formatHkd(income)}</div>
                  <p className="mt-1 text-[11px] text-zinc-500">含應收收款及其他收入入帳</p>
                </div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Ledger 總支出
                  </div>
                  <div className="mt-2 text-xl font-semibold text-zinc-900">{formatHkd(expense)}</div>
                  <p className="mt-1 text-[11px] text-zinc-500">含未付應付款（已計盈虧）</p>
                </div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Ledger 結餘
                  </div>
                  <div className="mt-2 text-xl font-semibold text-zinc-900">
                    {formatHkd(income - expense)}
                  </div>
                </div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    應付未付
                  </div>
                  <div className="mt-2 text-xl font-semibold text-zinc-900">
                    {formatHkd(openPayableTotal)}
                  </div>
                </div>
              </div>
            </>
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

          {canLedger || canViewFinance ? (
            <FinancePayablesPanel
              items={openPayables}
              total={openPayableTotal}
              canManage={canManage}
              title={canViewFinance ? '應付款（未付）' : '我建立的應付款（未付）'}
            />
          ) : null}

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
                按項目看餘款。登記收款或 Ledger「應收收款」都會入現金帳並沖期數。詳見{' '}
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
