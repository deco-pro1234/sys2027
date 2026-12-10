import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { can, canCreateLedger } from '@/lib/roles'
import { isModuleActive, requireModule, ModuleDisabledError } from '@/lib/modules'
import { parseCompanyFinancePeriod } from '@/lib/company-finance-report'
import { assertEntityAccess } from '@/lib/entities'
import {
  buildAuditPackPayload,
  buildAuditPackZip,
  type AuditPackScope,
} from '@/lib/finance-audit-pack'
import { attachmentContentDisposition } from '@/lib/content-disposition'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

function parseScope(raw: string | null): AuditPackScope | null {
  const s = String(raw || '').trim()
  if (s === 'company' || s === 'entity' || s === 'project' || s === 'my') return s
  return null
}

/**
 * GET /api/finance/audit-export?scope=company|entity|project|my&mode=&year=&month=&from=&to=&entityId=&projectId=
 * Returns application/zip audit pack for the selected period／scope.
 */
export async function GET(request: Request) {
  const session = await getSession().catch(() => null)
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const url = new URL(request.url)
  const scope = parseScope(url.searchParams.get('scope'))
  if (!scope) {
    return NextResponse.json({ error: 'invalid_scope' }, { status: 400 })
  }

  try {
    if (scope === 'company' || scope === 'project') {
      if (!can(session, 'viewFinance')) {
        return NextResponse.json({ error: 'forbidden' }, { status: 403 })
      }
      await requireModule('finance')
    } else if (scope === 'entity') {
      if (!can(session, 'viewEntities')) {
        return NextResponse.json({ error: 'forbidden' }, { status: 403 })
      }
      if (!(await isModuleActive('entities'))) {
        return NextResponse.json({ error: 'entities_module_disabled' }, { status: 403 })
      }
      await requireModule('finance')
    } else if (scope === 'my') {
      if (!canCreateLedger(session)) {
        return NextResponse.json({ error: 'forbidden' }, { status: 403 })
      }
      await requireModule('finance')
    }

    const period = parseCompanyFinancePeriod({
      mode: url.searchParams.get('mode') || undefined,
      year: url.searchParams.get('year') || undefined,
      month: url.searchParams.get('month') || undefined,
      from: url.searchParams.get('from') || undefined,
      to: url.searchParams.get('to') || undefined,
    })

    const entityId = url.searchParams.get('entityId') || undefined
    const projectId = url.searchParams.get('projectId') || undefined

    if (scope === 'entity') {
      if (!entityId) return NextResponse.json({ error: 'missing_entityId' }, { status: 400 })
      await assertEntityAccess(session, entityId, 'VIEW')
    }
    if (scope === 'project' && !projectId) {
      return NextResponse.json({ error: 'missing_projectId' }, { status: 400 })
    }

    const payload = await buildAuditPackPayload({
      scope,
      period,
      entityId,
      projectId,
      userId: session.userId,
    })
    const zip = await buildAuditPackZip(payload)

    return new NextResponse(new Uint8Array(zip), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': attachmentContentDisposition(payload.zipFileName),
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    if (err instanceof ModuleDisabledError) {
      return NextResponse.json({ error: err.message }, { status: 403 })
    }
    const message = err instanceof Error ? err.message : 'export_failed'
    const status = /權限不足/.test(message)
      ? 403
      : /請填寫|請選擇|有效|不可早於|缺少|不存在/.test(message)
        ? 400
        : 500
    return NextResponse.json({ error: message }, { status })
  }
}
