import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { requireModule } from '@/lib/modules'
import {
  buildLedgerQueryReport,
  ledgerQuerySearchParams,
  normalizeLedgerQueryFilters,
} from '@/lib/ledger-query-report'
import PrintTitle from '@/components/PrintTitle'
import LedgerQueryPrintLive from '@/components/LedgerQueryPrintLive'

export const dynamic = 'force-dynamic'

export default async function LedgerQueryPrintPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'viewFinance')) redirect('/finance')
  await requireModule('finance')

  const sp = await searchParams
  const filters = normalizeLedgerQueryFilters(sp)
  const report = await buildLedgerQueryReport(sp, { scopeLabel: '公司帳目查詢' })
  const backQs = ledgerQuerySearchParams(filters)

  return (
    <div className="space-y-4">
      <PrintTitle title={`帳目查詢 · ${report.periodLabel}`} />
      <div className="no-print">
        <Link
          href={`/finance/ledger-query${backQs.toString() ? `?${backQs.toString()}` : ''}`}
          className="inline-flex rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-800"
        >
          ← 返回帳目查詢
        </Link>
      </div>
      <LedgerQueryPrintLive
        data={{
          title: '帳目篩選報告',
          issuedAtIso: new Date().toISOString(),
          report,
        }}
      />
    </div>
  )
}
