import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'
import { formatHkDate, formatHkDateTime } from '@/lib/working-days'
import { toHkDateInputValue } from '@/lib/hk-date-input'
import { REMIND_BEFORE_PRESETS } from '@/lib/whatsapp/personal-fields'
import {
  PERSONAL_TABS,
  parsePersonalTab,
  type PersonalTab,
} from '@/lib/personal-tabs'
import PersonalTabNav from '@/components/PersonalTabNav'
import {
  completePersonalNote,
  createPersonalLedgerEntry,
  createPersonalNote,
  deletePersonalLedgerEntry,
  deletePersonalNote,
  updatePersonalDigestDays,
} from '@/app/actions/personal'

export const dynamic = 'force-dynamic'

function remindLabel(minutes: number | null | undefined) {
  if (minutes == null) return null
  const hit = REMIND_BEFORE_PRESETS.find((p) => p.minutes === minutes)
  if (hit) return hit.label
  if (minutes >= 1440) return `提前 ${Math.round(minutes / 1440)} 日`
  if (minutes >= 60) return `提前 ${Math.round(minutes / 60)} 小時`
  return `提前 ${minutes} 分鐘`
}

export default async function PersonalPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login?next=/personal')

  const sp = await searchParams
  const tabs: PersonalTab[] = [...PERSONAL_TABS]
  const activeTab = parsePersonalTab(sp.tab, tabs)

  const needsNotes = activeTab === 'notes'
  const needsLedger = activeTab === 'ledger'

  const [notes, entries, userRow, noteCount, ledgerCount] = await Promise.all([
    needsNotes
      ? prisma.personalNote.findMany({
          where: { userId: session.userId },
          orderBy: [{ completedAt: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
          take: 50,
        })
      : Promise.resolve([] as Awaited<ReturnType<typeof prisma.personalNote.findMany>>),
    needsLedger
      ? prisma.personalLedgerEntry.findMany({
          where: { userId: session.userId },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          take: 50,
        })
      : Promise.resolve(
          [] as Awaited<ReturnType<typeof prisma.personalLedgerEntry.findMany>>
        ),
    needsNotes
      ? prisma.user.findUnique({
          where: { id: session.userId },
          select: { personalDigestDays: true },
        })
      : Promise.resolve(null),
    prisma.personalNote.count({
      where: { userId: session.userId, completedAt: null },
    }),
    prisma.personalLedgerEntry.count({ where: { userId: session.userId } }),
  ])

  const income = entries.filter((e) => e.type === 'INCOME').reduce((s, e) => s + e.amount, 0)
  const expense = entries.filter((e) => e.type === 'EXPENSE').reduce((s, e) => s + e.amount, 0)
  const digestDays = userRow?.personalDigestDays ?? 7

  async function addNote(formData: FormData) {
    'use server'
    await createPersonalNote(formData)
  }
  async function addLedger(formData: FormData) {
    'use server'
    await createPersonalLedgerEntry(formData)
  }
  async function saveDigest(formData: FormData) {
    'use server'
    await updatePersonalDigestDays(formData)
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">個人</h1>
        <p className="mt-1 text-sm text-zinc-500">
          僅你可見，不進入公司財務、項目或實體報表。
        </p>
      </div>

      <PersonalTabNav
        active={activeTab}
        tabs={tabs}
        counts={{ notes: noteCount, ledger: ledgerCount }}
      />

      {activeTab === 'notes' ? (
        <div className="space-y-4">
          <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-zinc-900">WhatsApp 每日匯報</h2>
            <p className="text-xs text-zinc-500">
              每天彙整「未來 N 天」未完成記事私訊給你。0＝關閉。提前提醒另按每則記事設定。
            </p>
            <form action={saveDigest} className="flex flex-wrap items-end gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500">未來天數 N</label>
                <input
                  type="number"
                  name="personalDigestDays"
                  min={0}
                  max={90}
                  defaultValue={digestDays}
                  className="w-28 rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
              >
                儲存
              </button>
            </form>
          </section>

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
                <div className="min-w-[12rem] flex-1">
                  <label className="mb-1 block text-[11px] text-zinc-500">到期日期時間</label>
                  <input
                    type="datetime-local"
                    name="dueAt"
                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="min-w-[10rem] flex-1">
                  <label className="mb-1 block text-[11px] text-zinc-500">提前提醒</label>
                  <select
                    name="remindBeforeMinutes"
                    defaultValue=""
                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                  >
                    {REMIND_BEFORE_PRESETS.map((p) => (
                      <option key={p.label} value={p.minutes == null ? '' : p.minutes}>
                        {p.label}
                      </option>
                    ))}
                  </select>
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
                  <li
                    key={n.id}
                    className="flex flex-wrap items-start justify-between gap-2 py-3"
                  >
                    <div className={n.completedAt ? 'opacity-50 line-through' : ''}>
                      <div className="font-medium text-zinc-900">{n.title}</div>
                      {n.body ? (
                        <p className="mt-0.5 text-sm text-zinc-600">{n.body}</p>
                      ) : null}
                      <p className="mt-1 text-xs text-zinc-500">
                        {n.dueAt ? `到期 ${formatHkDateTime(n.dueAt)}` : '無到期'}
                        {remindLabel(n.remindBeforeMinutes)
                          ? ` · ${remindLabel(n.remindBeforeMinutes)}`
                          : ''}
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
        </div>
      ) : null}

      {activeTab === 'ledger' ? (
        <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">私帳</h2>
              <p className="mt-0.5 text-xs text-zinc-500">不入公司財務報表</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs text-zinc-500">
                收入 {formatHkd(income)} · 支出 {formatHkd(expense)} · 淨額{' '}
                {formatHkd(income - expense)}
              </p>
              <Link
                href="/personal/ledger/print"
                className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-semibold text-zinc-800"
              >
                產生報表
              </Link>
            </div>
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
                <li
                  key={e.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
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
      ) : null}
    </div>
  )
}
