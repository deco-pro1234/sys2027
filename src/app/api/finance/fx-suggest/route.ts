import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { normalizeCurrencyCode } from '@/lib/currency'
import { formatFxSuggestNote, suggestFxRate } from '@/lib/fx-suggest'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function bad(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status })
}

/**
 * Live mid-market FX for form defaults: 1 `from` = rate `to`.
 * Auth required; no capability gate beyond login (personal + finance share it).
 */
export async function GET(request: Request) {
  try {
    const session = await getSession().catch(() => null)
    if (!session) return bad('未登入', 401)

    const { searchParams } = new URL(request.url)
    const from = normalizeCurrencyCode(searchParams.get('from'))
    const to = normalizeCurrencyCode(searchParams.get('to') || 'HKD')

    const suggested = await suggestFxRate(from, to)
    if (!suggested) {
      return bad('暫時無法取得參考匯率', 503)
    }

    return NextResponse.json({
      ok: true,
      rate: suggested.rate,
      asOf: suggested.asOf,
      source: suggested.source,
      from: suggested.from,
      to: suggested.to,
      note: formatFxSuggestNote(suggested),
    })
  } catch (err) {
    return bad(err instanceof Error ? err.message : '匯率查詢失敗', 500)
  }
}
