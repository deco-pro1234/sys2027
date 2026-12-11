import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { requireModule, ModuleDisabledError } from '@/lib/modules'
import { toCsvWithBom } from '@/lib/csv'
import {
  buildLedgerQueryReport,
  ledgerQuerySearchParams,
  normalizeLedgerQueryFilters,
} from '@/lib/ledger-query-report'
import { attachmentContentDisposition } from '@/lib/content-disposition'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * GET /api/finance/ledger-query-export?...filters
 * Excel-friendly CSV (UTF-8 BOM) for the filtered ledger query.
 */
export async function GET(request: Request) {
  const session = await getSession().catch(() => null)
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (!can(session, 'viewFinance')) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  try {
    await requireModule('finance')
  } catch (e) {
    if (e instanceof ModuleDisabledError) {
      return NextResponse.json({ error: e.message }, { status: 403 })
    }
    throw e
  }

  const url = new URL(request.url)
  const raw: Record<string, string | undefined> = {}
  for (const key of [
    'from',
    'to',
    'type',
    'paymentMethod',
    'fundPool',
    'category',
    'q',
    'take',
  ]) {
    raw[key] = url.searchParams.get(key) || undefined
  }

  const report = await buildLedgerQueryReport(raw, { scopeLabel: '公司帳目查詢' })
  const filters = normalizeLedgerQueryFilters(raw)

  const headers = [
    '日期',
    '類型',
    '分類',
    '項目',
    '支付方式',
    '資金池',
    '幣種',
    '匯率',
    '金額',
    '本位金額',
    '內容',
    '備註',
  ]
  const rows = report.rows.map((r) => [
    r.dateLabel,
    r.typeLabel,
    r.category,
    r.projectLabel,
    r.paymentMethod,
    r.fundPool,
    r.currency,
    r.fxRate,
    r.amount,
    r.amountBase,
    r.content,
    r.note,
  ])

  const csv = toCsvWithBom(headers, rows)
  const qs = ledgerQuerySearchParams(filters).toString().replace(/[^\w=-]/g, '_').slice(0, 40)
  const filename = `ledger-query-${filters.from || 'all'}-${filters.to || 'all'}${qs ? `-${qs}` : ''}.csv`

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': attachmentContentDisposition(filename),
      'Cache-Control': 'no-store',
    },
  })
}
