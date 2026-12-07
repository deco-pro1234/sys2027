import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'

export const dynamic = 'force-dynamic'

export default async function QuotesPage() {
  let quotes: Array<{
    id: string
    number: string
    title: string
    status: string
    createdAt: Date
    lines: Array<{ amount: number }>
  }> = []
  let dbError = ''

  try {
    quotes = await prisma.quote.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { lines: { select: { amount: true } } },
    })
  } catch (error) {
    dbError = error instanceof Error ? error.message : 'database_unavailable'
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900">報價</h1>
          <p className="mt-1 text-sm text-zinc-500">獨立板塊；確認後可轉正式訂單並開立項目。</p>
        </div>
        <span className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-600">
          CRUD UI 下一迭代
        </span>
      </div>

      {dbError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          資料庫尚未就緒：{dbError}
          <div className="mt-1 text-xs">請設定 DATABASE_URL 後執行 npm run db:migrate</div>
        </div>
      ) : quotes.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          暫無報價。可用 seed 或之後的建立表單新增。
          <div className="mt-3">
            <Link href="/" className="text-zinc-900 underline">
              返回總覽
            </Link>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-3">編號</th>
                <th className="px-4 py-3">標題</th>
                <th className="px-4 py-3">狀態</th>
                <th className="px-4 py-3 text-right">合計</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {quotes.map((q) => {
                const total = q.lines.reduce((s, l) => s + l.amount, 0)
                return (
                  <tr key={q.id}>
                    <td className="px-4 py-3 font-medium">{q.number}</td>
                    <td className="px-4 py-3">{q.title}</td>
                    <td className="px-4 py-3">{q.status}</td>
                    <td className="px-4 py-3 text-right">{formatHkd(total)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
