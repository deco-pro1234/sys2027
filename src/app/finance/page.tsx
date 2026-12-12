import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can, canCreateLedger } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { formatHkd, roundMoney } from '@/lib/money'
import { LEDGER_NOT_VOIDED } from '@/lib/ledger-void'
import { formatHkDate } from '@/lib/working-days'
import {
  resolveInitialCategoryLists,
  resolveLedgerCategoryTree,
} from '@/lib/ledger-categories'
import FinanceReceivablesMonth from '@/components/FinanceReceivablesMonth'
import FinanceLedgerPanel from '@/components/FinanceLedgerPanel'
import FinancePayablesPanel from '@/components/FinancePayablesPanel'
import FinanceTabNav from '@/components/FinanceTabNav'
import FinanceCurrencyFilter from '@/components/FinanceCurrencyFilter'
import LedgerListTabNav from '@/components/LedgerListTabNav'
import FinanceCategorySettingsForm from '@/components/FinanceCategorySettingsForm'
import FinancePaymentMethodSettingsForm from '@/components/FinancePaymentMethodSettingsForm'
import FinanceFundPoolSettingsForm from '@/components/FinanceFundPoolSettingsForm'
import FinanceCurrencySettingsForm from '@/components/FinanceCurrencySettingsForm'
import FinanceRecurringPanel from '@/components/FinanceRecurringPanel'
import FinanceSettlePanel, { buildSettleBuckets } from '@/components/FinanceSettlePanel'
import { resolveLedgerPaymentMethods } from '@/lib/ledger-payment-methods'
import { resolveLedgerFundPools } from '@/lib/ledger-fund-pools'
import { resolveCompanyCurrencies } from '@/lib/currency'
import {
  formatRecurringCadence,
  listDueRecurringOccurrences,
  listRecurringRules,
} from '@/lib/ledger-recurring'
import {
  listOpenPayables,
  sumOpenPayables,
  type OpenPayableRow,
} from '@/lib/accounts-payable'
import {
  parseFinanceTab,
  type FinanceTab,
} from '@/lib/finance-tabs'
import {
  LEDGER_LIST_RECENT_TAKE,
  LEDGER_LIST_TABS,
  ledgerListVoidWhere,
  parseLedgerListTab,
  type LedgerListTab,
} from '@/lib/ledger-list-tabs'
import {
  hkMonthRange,
  listProjectReceivableBudgets,
  monthInputValue,
  monthLabel,
  parseMonthParam,
  shiftMonth,
  type FinanceProjectReceivableBudget,
} from '@/lib/finance-receivables'
import { isModuleActive } from '@/lib/modules'

export const dynamic = 'force-dynamic'

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{
    month?: string
    tab?: string
    currency?: string
    entityId?: string
    ledger?: string
  }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  const canViewFinance = can(session, 'viewFinance')
  const canManageFinance = can(session, 'manageFinance')
  const canLedger = canCreateLedger(session)
  if (!canViewFinance && !canLedger) redirect('/')

  const aiModuleActive = await isModuleActive('ai')
  const multiCurrencyOn = await isModuleActive('multi-currency')

  const sp = await searchParams
  const { year, month } = parseMonthParam(sp.month)
  const { from, to } = hkMonthRange(year, month)
  const prev = shiftMonth(year, month, -1)
  const next = shiftMonth(year, month, 1)
  const monthValue = monthInputValue(year, month)
  const canManage = canLedger

  const allowedTabs: FinanceTab[] = ['overview']
  if (canLedger || canViewFinance) {
    allowedTabs.push('income', 'expense')
  }
  if (canViewFinance) allowedTabs.push('receivables')
  if (canLedger || canViewFinance) allowedTabs.push('payables')
  if (canLedger || canViewFinance) allowedTabs.push('recurring')
  if (canLedger) allowedTabs.push('my-entries')
  if (canViewFinance || canLedger) allowedTabs.push('reports')
  if (multiCurrencyOn && (canViewFinance || canLedger)) allowedTabs.push('settle')
  if (canManageFinance) allowedTabs.push('categories')

  const activeTab = parseFinanceTab(sp.tab, allowedTabs)
  const currencyFilter = multiCurrencyOn
    ? String(sp.currency || '').trim().toUpperCase() || null
    : null
  const settleEntityId = String(sp.entityId || '').trim() || null
  const showLedgerListTabs =
    activeTab === 'income' || activeTab === 'expense' || activeTab === 'my-entries'
  const ledgerListTab: LedgerListTab = showLedgerListTabs
    ? parseLedgerListTab(sp.ledger)
    : 'active'
  const ledgerVoidWhere = ledgerListVoidWhere(ledgerListTab)

  /** Header summary cards always need totals; heavy lists only for the active tab. */
  const needsLedgerList = activeTab === 'income' || activeTab === 'expense'
  const needsMyEntries = activeTab === 'my-entries' && canLedger
  const needsFormExtras =
    needsLedgerList || needsMyEntries || activeTab === 'recurring'
  const needsPayablesList = activeTab === 'payables'
  const needsReceivables = activeTab === 'receivables' && canViewFinance
  const needsRecurring = activeTab === 'recurring' && (canLedger || canViewFinance)
  const needsCategories = activeTab === 'categories' && canManageFinance
  const needsSettle = activeTab === 'settle' && multiCurrencyOn
  const needsEntityLedgerOpts = needsFormExtras || needsSettle
  const needsEntityBindOpts = needsCategories
  const needsOverviewSplit = activeTab === 'overview' && canViewFinance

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
  type LedgerRow = {
    id: string
    type: 'INCOME' | 'EXPENSE'
    dateLabel: string
    amount: number
    category: string | null
    content: string | null
    note: string | null
    paymentMethod: string | null
    fundPool: string | null
    currency: string | null
    fxRate: number | null
    project: { id: string; code: string; title: string } | null
    voidedAtLabel: string | null
    voidReason: string | null
    attachments: Array<{
      id: string
      fileUrl: string
      fileName: string | null
      sourceName: string | null
      size: number | null
    }>
    updates: Array<{
      id: string
      body: string
      createdAtLabel: string
      authorName: string
    }>
  }
  let ledgerRows: LedgerRow[] = []
  let myEntryRows: LedgerRow[] = []
  let myIncomeTotal = 0
  let myExpenseTotal = 0
  let projectOptions: { id: string; code: string; title: string }[] = []
  let incomeCategoryTree = resolveLedgerCategoryTree('INCOME', null)
  let expenseCategoryTree = resolveLedgerCategoryTree('EXPENSE', null)
  let categorySettings = resolveInitialCategoryLists(null, null)
  let paymentMethodOptions = resolveLedgerPaymentMethods(null)
  let paymentMethodSettings = paymentMethodOptions
  let fundPoolOptions = resolveLedgerFundPools(null)
  let fundPoolSettings = fundPoolOptions
  let baseCurrency = 'HKD'
  let currencyOptions = ['HKD']
  let settleBuckets: ReturnType<typeof buildSettleBuckets> = []
  let settleEntityLabel: string | null = null
  let recurringDue: Awaited<ReturnType<typeof listDueRecurringOccurrences>> = []
  let recurringRules: Array<{
    id: string
    type: 'INCOME' | 'EXPENSE'
    category: string
    content: string | null
    amount: number
    currency: string
    fundPool: string | null
    active: boolean
    cadence: string
    nextDueLabel: string
    remindDaysBefore: number
    isPayable: boolean
    paymentMethod: string | null
    project: { id: string; code: string; title: string } | null
    occurrenceCount: number
  }> = []
  let entityBindOptions: { id: string; name: string; code: string | null }[] = []
  let entityLedgerOptions: Array<{ id: string; label: string; depth: number }> = []
  let entityL1Bindings: Array<{
    ledgerType: 'INCOME' | 'EXPENSE'
    l1Name: string
    entityId: string
  }> = []
  let incomeCount = 0
  let expenseCount = 0
  let payableCount = 0
  let recurringDueCount = 0
  let myEntriesCount = 0
  let ledgerListCounts: Partial<Record<LedgerListTab, number>> = {}
  const canBindEntities =
    canManageFinance && can(session, 'manageEntities')

  const ledgerInclude = {
    project: { select: { id: true, code: true, title: true } },
    attachments: { orderBy: { createdAt: 'asc' as const } },
    statusUpdates: {
      orderBy: { createdAt: 'desc' as const },
      include: { author: { select: { name: true } } },
    },
  }

  function mapEntry(e: {
    id: string
    type: 'INCOME' | 'EXPENSE'
    date: Date
    amount: number
    category: string | null
    content: string | null
    note: string | null
    paymentMethod: string | null
    fundPool?: string | null
    currency?: string | null
    fxRate?: number | null
    projectId: string | null
    voidedAt: Date | null
    voidReason: string | null
    project: { id: string; code: string; title: string } | null
    attachments: Array<{
      id: string
      fileUrl: string
      fileName: string | null
      sourceName: string | null
      size: number | null
    }>
    statusUpdates: Array<{
      id: string
      body: string
      createdAt: Date
      author: { name: string }
    }>
  }): LedgerRow {
    return {
      id: e.id,
      type: e.type,
      dateLabel: formatHkDate(e.date),
      amount: e.amount,
      category: e.category,
      content: e.content,
      note: e.note,
      paymentMethod: e.paymentMethod,
      fundPool: e.fundPool ?? null,
      currency: e.currency ?? 'HKD',
      fxRate: e.fxRate ?? null,
      project: e.project,
      voidedAtLabel: e.voidedAt ? formatHkDate(e.voidedAt) : null,
      voidReason: e.voidReason,
      attachments: e.attachments.map((a) => ({
        id: a.id,
        fileUrl: a.fileUrl,
        fileName: a.fileName,
        sourceName: a.sourceName,
        size: a.size,
      })),
      updates: e.statusUpdates.map((u) => ({
        id: u.id,
        body: u.body,
        createdAtLabel: u.createdAt.toLocaleString('zh-HK', {
          timeZone: 'Asia/Hong_Kong',
        }),
        authorName: u.author.name,
      })),
    }
  }

  try {
    const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
    incomeCategoryTree = resolveLedgerCategoryTree('INCOME', company)
    expenseCategoryTree = resolveLedgerCategoryTree('EXPENSE', company)
    categorySettings = resolveInitialCategoryLists(
      company?.ledgerIncomeCategories,
      company?.ledgerExpenseCategories
    )
    paymentMethodOptions = resolveLedgerPaymentMethods(company)
    paymentMethodSettings = company?.ledgerPaymentMethods?.trim()
      ? paymentMethodOptions
      : [...paymentMethodOptions]
    fundPoolOptions = resolveLedgerFundPools(company)
    fundPoolSettings = company?.ledgerFundPools?.trim()
      ? fundPoolOptions
      : [...fundPoolOptions]
    const currencies = resolveCompanyCurrencies(company)
    baseCurrency = currencies.baseCurrency
    currencyOptions = currencies.allowed

    // Header cards + tab badge counts (cheap aggregates／counts — every tab).
    if (canViewFinance) {
      const [
        incomeAgg,
        expenseAgg,
        projectIncomeAgg,
        projectExpenseAgg,
        companyIncomeAgg,
        companyExpenseAgg,
        arRows,
        incomeCnt,
        expenseCnt,
        payableCnt,
      ] = await Promise.all([
        prisma.ledgerEntry.aggregate({
          where: { ...LEDGER_NOT_VOIDED, type: 'INCOME' },
          _sum: { amountBase: true, amount: true },
        }),
        prisma.ledgerEntry.aggregate({
          where: { ...LEDGER_NOT_VOIDED, type: 'EXPENSE' },
          _sum: { amountBase: true, amount: true },
        }),
        needsOverviewSplit
          ? prisma.ledgerEntry.aggregate({
              where: {
                ...LEDGER_NOT_VOIDED,
                type: 'INCOME',
                projectId: { not: null },
              },
              _sum: { amountBase: true, amount: true },
            })
          : Promise.resolve({
              _sum: {
                amountBase: null as number | null,
                amount: null as number | null,
              },
            }),
        needsOverviewSplit
          ? prisma.ledgerEntry.aggregate({
              where: {
                ...LEDGER_NOT_VOIDED,
                type: 'EXPENSE',
                projectId: { not: null },
              },
              _sum: { amountBase: true, amount: true },
            })
          : Promise.resolve({
              _sum: {
                amountBase: null as number | null,
                amount: null as number | null,
              },
            }),
        needsOverviewSplit
          ? prisma.ledgerEntry.aggregate({
              where: { ...LEDGER_NOT_VOIDED, type: 'INCOME', projectId: null },
              _sum: { amountBase: true, amount: true },
            })
          : Promise.resolve({
              _sum: {
                amountBase: null as number | null,
                amount: null as number | null,
              },
            }),
        needsOverviewSplit
          ? prisma.ledgerEntry.aggregate({
              where: { ...LEDGER_NOT_VOIDED, type: 'EXPENSE', projectId: null },
              _sum: { amountBase: true, amount: true },
            })
          : Promise.resolve({
              _sum: {
                amountBase: null as number | null,
                amount: null as number | null,
              },
            }),
        prisma.receivable.findMany({
          where: { status: { not: 'WAIVED' } },
          select: { amount: true, paidAmount: true },
        }),
        prisma.ledgerEntry.count({
          where: { ...LEDGER_NOT_VOIDED, type: 'INCOME' },
        }),
        prisma.ledgerEntry.count({
          where: { ...LEDGER_NOT_VOIDED, type: 'EXPENSE' },
        }),
        prisma.ledgerEntry.count({
          where: {
            ...LEDGER_NOT_VOIDED,
            type: 'EXPENSE',
            isPayable: true,
            payablePaidAt: null,
          },
        }),
      ])

      const pickSum = (s: {
        amountBase?: number | null
        amount?: number | null
      }) => roundMoney(s.amountBase ?? s.amount ?? 0)
      income = pickSum(incomeAgg._sum)
      expense = pickSum(expenseAgg._sum)
      projectIncome = pickSum(projectIncomeAgg._sum)
      projectExpense = pickSum(projectExpenseAgg._sum)
      companyIncome = pickSum(companyIncomeAgg._sum)
      companyExpense = pickSum(companyExpenseAgg._sum)
      for (const r of arRows) {
        arBilled += r.amount
        arCollected += r.paidAmount
      }
      arBilled = roundMoney(arBilled)
      arCollected = roundMoney(arCollected)
      incomeCount = incomeCnt
      expenseCount = expenseCnt
      payableCount = payableCnt
      openPayableTotal = await sumOpenPayables()
    } else if (canLedger) {
      const [myIncomeAgg, myExpenseAgg, myCnt, payableCnt] = await Promise.all([
        prisma.ledgerEntry.aggregate({
          where: {
            ...LEDGER_NOT_VOIDED,
            type: 'INCOME',
            createdById: session.userId,
          },
          _sum: { amountBase: true, amount: true },
        }),
        prisma.ledgerEntry.aggregate({
          where: {
            ...LEDGER_NOT_VOIDED,
            type: 'EXPENSE',
            createdById: session.userId,
          },
          _sum: { amountBase: true, amount: true },
        }),
        prisma.ledgerEntry.count({
          where: { createdById: session.userId },
        }),
        prisma.ledgerEntry.count({
          where: {
            ...LEDGER_NOT_VOIDED,
            type: 'EXPENSE',
            isPayable: true,
            payablePaidAt: null,
            createdById: session.userId,
          },
        }),
      ])
      income = roundMoney(myIncomeAgg._sum.amountBase ?? myIncomeAgg._sum.amount ?? 0)
      expense = roundMoney(myExpenseAgg._sum.amountBase ?? myExpenseAgg._sum.amount ?? 0)
      myIncomeTotal = income
      myExpenseTotal = expense
      myEntriesCount = myCnt
      payableCount = payableCnt
      openPayableTotal = await sumOpenPayables({ createdById: session.userId })
    }

    if (canLedger && canViewFinance) {
      myEntriesCount = await prisma.ledgerEntry.count({
        where: { createdById: session.userId },
      })
    }

    if (canLedger || canViewFinance) {
      if (needsRecurring) {
        recurringDue = await listDueRecurringOccurrences()
        recurringDueCount = recurringDue.length
        const rules = await listRecurringRules()
        recurringRules = rules.map((r) => ({
          id: r.id,
          type: r.type,
          category: r.category,
          content: r.content,
          amount: r.amount,
          currency: r.currency || 'HKD',
          fundPool: r.fundPool ?? null,
          active: r.active,
          cadence: formatRecurringCadence(r.intervalUnit, r.intervalCount),
          nextDueLabel: formatHkDate(r.nextDueDate),
          remindDaysBefore: r.remindDaysBefore,
          isPayable: r.isPayable,
          paymentMethod: r.paymentMethod,
          project: r.project,
          occurrenceCount: r._count.occurrences,
        }))
      } else {
        // Badge only — skip ensureRecurringOccurrences side-effects off this tab.
        recurringDueCount = await prisma.ledgerRecurringOccurrence.count({
          where: { status: { in: ['DUE', 'SNOOZED'] } },
        })
      }
    }

    if (needsEntityLedgerOpts || needsEntityBindOpts) {
      try {
        if (await isModuleActive('entities')) {
          if (needsEntityLedgerOpts) {
            const { flattenEntityOptions, loadEntityForestForUser } = await import(
              '@/lib/entity-tree'
            )
            const { isEntityStaff } = await import('@/lib/entities')
            const forest = await loadEntityForestForUser({
              staff: isEntityStaff(session),
              userId: session.userId,
            })
            entityLedgerOptions = flattenEntityOptions(forest)
          }
          if (needsEntityBindOpts && canManageFinance) {
            const [ents, binds] = await Promise.all([
              prisma.entity.findMany({
                where: { status: 'ACTIVE' },
                orderBy: [{ depth: 'asc' }, { name: 'asc' }],
                select: { id: true, name: true, code: true },
              }),
              prisma.entityCategoryBinding.findMany({
                select: { ledgerType: true, l1Name: true, entityId: true },
              }),
            ])
            entityBindOptions = ents
            entityL1Bindings = binds
          }
        }
      } catch {
        // Entity tables may not exist yet before migration.
      }
    }

    if (needsFormExtras) {
      projectOptions = await prisma.project.findMany({
        where: { status: { in: ['ACTIVE', 'ON_HOLD'] } },
        orderBy: { updatedAt: 'desc' },
        take: 200,
        select: { id: true, code: true, title: true },
      })
    }

    if (needsLedgerList) {
      const typeFilter =
        activeTab === 'income' ? ('INCOME' as const) : ('EXPENSE' as const)
      const listScope = {
        ...(canViewFinance ? {} : { createdById: session.userId }),
        ...(currencyFilter ? { currency: currencyFilter } : {}),
        type: typeFilter,
      }
      const [entries, activeCnt, voidedCnt] = await Promise.all([
        prisma.ledgerEntry.findMany({
          where: {
            ...listScope,
            ...ledgerVoidWhere,
          },
          orderBy: [{ createdAt: 'desc' }, { date: 'desc' }],
          take: LEDGER_LIST_RECENT_TAKE,
          include: ledgerInclude,
        }),
        prisma.ledgerEntry.count({
          where: { ...listScope, ...LEDGER_NOT_VOIDED },
        }),
        prisma.ledgerEntry.count({
          where: { ...listScope, voidedAt: { not: null } },
        }),
      ])
      ledgerRows = entries.map(mapEntry)
      ledgerListCounts = { active: activeCnt, voided: voidedCnt }
    }

    if (needsSettle) {
      let entityIds: string[] | null = null
      if (settleEntityId) {
        const { listEntitySubtreeIds } = await import('@/lib/entity-tree')
        const ent = await prisma.entity.findFirst({
          where: { id: settleEntityId },
          select: { id: true, name: true, code: true },
        })
        if (ent) {
          settleEntityLabel = ent.code ? `${ent.name}（${ent.code}）` : ent.name
          entityIds = await listEntitySubtreeIds(ent.id)
        }
      }
      const settleRows = await prisma.ledgerEntry.findMany({
        where: {
          ...LEDGER_NOT_VOIDED,
          ...(canViewFinance ? {} : { createdById: session.userId }),
          ...(entityIds ? { entityId: { in: entityIds } } : {}),
        },
        select: {
          type: true,
          amount: true,
          amountBase: true,
          currency: true,
        },
        take: 5000,
      })
      settleBuckets = buildSettleBuckets(settleRows)
    }

    if (needsMyEntries) {
      const myScope = { createdById: session.userId }
      const [mine, activeCnt, voidedCnt] = await Promise.all([
        prisma.ledgerEntry.findMany({
          where: { ...myScope, ...ledgerVoidWhere },
          orderBy: [{ createdAt: 'desc' }, { date: 'desc' }],
          take: LEDGER_LIST_RECENT_TAKE,
          include: ledgerInclude,
        }),
        prisma.ledgerEntry.count({
          where: { ...myScope, ...LEDGER_NOT_VOIDED },
        }),
        prisma.ledgerEntry.count({
          where: { ...myScope, voidedAt: { not: null } },
        }),
      ])
      myEntryRows = mine.map(mapEntry)
      ledgerListCounts = { active: activeCnt, voided: voidedCnt }
      // Totals: reuse header aggregates for non-finance users; finance users
      // need personal sums only on this tab.
      if (canViewFinance) {
        const [mi, me] = await Promise.all([
          prisma.ledgerEntry.aggregate({
            where: {
              ...LEDGER_NOT_VOIDED,
              type: 'INCOME',
              createdById: session.userId,
            },
            _sum: { amount: true },
          }),
          prisma.ledgerEntry.aggregate({
            where: {
              ...LEDGER_NOT_VOIDED,
              type: 'EXPENSE',
              createdById: session.userId,
            },
            _sum: { amount: true },
          }),
        ])
        myIncomeTotal = roundMoney(mi._sum.amount || 0)
        myExpenseTotal = roundMoney(me._sum.amount || 0)
      }
    }

    if (needsReceivables) {
      const budgets = await listProjectReceivableBudgets({
        monthFrom: from,
        monthTo: to,
      })
      dueInMonthProjects = budgets.dueInMonthProjects
      overdueProjects = budgets.overdueProjects
      dueInMonthTotal = budgets.dueInMonthTotal
      overdueTotal = budgets.overdueTotal
    }

    if (needsPayablesList) {
      openPayables = canViewFinance
        ? await listOpenPayables()
        : await listOpenPayables({ createdById: session.userId })
      payableCount = openPayables.length
    }
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  const arOutstanding = roundMoney(Math.max(0, arBilled - arCollected))

  const tabCounts: Partial<Record<FinanceTab, number>> = {
    income: incomeCount,
    expense: expenseCount,
    payables: payableCount,
    recurring: recurringDueCount,
    'my-entries': myEntriesCount,
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">財務</h1>
        <p className="mt-1 text-sm text-zinc-500">
          {canViewFinance
            ? '收入／支出雙方總結；應收、應付分欄處理；報表可按期間產生 PDF。'
            : '可入帳與查自己的帳目；公司總覽與應收僅財務員／管理員可見。'}
        </p>
      </div>

      {dbError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          資料庫尚未就緒：{dbError}
        </div>
      ) : (
        <>
          {/* 雙方總結：收入側 / 支出側 */}
          <div className="grid gap-3 lg:grid-cols-2">
            <section className="rounded-2xl border border-zinc-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-zinc-900">收入側</h2>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    {canViewFinance ? '應收' : '我的收入'}
                  </div>
                  <div className="mt-1 text-sm font-semibold sm:text-lg">
                    {formatHkd(canViewFinance ? arBilled : myIncomeTotal || income)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    {canViewFinance ? '已收' : 'Ledger 收入'}
                  </div>
                  <div className="mt-1 text-sm font-semibold sm:text-lg">
                    {formatHkd(canViewFinance ? arCollected : income)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    {canViewFinance ? '未收' : '—'}
                  </div>
                  <div className="mt-1 text-sm font-semibold sm:text-lg">
                    {canViewFinance ? formatHkd(arOutstanding) : '—'}
                  </div>
                </div>
              </div>
              {canViewFinance ? (
                <p className="mt-2 text-xs text-zinc-500">
                  Ledger 收入 {formatHkd(income)}（含應收收款）
                </p>
              ) : null}
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-zinc-900">支出側</h2>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Ledger 支出
                  </div>
                  <div className="mt-1 text-sm font-semibold sm:text-lg">{formatHkd(expense)}</div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    應付未付
                  </div>
                  <div className="mt-1 text-sm font-semibold sm:text-lg">
                    {formatHkd(openPayableTotal)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    結餘
                  </div>
                  <div className="mt-1 text-sm font-semibold sm:text-lg">
                    {formatHkd(income - expense)}
                  </div>
                </div>
              </div>
              <p className="mt-2 text-xs text-zinc-500">支出含未付應付款（已計盈虧）</p>
            </section>
          </div>

          <FinanceTabNav
            active={activeTab}
            tabs={allowedTabs}
            month={monthValue}
            currency={currencyFilter}
            counts={tabCounts}
          />

          {activeTab === 'overview' ? (
            <div className="space-y-4">
              {canViewFinance ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-zinc-200 bg-white p-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      項目相關 Ledger
                    </div>
                    <div className="mt-2 text-sm text-zinc-600">
                      收入 {formatHkd(projectIncome)} · 支出 {formatHkd(projectExpense)}
                    </div>
                    <div className="mt-1 text-lg font-semibold text-zinc-900">
                      結餘 {formatHkd(projectIncome - projectExpense)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-zinc-200 bg-white p-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      公司恆常 Ledger
                    </div>
                    <div className="mt-2 text-sm text-zinc-600">
                      收入 {formatHkd(companyIncome)} · 支出 {formatHkd(companyExpense)}
                    </div>
                    <div className="mt-1 text-lg font-semibold text-zinc-900">
                      結餘 {formatHkd(companyIncome - companyExpense)}
                    </div>
                  </div>
                </div>
              ) : null}
              <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-600">
                <h2 className="text-sm font-semibold text-zinc-900">本頁分類</h2>
                <p className="mt-2 text-xs text-zinc-500">
                  「收入／支出」入帳；「應收款」跟客帳；「應付款」跟未付支出；「我的帳目」只看自己建立的；「財務報表」產生期間 PDF；「分類設置」可設最多 4 層收支分類。
                </p>
              </section>
            </div>
          ) : null}

          {activeTab === 'income' ? (
            <div className="space-y-3">
              <LedgerListTabNav
                financeTab="income"
                active={ledgerListTab}
                tabs={[...LEDGER_LIST_TABS]}
                month={monthValue}
                currency={currencyFilter}
                counts={ledgerListCounts}
              />
              {multiCurrencyOn ? (
                <FinanceCurrencyFilter
                  tab="income"
                  month={monthValue}
                  currencies={currencyOptions}
                  active={currencyFilter}
                  ledger={ledgerListTab}
                />
              ) : null}
              <FinanceLedgerPanel
                canManage={canManage && ledgerListTab === 'active'}
                projects={projectOptions}
                incomeCategoryTree={incomeCategoryTree}
                expenseCategoryTree={expenseCategoryTree}
                entries={ledgerRows}
                projectIncome={projectIncome}
                projectExpense={projectExpense}
                companyIncome={companyIncome}
                companyExpense={companyExpense}
                showSummaryCards={false}
                entryType="INCOME"
                title={ledgerListTab === 'voided' ? '已撤銷收入' : undefined}
                description={
                  ledgerListTab === 'voided'
                    ? `僅供稽核查閱（最近 ${LEDGER_LIST_RECENT_TAKE} 筆）；已撤銷帳目不計入盈虧與報表。`
                    : `列表只顯示最近 ${LEDGER_LIST_RECENT_TAKE} 筆輸入。查全部請用帳目篩選查詢。`
                }
                queryAllHref="/finance/ledger-query?type=INCOME"
                aiModuleActive={aiModuleActive}
                paymentMethodOptions={paymentMethodOptions}
                fundPoolOptions={fundPoolOptions}
                entityOptions={entityLedgerOptions}
                multiCurrencyOn={multiCurrencyOn}
                currencyOptions={currencyOptions}
                baseCurrency={baseCurrency}
                defaultCurrency={currencyFilter || baseCurrency}
              />
            </div>
          ) : null}

          {activeTab === 'expense' ? (
            <div className="space-y-3">
              <LedgerListTabNav
                financeTab="expense"
                active={ledgerListTab}
                tabs={[...LEDGER_LIST_TABS]}
                month={monthValue}
                currency={currencyFilter}
                counts={ledgerListCounts}
              />
              {multiCurrencyOn ? (
                <FinanceCurrencyFilter
                  tab="expense"
                  month={monthValue}
                  currencies={currencyOptions}
                  active={currencyFilter}
                  ledger={ledgerListTab}
                />
              ) : null}
              <FinanceLedgerPanel
                canManage={canManage && ledgerListTab === 'active'}
                projects={projectOptions}
                incomeCategoryTree={incomeCategoryTree}
                expenseCategoryTree={expenseCategoryTree}
                entries={ledgerRows}
                projectIncome={projectIncome}
                projectExpense={projectExpense}
                companyIncome={companyIncome}
                companyExpense={companyExpense}
                showSummaryCards={false}
                entryType="EXPENSE"
                title={ledgerListTab === 'voided' ? '已撤銷支出' : undefined}
                description={
                  ledgerListTab === 'voided'
                    ? `僅供稽核查閱（最近 ${LEDGER_LIST_RECENT_TAKE} 筆）；已撤銷帳目不計入盈虧與報表。`
                    : `列表只顯示最近 ${LEDGER_LIST_RECENT_TAKE} 筆輸入。查全部請用帳目篩選查詢。`
                }
                queryAllHref="/finance/ledger-query?type=EXPENSE"
                aiModuleActive={aiModuleActive}
                paymentMethodOptions={paymentMethodOptions}
                fundPoolOptions={fundPoolOptions}
                entityOptions={entityLedgerOptions}
                multiCurrencyOn={multiCurrencyOn}
                currencyOptions={currencyOptions}
                baseCurrency={baseCurrency}
                defaultCurrency={currencyFilter || baseCurrency}
              />
            </div>
          ) : null}

          {activeTab === 'receivables' && canViewFinance ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-zinc-800">
                <Link href="/finance/accounts" className="underline">
                  客戶應收查詢（聯絡人／公司名稱）
                </Link>
              </div>
              <FinanceReceivablesMonth
                monthValue={monthValue}
                monthLabel={monthLabel(year, month)}
                dueInMonthProjects={dueInMonthProjects}
                dueInMonthTotal={dueInMonthTotal}
                overdueProjects={overdueProjects}
                overdueTotal={overdueTotal}
                prevMonth={monthInputValue(prev.year, prev.month)}
                nextMonth={monthInputValue(next.year, next.month)}
                currency={currencyFilter}
              />
              <p className="text-xs text-zinc-500">
                按項目看餘款。登記收款或 Ledger「應收收款」都會入現金帳並沖期數。
              </p>
            </div>
          ) : null}

          {activeTab === 'payables' ? (
            <FinancePayablesPanel
              items={openPayables}
              total={openPayableTotal}
              canManage={canManage}
              title={canViewFinance ? '應付款（未付）' : '我建立的應付款（未付）'}
              paymentMethodOptions={paymentMethodOptions}
            />
          ) : null}

          {activeTab === 'recurring' ? (
            <FinanceRecurringPanel
              canManage={canManage}
              canManageFinance={canManageFinance}
              projects={projectOptions}
              incomeCategoryTree={incomeCategoryTree}
              expenseCategoryTree={expenseCategoryTree}
              paymentMethodOptions={paymentMethodOptions}
              fundPoolOptions={fundPoolOptions}
              dueItems={recurringDue}
              rules={recurringRules}
              entityOptions={entityLedgerOptions}
              multiCurrencyOn={multiCurrencyOn}
              currencyOptions={currencyOptions}
              baseCurrency={baseCurrency}
            />
          ) : null}

          {activeTab === 'my-entries' && canLedger ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-zinc-500">
                  只顯示你建立的最近 {LEDGER_LIST_RECENT_TAKE} 筆；查全部請用篩選列表或帳目篩選查詢。
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/finance/ledger-query"
                    className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-800"
                  >
                    帳目篩選查詢
                  </Link>
                  <Link
                    href="/finance/my-entries"
                    className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white"
                  >
                    篩選／產生列表
                  </Link>
                </div>
              </div>
              <LedgerListTabNav
                financeTab="my-entries"
                active={ledgerListTab}
                tabs={[...LEDGER_LIST_TABS]}
                month={monthValue}
                currency={currencyFilter}
                counts={ledgerListCounts}
              />
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-zinc-200 bg-white p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    我的收入
                  </div>
                  <div className="mt-1 text-lg font-semibold">{formatHkd(myIncomeTotal)}</div>
                </div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    我的支出
                  </div>
                  <div className="mt-1 text-lg font-semibold">{formatHkd(myExpenseTotal)}</div>
                </div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    {ledgerListTab === 'voided' ? '已撤銷筆數' : '有效筆數'}
                  </div>
                  <div className="mt-1 text-lg font-semibold">
                    {ledgerListCounts[ledgerListTab] ?? myEntryRows.length}
                  </div>
                </div>
              </div>
              <FinanceLedgerPanel
                canManage={canManage && ledgerListTab === 'active'}
                projects={projectOptions}
                incomeCategoryTree={incomeCategoryTree}
                expenseCategoryTree={expenseCategoryTree}
                entries={myEntryRows}
                projectIncome={0}
                projectExpense={0}
                companyIncome={0}
                companyExpense={0}
                showSummaryCards={false}
                entryType="ALL"
                title={ledgerListTab === 'voided' ? '我已撤銷的帳目' : '我建立的帳目'}
                description={
                  ledgerListTab === 'voided'
                    ? `僅供稽核查閱（最近 ${LEDGER_LIST_RECENT_TAKE} 筆）；已撤銷帳目不計入盈虧與報表。`
                    : `最近 ${LEDGER_LIST_RECENT_TAKE} 筆輸入。完整日期篩選與 PDF／列印請用「篩選／產生列表」或帳目篩選查詢。`
                }
                queryAllHref="/finance/my-entries"
                paymentMethodOptions={paymentMethodOptions}
                fundPoolOptions={fundPoolOptions}
                aiModuleActive={aiModuleActive}
                entityOptions={entityLedgerOptions}
                multiCurrencyOn={multiCurrencyOn}
                currencyOptions={currencyOptions}
                baseCurrency={baseCurrency}
                defaultCurrency={baseCurrency}
              />
            </div>
          ) : null}

          {activeTab === 'settle' && multiCurrencyOn ? (
            <div className="space-y-3">
              <form
                method="get"
                className="flex flex-wrap items-end gap-2 rounded-2xl border border-zinc-200 bg-white p-3"
              >
                <input type="hidden" name="tab" value="settle" />
                {monthValue ? <input type="hidden" name="month" value={monthValue} /> : null}
                <label className="text-xs text-zinc-600">
                  篩選實體（含下線）
                  <select
                    name="entityId"
                    defaultValue={settleEntityId || ''}
                    className="mt-1 block min-w-[14rem] rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                  >
                    <option value="">全公司</option>
                    {entityLedgerOptions.map((e) => (
                      <option key={e.id} value={e.id}>
                        {'\u00A0'.repeat(Math.max(0, e.depth) * 2)}
                        {e.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white"
                >
                  套用
                </button>
              </form>
              <FinanceSettlePanel
                baseCurrency={baseCurrency}
                buckets={settleBuckets}
                entityLabel={settleEntityLabel}
              />
            </div>
          ) : null}

          {activeTab === 'reports' ? (
            <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-zinc-900">財務報表入口</h2>
              <ul className="space-y-2 text-sm">
                {canViewFinance ? (
                  <>
                    <li>
                      <Link href="/finance/ledger-query" className="font-semibold underline">
                        帳目篩選查詢（支付方式／資金池／分類／搜尋 → 總結＋PDF／Excel）
                      </Link>
                    </li>
                    <li>
                      <Link href="/finance/report" className="font-semibold underline">
                        公司財務報表（按月／年／自訂期 PDF）
                      </Link>
                    </li>
                    <li>
                      <Link href="/finance/accounts" className="font-semibold underline">
                        客戶應收查詢／對帳／付款通知
                      </Link>
                    </li>
                  </>
                ) : null}
                {canLedger ? (
                  <li>
                    <Link href="/finance/my-entries" className="font-semibold underline">
                      我的帳目列表（篩選／列印）
                    </Link>
                  </li>
                ) : null}
                <li>
                  <Link href="/projects" className="font-semibold underline">
                    項目財務報告（於各項目產生）
                  </Link>
                </li>
              </ul>
            </section>
          ) : null}

          {activeTab === 'categories' && canManageFinance ? (
            <div className="space-y-4">
              <FinanceCategorySettingsForm
                initialIncome={categorySettings.income}
                initialExpense={categorySettings.expense}
                entityOptions={entityBindOptions}
                entityBindings={entityL1Bindings}
                canBindEntity={canBindEntities}
              />
              <FinancePaymentMethodSettingsForm initialMethods={paymentMethodSettings} />
              <FinanceFundPoolSettingsForm initialPools={fundPoolSettings} />
              {multiCurrencyOn ? (
                <FinanceCurrencySettingsForm
                  initialBase={baseCurrency}
                  initialAllowed={currencyOptions}
                />
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
