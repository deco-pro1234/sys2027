import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { canUsePersonalWorkspace } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { roundMoney } from '@/lib/money'
import { formatHkDate } from '@/lib/working-days'
import PrintTitle from '@/components/PrintTitle'
import PersonalLedgerPrintLive from '@/components/PersonalLedgerPrintLive'

export const dynamic = 'force-dynamic'

function parseDateInput(raw: string | undefined, endOfDay: boolean) {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  const iso = endOfDay ? `${raw}T23:59:59.999+08:00` : `${raw}T00:00:00+08:00`
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

export default async function PersonalLedgerPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; type?: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login?next=/personal/ledger/print')
  if (!canUsePersonalWorkspace(session)) redirect('/')

  const sp = await searchParams
  const fromInput = sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : ''
  const toInput = sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) ? sp.to : ''
  const typeFilter = sp.type === 'INCOME' || sp.type === 'EXPENSE' ? sp.type : ''

  const fromDate = parseDateInput(fromInput || undefined, false)
  const toDate = parseDateInput(toInput || undefined, true)

  const entries = await prisma.personalLedgerEntry.findMany({
    where: {
      userId: session.userId,
      ...(fromDate || toDate
        ? {
            date: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
        : {}),
      ...(typeFilter ? { type: typeFilter } : {}),
    },
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    take: 1000,
  })

  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const { ledgerBaseAmount, resolveCompanyCurrencies } = await import('@/lib/currency')
  const { baseCurrency } = resolveCompanyCurrencies(company)

  let incomeTotal = 0
  let expenseTotal = 0
  for (const e of entries) {
    const base = ledgerBaseAmount(e)
    if (e.type === 'INCOME') incomeTotal += base
    else expenseTotal += base
  }

  const periodLabel =
    fromInput || toInput ? `${fromInput || '—'} ～ ${toInput || '—'}` : '全部日期'
  const typeLabel =
    typeFilter === 'INCOME' ? '收入' : typeFilter === 'EXPENSE' ? '支出' : '全部類型'

  return (
    <div className="space-y-4">
      <PrintTitle title={`私帳 · ${session.name}`} />
      <div className="no-print">
        <Link
          href="/personal?tab=ledger"
          className="inline-flex rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-800"
        >
          ← 返回私帳
        </Link>
      </div>
      <PersonalLedgerPrintLive
        data={{
          userName: session.name,
          periodLabel,
          typeLabel,
          issuedAtIso: new Date().toISOString(),
          incomeTotal: roundMoney(incomeTotal),
          expenseTotal: roundMoney(expenseTotal),
          baseCurrency,
          rows: entries.map((e) => ({
            id: e.id,
            typeLabel: e.type === 'INCOME' ? '收入' : '支出',
            dateLabel: formatHkDate(e.date),
            amount: e.amount,
            currency: e.currency || 'HKD',
            category: e.category || '',
            note: e.note || '',
          })),
        }}
      />
    </div>
  )
}
