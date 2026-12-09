import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import {
  diagnosePlatformAdminAccess,
  ensurePlatformAdminFromEnv,
  tryBootstrapPlatformAdmin,
} from '@/lib/modules/guard'

export const dynamic = 'force-dynamic'

/**
 * Logged-in ADMIN diagnostic for Super Admin bootstrap.
 * Open while logged in: /api/super/status
 */
export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) {
    return NextResponse.json({ ok: false, error: 'not_logged_in' }, { status: 401 })
  }
  if (session.role !== 'ADMIN' && !session.isPlatformAdmin) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 })
  }

  await ensurePlatformAdminFromEnv()
  if (!session.isPlatformAdmin) {
    await tryBootstrapPlatformAdmin(session)
  }

  const again = await getSession().catch(() => null)
  const diag = await diagnosePlatformAdminAccess(again || session)

  return NextResponse.json({
    ok: true,
    canOpenSuper: Boolean(again?.isPlatformAdmin || diag.dbFlag),
    diagnose: diag,
    hint: !diag.columnOk
      ? '資料庫缺 isPlatformAdmin 欄（migration 未完成）。請確認 Railway 用 npm run start:prod。'
      : diag.dbFlag
        ? '已是 Super Admin，請直接開 /super。'
        : !diag.envSet
          ? '未讀到 PLATFORM_ADMIN_EMAIL。請確認加在 Web service（唔係 Postgres），並 Redeploy。'
          : !diag.envMatchesLogin
            ? `環境變數電郵（${diag.envEmail}）與登入電郵（${diag.loginEmail}）不一致。`
            : '環境變數已對上但旗標仍為 false，請 Redeploy 後再開 /super。',
  })
}
