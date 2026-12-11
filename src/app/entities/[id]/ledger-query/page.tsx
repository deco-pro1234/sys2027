import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { isModuleActive, requireModule } from '@/lib/modules'
import { prisma } from '@/lib/prisma'
import { formatMoney } from '@/lib/money'
import { assertEntityAccess, getEntityOrThrow } from '@/lib/entities'
import { resolveLedgerPaymentMethods } from '@/lib/ledger-payment-methods'
import { resolveLedgerFundPools } from '@/lib/ledger-fund-pools'
import {
  buildLedgerQueryReport,
  ledgerQueryCategoryOptions,
  ledgerQuerySearchParams,
  normalizeLedgerQueryFilters,
} from '@/lib/ledger-query-report'
import { hkStartOfDay } from '@/lib/working-days'

export const dynamic = 'force-dynamic'

function defaultFromInput() {
  const d = new Date(hkStartOfDay().getTime() - 90 * 24 * 60 * 60 * 1000)
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' })
}

function todayInput() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' })
}

export default async function EntityLedgerQueryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'viewEntities')) redirect('/')
  await requireModule('entities')
  await requireModule('finance')
  if (!(await isModuleActive('finance'))) redirect('/')

  const { id } = await params
  try {
    await assertEntityAccess(session, id, 'VIEW')
  } catch {
    notFound()
  }

  let entity
  try {
    entity = await getEntityOrThrow(id)
  } catch {
    notFound()
  }

  const sp = await searchParams
  const hasAnyFilter = Boolean(
    sp.from ||
      sp.to ||
      sp.type ||
      sp.paymentMethod ||
      sp.fundPool ||
      sp.category ||
      sp.q
  )

  const defaults = {
    from: sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : defaultFromInput(),
    to: sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) ? sp.to : todayInput(),
    type: sp.type,
    paymentMethod: sp.paymentMethod,
    fundPool: sp.fundPool,
    category: sp.category,
    q: sp.q,
  }

  const filters = normalizeLedgerQueryFilters(hasAnyFilter ? sp : defaults)
  const queryInput = hasAnyFilter ? sp : { ...defaults }

  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const paymentMethods = resolveLedgerPaymentMethods(company)
  const fundPools = resolveLedgerFundPools(company)
  const categories = ledgerQueryCategoryOptions(company)

  let dbError = ''
  let report: Awaited<ReturnType<typeof buildLedgerQueryReport>> | null = null
  try {
    report = await buildLedgerQueryReport(queryInput, { entityId: id })
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  const qs = ledgerQuerySearchParams(
    normalizeLedgerQueryFilters(queryInput as Record<string, string | undefined>)
  )
  const basePath = `/entities/${id}/ledger-query`
  const printHref = `${basePath}/print?${qs.toString()}`
  const excelHref = `/api/finance/ledger-query-export?entityId=${encodeURIComponent(id)}&${qs.toString()}`

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900">實體帳目篩選查詢</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {entity.name}
            {entity.code ? ` · ${entity.code}` : ''} — 本節點與子孫 Ledger（含舊 L1
            未遷移帳）；可按支付方式、資金池、分類、關鍵字篩選並匯出 PDF／Excel。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/entities/${id}/finance-report`}
            className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-700"
          >
            ← 期間報表
          </Link>
          <Link
            href={`/entities/${id}`}
            className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-700"
          >
            返回實體
          </Link>
          {report ? (
            <>
              <Link
                href={printHref}
                className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white"
              >
                產生 PDF／列印
              </Link>
              <a
                href={excelHref}
                className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-800"
              >
                下載 Excel（CSV）
              </a>
            </>
          ) : null}
        </div>
      </div>

      <form
        method="get"
        className="grid gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <label className="text-sm">
          <span className="mb-1 block text-xs text-zinc-500">由</span>
          <input
            type="date"
            name="from"
            defaultValue={filters.from || defaults.from}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs text-zinc-500">至</span>
          <input
            type="date"
            name="to"
            defaultValue={filters.to || defaults.to}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs text-zinc-500">類型</span>
          <select
            name="type"
            defaultValue={filters.type}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2"
          >
            <option value="">全部</option>
            <option value="INCOME">收入</option>
            <option value="EXPENSE">支出</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs text-zinc-500">支付方式</span>
          <select
            name="paymentMethod"
            defaultValue={filters.paymentMethod}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2"
          >
            <option value="">全部</option>
            <option value="__EMPTY__">（未填）</option>
            {paymentMethods.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs text-zinc-500">資金池（資金來源）</span>
          <select
            name="fundPool"
            defaultValue={filters.fundPool}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2"
          >
            <option value="">全部</option>
            <option value="__EMPTY__">（未填）</option>
            {fundPools.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs text-zinc-500">分類項目</span>
          <select
            name="category"
            defaultValue={filters.category}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2"
          >
            <option value="">全部</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm sm:col-span-2 lg:col-span-3">
          <span className="mb-1 block text-xs text-zinc-500">
            模糊搜尋（內容／備註／分類／支付方式／資金池／項目編號或名稱）
          </span>
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            placeholder="例如：九龍、銀行、材料"
            className="w-full rounded-xl border border-zinc-200 px-3 py-2"
          />
        </label>
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
          <button
            type="submit"
            className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white"
          >
            套用篩選
          </button>
          <Link
            href={basePath}
            className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-700"
          >
            重設
          </Link>
        </div>
      </form>

      {dbError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          無法載入帳目：{dbError}
        </div>
      ) : report ? (
        <>
          <div className="text-xs text-zinc-500">
            {report.periodLabel} · {report.filterLabel}
            {report.capped ? ` · 已截斷至前 ${report.take} 筆` : ''}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                收入（本位）
              </div>
              <div className="mt-1 text-lg font-semibold text-zinc-900">
                {formatMoney(report.incomeTotal, report.baseCurrency)}
              </div>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                支出（本位）
              </div>
              <div className="mt-1 text-lg font-semibold text-zinc-900">
                {formatMoney(report.expenseTotal, report.baseCurrency)}
              </div>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                結餘（本位）
              </div>
              <div className="mt-1 text-lg font-semibold text-zinc-900">
                {formatMoney(report.balance, report.baseCurrency)}
              </div>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                筆數
              </div>
              <div className="mt-1 text-lg font-semibold text-zinc-900">{report.count}</div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <SummaryList
              title="按分類"
              buckets={report.byCategory}
              baseCurrency={report.baseCurrency}
            />
            <SummaryList
              title="按支付方式"
              buckets={report.byPaymentMethod}
              baseCurrency={report.baseCurrency}
            />
            <SummaryList
              title="按資金池"
              buckets={report.byFundPool}
              baseCurrency={report.baseCurrency}
            />
          </div>

          <section className="rounded-2xl border border-zinc-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-zinc-900">詳細帳目</h2>
            {report.rows.length === 0 ? (
              <p className="mt-3 text-sm text-zinc-500">沒有符合條件的帳目。</p>
            ) : (
              <ul className="mt-2 divide-y divide-zinc-100 text-sm">
                {report.rows.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-start justify-between gap-2 py-3"
                  >
                    <div>
                      <div className="font-medium text-zinc-900">
                        {e.typeLabel} · {e.category}
                      </div>
                      {e.content ? (
                        <div className="mt-0.5 text-sm text-zinc-800">{e.content}</div>
                      ) : null}
                      <div className="mt-0.5 text-xs text-zinc-500">
                        {e.dateLabel}
                        {e.projectId ? (
                          <>
                            {' · '}
                            <Link href={`/projects/${e.projectId}`} className="underline">
                              {e.projectLabel}
                            </Link>
                          </>
                        ) : (
                          ` · ${e.projectLabel}`
                        )}
                        {e.paymentMethod ? ` · ${e.paymentMethod}` : ''}
                        {e.fundPool ? ` · 資金池 ${e.fundPool}` : ''}
                        {e.note ? ` · ${e.note}` : ''}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold text-zinc-900">
                        {formatMoney(e.amount, e.currency)}
                      </div>
                      {e.currency !== report.baseCurrency ? (
                        <div className="text-xs text-zinc-500">
                          ≈ {formatMoney(e.amountBase, report.baseCurrency)}
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}

function SummaryList({
  title,
  buckets,
  baseCurrency,
}: {
  title: string
  buckets: Array<{ key: string; amountBase: number; count: number }>
  baseCurrency: string
}) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-zinc-900">{title}</h2>
      {buckets.length === 0 ? (
        <p className="mt-2 text-sm text-zinc-500">—</p>
      ) : (
        <ul className="mt-2 divide-y divide-zinc-100 text-sm">
          {buckets.map((b) => (
            <li key={b.key} className="flex items-center justify-between gap-2 py-2">
              <span className="text-zinc-800">
                {b.key}
                <span className="ml-1 text-xs text-zinc-500">×{b.count}</span>
              </span>
              <span className="font-semibold text-zinc-900">
                {formatMoney(b.amountBase, baseCurrency)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
