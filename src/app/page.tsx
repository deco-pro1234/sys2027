import Link from 'next/link'
import { getSession } from '@/lib/auth'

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
          報價確認後轉正式訂單並開立項目；項目內保留動態與審計日誌；財務彙總應收／已收／支出；到期提醒經
          WhatsApp Cloud Gateway 出站。
        </p>
        {!session && (
          <Link
            href="/login"
            className="mt-5 inline-flex rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
          >
            登入開始
          </Link>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { href: '/quotes', title: '報價', desc: '獨立報價 → 確認轉訂單' },
          { href: '/projects', title: '項目', desc: '動態、後加單、收款、日誌' },
          { href: '/finance', title: '財務', desc: '收支與項目財務總結' },
          { href: '/settings/whatsapp', title: 'WhatsApp', desc: '白名單與 Gateway 對接' },
        ].map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:border-zinc-400"
          >
            <div className="text-base font-semibold text-zinc-900">{card.title}</div>
            <p className="mt-2 text-sm text-zinc-500">{card.desc}</p>
          </Link>
        ))}
      </section>

      <section className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 p-5 text-sm text-zinc-600">
        <p className="font-medium text-zinc-800">v1 骨架已就緒</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Prisma 領域模型（報價／訂單／項目／後加單／收款／收支／提醒）</li>
          <li>登入 session（jose）</li>
          <li>WhatsApp Gateway client + HMAC inbound + 催收 cron stub</li>
          <li>產品開發報告：docs/ops-system-greenfield-dev-report.md</li>
        </ul>
      </section>
    </div>
  )
}
