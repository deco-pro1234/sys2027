import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import {
  runGlobalSearch,
  type GlobalSearchHit,
  type GlobalSearchKind,
} from '@/lib/global-search'

export const dynamic = 'force-dynamic'

const KIND_ORDER: GlobalSearchKind[] = [
  'project',
  'quote',
  'contact',
  'entity',
  'schedule',
  'change_order',
  'ledger',
]

function groupHits(hits: GlobalSearchHit[]) {
  const map = new Map<GlobalSearchKind, GlobalSearchHit[]>()
  for (const h of hits) {
    const list = map.get(h.kind) || []
    list.push(h)
    map.set(h.kind, list)
  }
  return KIND_ORDER.filter((k) => map.has(k)).map((k) => ({
    kind: k,
    label: map.get(k)![0].kindLabel,
    items: map.get(k)!,
  }))
}

export default async function GlobalSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const sp = await searchParams
  const query = String(sp.q || '').trim()

  const session = await getSession().catch(() => null)
  if (!session) {
    const next = query ? `/search?q=${encodeURIComponent(query)}` : '/search'
    redirect(`/login?next=${encodeURIComponent(next)}`)
  }

  const hits = query ? await runGlobalSearch(session, query, { take: 50, perKind: 12 }) : []
  const groups = groupHits(hits)

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">全局搜尋</h1>
        <p className="mt-1 text-sm text-zinc-500">
          搜項目、報價（含工作項目明細）、聯絡人、實體、排程、後加項明細與
          Ledger；點結果直達所在頁。
        </p>
      </div>

      <form className="flex gap-2" action="/search" method="get">
        <input
          name="q"
          defaultValue={query}
          autoFocus
          placeholder="編號、名稱、明細（如地膠）、電話、地點…"
          className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base outline-none focus:border-zinc-900 sm:text-sm"
        />
        <button
          type="submit"
          className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
        >
          搜尋
        </button>
      </form>

      {!query ? (
        <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-sm text-zinc-500">
          輸入關鍵字開始搜尋。WhatsApp 可回「P11 關鍵字」取得相同結果連結。
        </p>
      ) : hits.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-sm text-zinc-500">
          找不到「{query}」相關結果（或你無權限查看）。
        </p>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-zinc-500">
            「{query}」· 共 {hits.length} 筆（依相關度排序）
          </p>
          {groups.map((g) => (
            <section key={g.kind} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
              <h2 className="border-b border-zinc-100 bg-zinc-50 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                {g.label}
                <span className="ml-2 font-normal normal-case tracking-normal text-zinc-400">
                  {g.items.length}
                </span>
              </h2>
              <ul className="divide-y divide-zinc-100">
                {g.items.map((item) => (
                  <li key={`${item.kind}-${item.id}`}>
                    <Link
                      href={item.href}
                      className="block px-4 py-3 hover:bg-zinc-50"
                    >
                      <div className="font-medium text-zinc-900">{item.title}</div>
                      {item.subtitle ? (
                        <div className="mt-0.5 text-xs text-zinc-500">{item.subtitle}</div>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
