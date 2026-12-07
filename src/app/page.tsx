import Link from 'next/link'
import { getSession } from '@/lib/auth'

const phases = [
  { id: '1', title: '報價閉環', status: '本迭代', href: '/quotes', desc: '報價 CRUD → 確認 → 訂單＋項目' },
  { id: '2', title: '項目日誌＋後加單', status: '下一期', href: '/projects', desc: '動態牆、審計、後加／減單' },
  { id: '3', title: '收款＋收支', status: '其後', href: '/finance', desc: '應收已收、雙入口入帳、財務總結' },
  { id: '4', title: 'WhatsApp 催收', status: '其後', href: '/settings/whatsapp', desc: '白名單、規則、出站提醒' },
]

export default async function HomePage() {
  let session = null
  try {
    session = await getSession()
  } catch {
    session = null
  }

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">sys2027</p>
        <h1 className="mt-2 text-2xl font-semibold text-zinc-900">工程作業系統</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
          分期上線：每一期都帶 UI，可部署驗收。完整路線見 docs/SHIPPING_ROADMAP.md。
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {!session ? (
            <Link
              href="/login"
              className="inline-flex rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              登入開始
            </Link>
          ) : (
            <Link
              href="/quotes/new"
              className="inline-flex rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              新增報價（Phase 1）
            </Link>
          )}
          <Link
            href="/quotes"
            className="inline-flex rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-800"
          >
            報價列表
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        {phases.map((phase) => (
          <Link
            key={phase.id}
            href={phase.href}
            className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:border-zinc-400"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-base font-semibold text-zinc-900">
                Phase {phase.id} · {phase.title}
              </div>
              <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-600">
                {phase.status}
              </span>
            </div>
            <p className="mt-2 text-sm text-zinc-500">{phase.desc}</p>
          </Link>
        ))}
      </section>
    </div>
  )
}
