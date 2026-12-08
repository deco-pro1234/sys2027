import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import WhatsAppOpsPanel from '@/components/WhatsAppOpsPanel'

export const dynamic = 'force-dynamic'

export default async function WhatsAppSettingsPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'manageWhatsApp')) redirect('/')

  const configured = {
    baseUrl: process.env.WA_GATEWAY_BASE_URL || 'https://wa-bot-2424242.up.railway.app',
    projectId: process.env.WA_PROJECT_ID || '（未設定）',
    hasToken: Boolean(process.env.WA_PROJECT_TOKEN),
    hasWebhookSecret: Boolean(process.env.WA_INBOUND_WEBHOOK_SECRET),
  }

  let targets: Array<{
    id: string
    kind: string
    address: string
    label: string
    enabled: boolean
    userId: string | null
  }> = []
  let dbError = ''
  try {
    targets = await prisma.whatsAppTarget.findMany({ orderBy: [{ kind: 'asc' }, { label: 'asc' }] })
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  const fromUsers = targets.filter((t) => t.kind === 'USER' && t.userId)
  const manual = targets.filter((t) => !(t.kind === 'USER' && t.userId))

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-semibold text-zinc-900">WhatsApp Gateway</h2>
        <p className="mt-1 text-sm text-zinc-500">
          用戶電話白名單請在{' '}
          <Link href="/settings/users" className="font-medium text-zinc-800 underline">
            用戶與角色
          </Link>{' '}
          維護；此頁顯示同步結果。
        </p>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 text-sm">
        <h2 className="font-semibold text-zinc-900">環境設定狀態</h2>
        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-zinc-500">WA_GATEWAY_BASE_URL</dt>
            <dd className="font-mono text-xs text-zinc-800">{configured.baseUrl}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">WA_PROJECT_ID</dt>
            <dd className="font-mono text-xs text-zinc-800">{configured.projectId}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">WA_PROJECT_TOKEN</dt>
            <dd>{configured.hasToken ? '已設定' : '未設定'}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">WA_INBOUND_WEBHOOK_SECRET</dt>
            <dd>{configured.hasWebhookSecret ? '已設定' : '未設定'}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs text-zinc-500">
          Inbound URL（部署後）：
          <code className="rounded bg-zinc-100 px-1">/api/whatsapp/inbound</code>
          。白名單用戶可用自然語言指令（聯絡人、應收查詢、催收、登記收款、項目日誌等）。寫入前會回摘要，回「確認」才執行；權限與網頁角色相同。
        </p>
        <ol className="mt-4 list-decimal space-y-1 pl-5 text-xs text-zinc-600">
          <li>Railway 填齊 <code className="rounded bg-zinc-100 px-1">WA_PROJECT_TOKEN</code>、
            <code className="rounded bg-zinc-100 px-1">WA_INBOUND_WEBHOOK_SECRET</code>、
            <code className="rounded bg-zinc-100 px-1">APP_BASE_URL</code>
          </li>
          <li>於 Gateway 註冊 inbound webhook 指向上方 URL（HMAC secret 一致）</li>
          <li>用戶頁填電話並加入白名單 → 按「同步 Routing」</li>
          <li>公司設定大眾群 JID；需要時在項目頁綁專屬群</li>
          <li>Cron：<code className="rounded bg-zinc-100 px-1">POST /api/cron/reminders</code>（Bearer CRON_SECRET）</li>
        </ol>
      </section>

      <WhatsAppOpsPanel />

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-zinc-900">來自用戶的白名單</h2>
        {dbError ? (
          <p className="mt-3 text-sm text-amber-800">資料庫尚未就緒：{dbError}</p>
        ) : fromUsers.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">
            尚無。到用戶頁填電話並勾選「加入 WhatsApp 白名單」。
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100 text-sm">
            {fromUsers.map((t) => (
              <li key={t.id} className="flex justify-between gap-3 py-2">
                <span>
                  {t.label} · <span className="font-mono text-xs">{t.address}</span>
                </span>
                <span className="text-xs text-zinc-500">{t.enabled ? 'enabled' : 'disabled'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {manual.length > 0 ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-zinc-900">其他目標（群組／手動）</h2>
          <ul className="mt-3 divide-y divide-zinc-100 text-sm">
            {manual.map((t) => (
              <li key={t.id} className="flex justify-between gap-3 py-2">
                <span>
                  {t.label} · {t.kind} · <span className="font-mono text-xs">{t.address}</span>
                </span>
                <span className="text-xs text-zinc-500">{t.enabled ? 'enabled' : 'disabled'}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
