import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { requireModule } from '@/lib/modules'
import { assertEntityAccess } from '@/lib/entities'
import {
  buildLedgerQueryReport,
  ledgerQuerySearchParams,
  normalizeLedgerQueryFilters,
} from '@/lib/ledger-query-report'
import PrintTitle from '@/components/PrintTitle'
import LedgerQueryPrintLive from '@/components/LedgerQueryPrintLive'

export const dynamic = 'force-dynamic'

export default async function EntityLedgerQueryPrintPage({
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

  const { id } = await params
  try {
    await assertEntityAccess(session, id, 'VIEW')
  } catch {
    notFound()
  }

  const sp = await searchParams
  const filters = normalizeLedgerQueryFilters(sp)
  const report = await buildLedgerQueryReport(sp, { entityId: id })
  const backQs = ledgerQuerySearchParams(filters)
  const entityLabel = report.entity
    ? `${report.entity.name}${report.entity.code ? ` · ${report.entity.code}` : ''}`
    : '實體'

  return (
    <div className="space-y-4">
      <PrintTitle title={`實體帳目查詢 · ${entityLabel}`} />
      <div className="no-print">
        <Link
          href={`/entities/${id}/ledger-query${backQs.toString() ? `?${backQs.toString()}` : ''}`}
          className="inline-flex rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-800"
        >
          ← 返回實體帳目查詢
        </Link>
      </div>
      <LedgerQueryPrintLive
        data={{
          title: `實體帳目篩選報告 · ${entityLabel}`,
          issuedAtIso: new Date().toISOString(),
          report,
        }}
      />
    </div>
  )
}
