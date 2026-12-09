import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import {
  diagnosePlatformAdminAccess,
  ensurePlatformAdminFromEnv,
  tryBootstrapPlatformAdmin,
} from '@/lib/modules/guard'
import {
  MODULE_CATALOG,
  ensureEntitlementRowsSeeded,
  listEntitlements,
  moduleLabel,
} from '@/lib/modules'
import { prisma } from '@/lib/prisma'
import { toHkDateInputValue } from '@/lib/hk-date-input'
import {
  applyEntitlementPreset,
  updateModuleEntitlement,
} from '@/app/actions/super-entitlements'
import { claimPlatformAdminAccess } from '@/app/actions/super-access'

export const dynamic = 'force-dynamic'

function statusLabel(row: {
  enabled: boolean
  startsAt: Date | null
  endsAt: Date | null
}) {
  const now = Date.now()
  if (!row.enabled) return { text: '已關閉', tone: 'red' as const }
  if (row.startsAt && row.startsAt.getTime() > now) return { text: '未生效', tone: 'amber' as const }
  if (row.endsAt && row.endsAt.getTime() <= now) return { text: '已到期', tone: 'amber' as const }
  if (row.endsAt) return { text: '開通中（有限期）', tone: 'emerald' as const }
  return { text: '開通中', tone: 'emerald' as const }
}

function reasonText(reason: string | undefined) {
  switch (reason) {
    case 'not_company_admin':
      return '此帳號不是公司 ADMIN，無法自行啟用 Super Admin。'
    case 'platform_admin_exists':
      return '已有其他 Super Admin。請在 Railway 將 PLATFORM_ADMIN_EMAIL 設成你的電郵後重試。'
    case 'db_error':
      return '資料庫尚未就緒（可能 migration 未完成）。請確認部署已跑 prisma migrate。'
    case 'env_unset':
      return '尚未設定 PLATFORM_ADMIN_EMAIL。'
    default:
      return null
  }
}

function SetupPanel({
  email,
  name,
  role,
  envEmail,
  reason,
  diagnose,
}: {
  email: string
  name: string
  role: string
  envEmail: string
  reason?: string
  diagnose: Awaited<ReturnType<typeof diagnosePlatformAdminAccess>>
}) {
  const hint = reasonText(reason)
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Super Admin
          </p>
          <h1 className="mt-1 text-xl font-semibold text-zinc-900">啟用板塊管理版面</h1>
          <p className="mt-1 text-sm text-zinc-500">
            此頁用來開／關 finance、報價項目、WhatsApp 等板塊。需先啟用 Super Admin。
          </p>
        </div>
        <Link href="/" className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-700">
          返回系統
        </Link>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          目前登入
        </div>
        <div className="mt-2 text-sm font-medium text-zinc-900">
          {name} · {email}
        </div>
        <div className="mt-1 text-xs text-zinc-500">角色：{role}</div>

        {hint ? (
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {hint}
          </p>
        ) : null}

        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-zinc-700">
          <li>
            到 Railway → <strong>Web 服務</strong>（唔係 Postgres）→ Variables，設：
            <code className="mx-1 rounded bg-zinc-100 px-1.5 py-0.5 text-xs">
              PLATFORM_ADMIN_EMAIL
            </code>
            ＝
            <code className="mx-1 break-all rounded bg-zinc-100 px-1.5 py-0.5 text-xs">
              {email}
            </code>
          </li>
          <li>儲存後按 Redeploy（改變數後一定要重新部署）。</li>
          <li>回到此頁按「啟用／重新檢查」。</li>
        </ol>

        {envEmail ? (
          <p className="mt-3 text-xs text-zinc-500">
            目前環境變數 PLATFORM_ADMIN_EMAIL＝
            <code className="rounded bg-zinc-100 px-1">{envEmail}</code>
            {envEmail === email.toLowerCase() ? '（已與登入電郵一致）' : '（與登入電郵不一致）'}
          </p>
        ) : (
          <p className="mt-3 text-xs text-zinc-500">
            目前環境尚未偵測到 PLATFORM_ADMIN_EMAIL。若你是此實例第一位公司 ADMIN，也可直接按下方按鈕嘗試啟用。
          </p>
        )}

        <div className="mt-4 rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2 font-mono text-[11px] leading-5 text-zinc-600">
          <div>envSet: {String(diagnose.envSet)}</div>
          <div>envMatchesLogin: {String(diagnose.envMatchesLogin)}</div>
          <div>columnOk: {String(diagnose.columnOk)}</div>
          <div>dbFlag: {String(diagnose.dbFlag)}</div>
          <div>platformAdminCount: {diagnose.platformAdminCount}</div>
          {diagnose.dbError ? <div>dbError: {diagnose.dbError}</div> : null}
        </div>

        <form action={claimPlatformAdminAccess} className="mt-5">
          <button
            type="submit"
            className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white sm:w-auto"
          >
            啟用／重新檢查 Super Admin
          </button>
        </form>
      </section>
    </div>
  )
}

export default async function SuperAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ need?: string; reason?: string }>
}) {
  const params = await searchParams
  await ensurePlatformAdminFromEnv()

  const session = await getSession().catch(() => null)
  if (!session) redirect('/login?next=/super')

  if (!session.isPlatformAdmin) {
    await tryBootstrapPlatformAdmin(session)
  }

  const again = (await getSession().catch(() => null)) || session
  if (!again.isPlatformAdmin) {
    const envEmail = String(process.env.PLATFORM_ADMIN_EMAIL || '')
      .trim()
      .toLowerCase()
      .replace(/^["']|["']$/g, '')
    const diagnose = await diagnosePlatformAdminAccess(again)
    return (
      <SetupPanel
        email={session.email}
        name={session.name}
        role={session.role}
        envEmail={envEmail}
        reason={params.reason}
        diagnose={diagnose}
      />
    )
  }

  await ensureEntitlementRowsSeeded(again.userId)

  const [rows, audits, company] = await Promise.all([
    listEntitlements(),
    prisma.moduleEntitlementAudit.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { actor: { select: { name: true, email: true } } },
    }),
    prisma.companyProfile.findUnique({ where: { id: 'default' } }),
  ])

  async function saveAction(formData: FormData) {
    'use server'
    await updateModuleEntitlement(formData)
  }

  async function presetFinanceOnly() {
    'use server'
    await applyEntitlementPreset('finance-only')
  }
  async function presetFinanceOps() {
    'use server'
    await applyEntitlementPreset('finance-ops')
  }
  async function presetAll() {
    'use server'
    await applyEntitlementPreset('all')
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Super Admin
          </p>
          <h1 className="mt-1 text-xl font-semibold text-zinc-900">板塊開通控制</h1>
          <p className="mt-1 text-sm text-zinc-500">
            離線付費後於此開／關功能與使用限期。關閉不會刪除既有業務資料。
          </p>
        </div>
        <Link href="/" className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-700">
          返回系統
        </Link>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
        <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">實例</div>
        <div className="mt-2 font-medium text-zinc-900">
          {company?.companyName || '（未設定公司名稱）'}
        </div>
        <div className="mt-1 text-zinc-500">
          登入：{again.name} · {again.email}
        </div>
      </section>

      <section className="space-y-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">快速組合</div>
        <div className="flex flex-wrap gap-2">
          <form action={presetFinanceOnly}>
            <button
              type="submit"
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800"
            >
              僅基礎收支
            </button>
          </form>
          <form action={presetFinanceOps}>
            <button
              type="submit"
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800"
            >
              基礎＋報價／項目
            </button>
          </form>
          <form action={presetAll}>
            <button
              type="submit"
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800"
            >
              全開
            </button>
          </form>
        </div>
      </section>

      <section className="space-y-4">
        {MODULE_CATALOG.map((def) => {
          const row = rows.find((r) => r.moduleId === def.id)!
          const status = statusLabel(row)
          return (
            <form
              key={def.id}
              action={saveAction}
              className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
            >
              <input type="hidden" name="moduleId" value={def.id} />
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-zinc-900">{def.label}</div>
                  <div className="mt-0.5 text-xs text-zinc-500">
                    {def.id} · {def.description}
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    status.tone === 'emerald'
                      ? 'bg-emerald-50 text-emerald-800'
                      : status.tone === 'amber'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-red-50 text-red-700'
                  }`}
                >
                  {status.text}
                </span>
              </div>
              <label className="flex items-center gap-2 text-sm text-zinc-800">
                <input
                  type="checkbox"
                  name="enabled"
                  value="true"
                  defaultChecked={row.enabled}
                  className="h-4 w-4 rounded border-zinc-300"
                />
                啟用此板塊
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-500">開始日</label>
                  <input
                    type="date"
                    name="startsAt"
                    defaultValue={toHkDateInputValue(row.startsAt)}
                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-500">到期日</label>
                  <input
                    type="date"
                    name="endsAt"
                    defaultValue={toHkDateInputValue(row.endsAt)}
                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-500">
                  備註（合約／收據）
                </label>
                <input
                  name="note"
                  defaultValue={row.note || ''}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                  placeholder="例如 合約 #2026-031"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white"
              >
                儲存 {def.label}
              </button>
            </form>
          )
        })}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-zinc-900">變更紀錄</h2>
        <ul className="mt-3 divide-y divide-zinc-100 text-sm">
          {audits.length === 0 ? (
            <li className="py-2 text-zinc-500">尚無紀錄</li>
          ) : (
            audits.map((a) => (
              <li key={a.id} className="space-y-0.5 py-2">
                <div className="font-medium text-zinc-900">
                  {moduleLabel(a.moduleId)} · {a.action}
                </div>
                <div className="text-xs text-zinc-500">
                  {a.createdAt.toLocaleString('zh-HK', { timeZone: 'Asia/Hong_Kong' })}
                  {a.actor ? ` · ${a.actor.name}` : ''}
                  {a.note ? ` · ${a.note}` : ''}
                </div>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  )
}
