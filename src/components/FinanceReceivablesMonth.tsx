'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { formatHkd } from '@/lib/money'

export type FinanceReceivableView = {
  id: string
  label: string
  status: string
  amount: number
  paidAmount: number
  remaining: number
  dueDateLabel: string
  project: { id: string; code: string; title: string }
}

export default function FinanceReceivablesMonth({
  monthValue,
  monthLabel,
  dueInMonth,
  dueInMonthTotal,
  overdueBefore,
  overdueTotal,
  prevMonth,
  nextMonth,
}: {
  monthValue: string
  monthLabel: string
  dueInMonth: FinanceReceivableView[]
  dueInMonthTotal: number
  overdueBefore: FinanceReceivableView[]
  overdueTotal: number
  prevMonth: string
  nextMonth: string
}) {
  const router = useRouter()

  return (
    <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">應收款預算（按應付月份）</h2>
          <p className="mt-1 text-xs text-zinc-500">
            與各項目付款期數／應收帳同一套資料。可查本月、下月或指定月份預計入帳。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/finance?month=${prevMonth}`}
            className="rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs font-semibold text-zinc-800"
          >
            ← 上月
          </Link>
          <input
            type="month"
            value={monthValue}
            onChange={(e) => {
              const v = e.target.value
              if (v) router.push(`/finance?month=${v}`)
            }}
            className="rounded-xl border border-zinc-200 px-3 py-1.5 text-sm"
          />
          <Link
            href={`/finance?month=${nextMonth}`}
            className="rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs font-semibold text-zinc-800"
          >
            下月 →
          </Link>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-zinc-100 bg-zinc-50 p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            {monthLabel} 到期尚欠
          </div>
          <div className="mt-1 text-lg font-semibold text-zinc-900">{formatHkd(dueInMonthTotal)}</div>
          <div className="text-xs text-zinc-500">{dueInMonth.length} 筆</div>
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50/80 p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-800/80">
            截至月初已逾期尚欠
          </div>
          <div className="mt-1 text-lg font-semibold text-amber-950">{formatHkd(overdueTotal)}</div>
          <div className="text-xs text-amber-800/80">{overdueBefore.length} 筆（跨月累積）</div>
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          {monthLabel} 到期明細
        </h3>
        {dueInMonth.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">此月沒有未收之應付期數。</p>
        ) : (
          <ul className="mt-2 divide-y divide-zinc-100 text-sm">
            {dueInMonth.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                <div>
                  <Link
                    href={`/projects/${r.project.id}?tab=receivables`}
                    className="font-medium text-zinc-900 underline"
                  >
                    {r.project.code} · {r.project.title}
                  </Link>
                  <div className="mt-0.5 text-xs text-zinc-500">
                    <Link
                      href={`/projects/${r.project.id}?tab=receivables`}
                      className="text-zinc-600 underline"
                    >
                      {r.label}
                    </Link>
                    {' · '}應付 {r.dueDateLabel} · {r.status}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-semibold">
                    <Link
                      href={`/projects/${r.project.id}?tab=receivables`}
                      className="text-zinc-900"
                    >
                      {formatHkd(r.remaining)}
                    </Link>
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    已付 {formatHkd(r.paidAmount)}／{formatHkd(r.amount)}
                  </div>
                  <div className="mt-0.5 flex flex-col items-end gap-0.5">
                    <Link
                      href={`/projects/${r.project.id}?tab=receivables`}
                      className="text-[10px] font-semibold text-zinc-800 underline"
                    >
                      應收帳／入帳
                    </Link>
                    <Link
                      href={`/projects/${r.project.id}/payment-notice/print`}
                      className="text-[10px] font-semibold text-zinc-700 underline"
                    >
                      付款通知
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {overdueBefore.length > 0 ? (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-800">
            月初前已逾期（仍未收）
          </h3>
          <ul className="mt-2 divide-y divide-amber-50 text-sm">
            {overdueBefore.slice(0, 30).map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                <div>
                  <Link
                    href={`/projects/${r.project.id}?tab=receivables`}
                    className="font-medium text-zinc-900 underline"
                  >
                    {r.project.code}
                  </Link>
                  <span className="text-zinc-600">
                    {' · '}
                    <Link
                      href={`/projects/${r.project.id}?tab=receivables`}
                      className="underline"
                    >
                      {r.label}
                    </Link>
                  </span>
                  <div className="text-xs text-zinc-500">應付 {r.dueDateLabel}</div>
                </div>
                <div className="text-right">
                  <Link
                    href={`/projects/${r.project.id}?tab=receivables`}
                    className="font-semibold text-amber-950"
                  >
                    {formatHkd(r.remaining)}
                  </Link>
                  <div>
                    <Link
                      href={`/projects/${r.project.id}?tab=receivables`}
                      className="text-[10px] font-semibold text-zinc-700 underline"
                    >
                      應收帳／入帳
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {overdueBefore.length > 30 ? (
            <p className="mt-1 text-xs text-zinc-400">只顯示前 30 筆逾期…</p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
