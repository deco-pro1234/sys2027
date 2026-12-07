import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'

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

  let targets: Array<{ id: string; kind: string; address: string; label: string; enabled: boolean }> =
    []
  let dbError = ''
  try {
    targets = await prisma.whatsAppTarget.findMany({ orderBy: { label: 'asc' } })
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">WhatsApp Gateway</h1>
        <p className="mt-1 text-sm text-zinc-500">
          只經 HTTPS 對接 Cloud Gateway；本系統不連 WhatsApp Web。詳見
          docs/ops-system-greenfield-dev-report.md §2.4。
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
          Inbound URL（部署後）：<code className="rounded bg-zinc-100 px-1">/api/whatsapp/inbound</code>
        </p>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-zinc-900">本地白名單（同步至 PUT /v1/routing）</h2>
        {dbError ? (
          <p className="mt-3 text-sm text-amber-800">資料庫尚未就緒：{dbError}</p>
        ) : targets.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">尚無目標。seed 或管理 UI（下一迭代）可新增。</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100 text-sm">
            {targets.map((t) => (
              <li key={t.id} className="flex justify-between py-2">
                <span>
                  {t.label} · {t.kind} · <span className="font-mono text-xs">{t.address}</span>
                </span>
                <span className="text-xs text-zinc-500">{t.enabled ? 'enabled' : 'disabled'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
