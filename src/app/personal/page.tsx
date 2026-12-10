import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'
import { formatHkDate } from '@/lib/working-days'
import { toHkDateInputValue } from '@/lib/hk-date-input'
import {
  completePersonalNote,
  createPersonalLedgerEntry,
  createPersonalNote,
  deletePersonalLedgerEntry,
  deletePersonalNote,
} from '@/app/actions/personal'

export const dynamic = 'force-dynamic'

export default async function PersonalPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login?next=/personal')

  const [notes, entries] = await Promise.all([
    prisma.personalNote.findMany({
      where: { userId: session.userId },
      orderBy: [{ completedAt: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
      take: 50,
    }),
    prisma.personalLedgerEntry.findMany({
      where: { userId: session.userId },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 50,
    }),
  ])

  const income = entries.filter((e) => e.type === 'INCOME').reduce((s, e) => s + e.amount, 0)
  const expense = entries.filter((e) => e.type === 'EXPENSE').reduce((s, e) => s + e.amount, 0)

  async function addNote(formData: FormData) {
    'use server'
    await createPersonalNote(formData)
  }
  async function addLedger(formData: FormData) {
    'use server'
    await createPersonalLedgerEntry(formData)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">個人記事／私帳</h1>
        <p className="mt-1 text-sm text-zinc-500">
          僅你可見，不進入公司財務、項目或實體報表。
        </p>
      </div>

      <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-zinc-900">記事</h2>
        <form action={addNote} className="space-y-2">
          <input
            name="title"
            required
            placeholder="標題"
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
          />
          <textarea
            name="body"
            rows={2}
            placeholder="內容（可選）"
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
          />
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[10rem] flex-1">
              <label className="mb-1 block text-[11px] text-zinc-500">到期日</label>
              <input
                type="date"
                name="dueAt"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              新增記事
            </button>
          </div>
        </form>
        {notes.length === 0 ? (
          <p className="text-sm text-zinc-500">尚無記事</p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {notes.map((n) => (
              <li key={n.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                <div className={n.completedAt ? 'opacity-50 line-through' : ''}>
                  <div className="font-medium text-zinc-900">{n.title}</div>
                  {n.body ? <p className="mt-0.5 text-sm text-zinc-600">{n.body}</p> : null}
                  <p className="mt-1 text-xs text-zinc-500">
                    {n.dueAt ? `到期 ${formatHkDate(n.dueAt)}` : '無到期'}
                    {n.completedAt ? ` · 完成於 ${formatHkDate(n.completedAt)}` : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <form action={completePersonalNote.bind(null, n.id)}>
                    <button
                      type="submit"
                      className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-semibold"
                    >
                      {n.completedAt ? '取消完成' : '完成'}
                    </button>
                  </form>
                  <form action={deletePersonalNote.bind(null, n.id)}>
                    <button
                      type="submit"
                      className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700"
                    >
                      刪除
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-900">私帳</h2>
          <p className="text-xs text-zinc-500">
            收入 {formatHkd(income)} · 支出 {formatHkd(expense)} · 淨額{' '}
            {formatHkd(income - expense)}
          </p>
        </div>
        <form action={addLedger} className="grid gap-2 sm:grid-cols-2">
          <select
            name="type"
            className="rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
            defaultValue="EXPENSE"
          >
            <option value="EXPENSE">支出</option>
            <option value="INCOME">收入</option>
          </select>
          <input
            name="amount"
            required
            inputMode="decimal"
            placeholder="金額"
            className="rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
          />
          <input
            name="category"
            placeholder="分類（可選）"
            className="rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
          />
          <input
            type="date"
            name="date"
            defaultValue={toHkDateInputValue(new Date())}
            className="rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
          />
          <input
            name="note"
            placeholder="備註（可選）"
            className="sm:col-span-2 rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
          />
          <button
            type="submit"
            className="sm:col-span-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
          >
            新增私帳
          </button>
        </form>
        {entries.length === 0 ? (
          <p className="text-sm text-zinc-500">尚無私帳</p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <div className="font-medium text-zinc-900">
                    {e.type === 'INCOME' ? '收入' : '支出'} {formatHkd(e.amount)}
                  </div>
                  <div className="text-xs text-zinc-500">
                    {formatHkDate(e.date)}
                    {e.category ? ` · ${e.category}` : ''}
                    {e.note ? ` · ${e.note}` : ''}
                  </div>
                </div>
                <form action={deletePersonalLedgerEntry.bind(null, e.id)}>
                  <button
                    type="submit"
                    className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700"
                  >
                    刪除
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
