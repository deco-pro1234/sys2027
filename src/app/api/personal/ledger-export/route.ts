import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { canUsePersonalWorkspace } from '@/lib/roles'
import { requireModule, ModuleDisabledError } from '@/lib/modules'
import { parseCompanyFinancePeriod } from '@/lib/company-finance-report'
import {
  buildPersonalLedgerExportBytes,
  buildPersonalLedgerExportPayload,
  type PersonalExportFormat,
} from '@/lib/personal-ledger-export'
import { attachmentContentDisposition } from '@/lib/content-disposition'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

function parseFormat(raw: string | null): PersonalExportFormat {
  const s = String(raw || 'zip').trim().toLowerCase()
  if (s === 'csv' || s === 'xlsx' || s === 'zip') return s
  return 'zip'
}

/**
 * GET /api/personal/ledger-export?mode=&year=&month=&from=&to=&format=zip|csv|xlsx
 * 私帳 Excel／CSV／ZIP（與公司公帳分離；現行私帳無附件）。
 */
export async function GET(request: Request) {
  const session = await getSession().catch(() => null)
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (!canUsePersonalWorkspace(session)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const url = new URL(request.url)
  const format = parseFormat(url.searchParams.get('format'))

  try {
    await requireModule('personal')

    const mode = url.searchParams.get('mode')
    const from = url.searchParams.get('from')
    const to = url.searchParams.get('to')
    const year = url.searchParams.get('year')
    const month = url.searchParams.get('month')

    // Default: all history (私帳列印頁亦允許不填日期)。
    const period =
      mode || from || to || year || month
        ? parseCompanyFinancePeriod({
            mode: mode || (from || to ? 'range' : undefined) || undefined,
            year: year || undefined,
            month: month || undefined,
            from: from || undefined,
            to: to || undefined,
          })
        : {
            from: new Date('2000-01-01T00:00:00+08:00'),
            to: new Date(`${new Date().getFullYear() + 1}-12-31T23:59:59.999+08:00`),
            label: '全部日期',
          }

    const payload = await buildPersonalLedgerExportPayload({
      userId: session.userId,
      userName: session.name || session.userId,
      period,
    })
    const { bytes, contentType, fileName } = await buildPersonalLedgerExportBytes(payload, format)

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': attachmentContentDisposition(fileName),
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    if (err instanceof ModuleDisabledError) {
      return NextResponse.json({ error: err.message }, { status: 403 })
    }
    const message = err instanceof Error ? err.message : 'export_failed'
    const status = /請填寫|請選擇|有效|不可早於|缺少/.test(message) ? 400 : 500
    return NextResponse.json({ error: message }, { status })
  }
}
