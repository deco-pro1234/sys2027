import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'
import { formatHkDate, formatHkDateTime } from '@/lib/working-days'
import { toHkDateInputValue } from '@/lib/hk-date-input'
import { toHkDatetimeLocal } from '@/lib/schedule'
import { REMIND_BEFORE_PRESETS } from '@/lib/whatsapp/personal-fields'
import { isModuleActive } from '@/lib/modules'
import { resolveLedgerFundPools } from '@/lib/ledger-fund-pools'
import { resolveCompanyCurrencies } from '@/lib/currency'
import {
  PERSONAL_TABS,
  parsePersonalTab,
  type PersonalTab,
} from '@/lib/personal-tabs'
import PersonalTabNav from '@/components/PersonalTabNav'
import PersonalNoteList from '@/components/PersonalNoteList'
import PersonalLedgerList from '@/components/PersonalLedgerList'
import PersonalLedgerExportButtons from '@/components/PersonalLedgerExportButtons'
import LedgerCsvImportForm from '@/components/LedgerCsvImportForm'
import {
  createPersonalLedgerEntry,
  createPersonalNote,
  importPersonalLedgerCsv,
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

  const multiCurrencyOn = await isModuleActive('multi-currency')

  const [notes, entries, userRow, noteCount, ledgerCount, company] = await Promise.all([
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
    prisma.companyProfile.findUnique({ where: { id: 'default' } }),
  ])

  const fundPoolOptions = resolveLedgerFundPools(company)
  const { baseCurrency, allowed: currencyOptions } = resolveCompanyCurrencies(company)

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
  async function importLedger(formData: FormData) {
    'use server'
    return importPersonalLedgerCsv(formData)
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
            <p className="text-xs text-zinc-500">列表預設只顯示「編輯」；進入編輯後才可刪除。</p>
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
            <PersonalNoteList
              notes={notes.map((n) => ({
                id: n.id,
                title: n.title,
                body: n.body,
                dueAtLocal: n.dueAt ? toHkDatetimeLocal(n.dueAt) : '',
                dueAtLabel: n.dueAt ? formatHkDateTime(n.dueAt) : null,
                remindBeforeMinutes: n.remindBeforeMinutes,
                remindLabel: remindLabel(n.remindBeforeMinutes),
                completedAtLabel: n.completedAt ? formatHkDate(n.completedAt) : null,
                completed: Boolean(n.completedAt),
              }))}
            />
          </section>
        </div>
      ) : null}

      {activeTab === 'ledger' ? (
        <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">私帳</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                不入公司財務報表。列表先按「編輯」才可刪除。
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-start">
              <p className="text-xs text-zinc-500">
                收入 {formatHkd(income)} · 支出 {formatHkd(expense)} · 淨額{' '}
                {formatHkd(income - expense)}
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Link
                  href="/personal/ledger/print"
                  className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-semibold text-zinc-800"
                >
                  產生報表
                </Link>
                <PersonalLedgerExportButtons />
              </div>
            </div>
          </div>
          <LedgerCsvImportForm kind="personal" action={importLedger} />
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
            {multiCurrencyOn ? (
              <select
                name="currency"
                defaultValue={baseCurrency}
                className="rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
              >
                {currencyOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            ) : (
              <input type="hidden" name="currency" value="HKD" />
            )}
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
            <select
              name="fundPool"
              className="rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
              defaultValue=""
            >
              <option value="">資金池（可選）</option>
              {fundPoolOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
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
          <PersonalLedgerList
            fundPoolOptions={fundPoolOptions}
            multiCurrencyOn={multiCurrencyOn}
            currencyOptions={currencyOptions}
            baseCurrency={baseCurrency}
            entries={entries.map((e) => ({
              id: e.id,
              type: e.type,
              amount: e.amount,
              currency: e.currency || 'HKD',
              category: e.category,
              note: e.note,
              fundPool: e.fundPool,
              dateInput: toHkDateInputValue(e.date),
              dateLabel: formatHkDate(e.date),
            }))}
          />
        </section>
      ) : null}
    </div>
  )
}
