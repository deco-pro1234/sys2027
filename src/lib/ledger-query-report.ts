import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { ledgerBaseAmount, resolveCompanyCurrencies } from '@/lib/currency'
import { CATEGORY_PATH_SEP, resolveLedgerCategories } from '@/lib/ledger-categories'
import { LEDGER_NOT_VOIDED } from '@/lib/ledger-void'
import { formatHkDate } from '@/lib/working-days'
import { roundMoney } from '@/lib/money'

export type LedgerQueryFilters = {
  from?: string
  to?: string
  type?: 'INCOME' | 'EXPENSE' | ''
  paymentMethod?: string
  fundPool?: string
  category?: string
  q?: string
  /** Limit rows returned (default 1500). */
  take?: number
}

export type LedgerQueryRow = {
  id: string
  type: 'INCOME' | 'EXPENSE'
  typeLabel: string
  date: Date
  dateLabel: string
  amount: number
  amountBase: number
  currency: string
  fxRate: number | null
  category: string
  content: string
  note: string
  paymentMethod: string
  fundPool: string
  projectId: string | null
  projectLabel: string
}

export type LedgerQueryBucket = { key: string; amountBase: number; count: number }

export type LedgerQueryReport = {
  filters: Required<
    Pick<LedgerQueryFilters, 'from' | 'to' | 'type' | 'paymentMethod' | 'fundPool' | 'category' | 'q'>
  >
  periodLabel: string
  filterLabel: string
  baseCurrency: string
  /** Present when scoped to an entity subtree. */
  entity?: { id: string; name: string; code: string | null }
  incomeTotal: number
  expenseTotal: number
  balance: number
  count: number
  capped: boolean
  take: number
  byCategory: LedgerQueryBucket[]
  byPaymentMethod: LedgerQueryBucket[]
  byFundPool: LedgerQueryBucket[]
  rows: LedgerQueryRow[]
}

function parseDateInput(raw: string | undefined, endOfDay: boolean) {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  const iso = endOfDay ? `${raw}T23:59:59.999+08:00` : `${raw}T00:00:00+08:00`
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

export function normalizeLedgerQueryFilters(
  raw: Record<string, string | undefined>
): Required<
  Pick<LedgerQueryFilters, 'from' | 'to' | 'type' | 'paymentMethod' | 'fundPool' | 'category' | 'q'>
> & { take: number } {
  const from = raw.from && /^\d{4}-\d{2}-\d{2}$/.test(raw.from) ? raw.from : ''
  const to = raw.to && /^\d{4}-\d{2}-\d{2}$/.test(raw.to) ? raw.to : ''
  const type =
    raw.type === 'INCOME' || raw.type === 'EXPENSE' ? raw.type : ('' as const)
  return {
    from,
    to,
    type,
    paymentMethod: String(raw.paymentMethod || '').trim(),
    fundPool: String(raw.fundPool || '').trim(),
    category: String(raw.category || '').trim(),
    q: String(raw.q || '').trim(),
    take: Math.min(Math.max(Number(raw.take) || 1500, 1), 5000),
  }
}

export function ledgerQuerySearchParams(
  filters: ReturnType<typeof normalizeLedgerQueryFilters>
): URLSearchParams {
  const qs = new URLSearchParams()
  if (filters.from) qs.set('from', filters.from)
  if (filters.to) qs.set('to', filters.to)
  if (filters.type) qs.set('type', filters.type)
  if (filters.paymentMethod) qs.set('paymentMethod', filters.paymentMethod)
  if (filters.fundPool) qs.set('fundPool', filters.fundPool)
  if (filters.category) qs.set('category', filters.category)
  if (filters.q) qs.set('q', filters.q)
  return qs
}

export function buildLedgerQueryWhere(
  filters: ReturnType<typeof normalizeLedgerQueryFilters>,
  opts?: {
    createdById?: string | null
    /** Extra AND clauses (e.g. entity subtree scope). */
    extraAnd?: Prisma.LedgerEntryWhereInput[]
  }
): Prisma.LedgerEntryWhereInput {
  const fromDate = parseDateInput(filters.from || undefined, false)
  const toDate = parseDateInput(filters.to || undefined, true)
  const and: Prisma.LedgerEntryWhereInput[] = [{ ...LEDGER_NOT_VOIDED }]

  if (opts?.extraAnd?.length) and.push(...opts.extraAnd)

  if (opts?.createdById) {
    and.push({ createdById: opts.createdById })
  }

  if (fromDate || toDate) {
    and.push({
      date: {
        ...(fromDate ? { gte: fromDate } : {}),
        ...(toDate ? { lte: toDate } : {}),
      },
    })
  }

  if (filters.type) and.push({ type: filters.type })

  if (filters.paymentMethod === '__EMPTY__') {
    and.push({ OR: [{ paymentMethod: null }, { paymentMethod: '' }] })
  } else if (filters.paymentMethod) {
    and.push({ paymentMethod: filters.paymentMethod })
  }

  if (filters.fundPool === '__EMPTY__') {
    and.push({ OR: [{ fundPool: null }, { fundPool: '' }] })
  } else if (filters.fundPool) {
    and.push({ fundPool: filters.fundPool })
  }

  if (filters.category) {
    and.push({
      OR: [
        { category: filters.category },
        { category: { startsWith: `${filters.category}${CATEGORY_PATH_SEP}` } },
      ],
    })
  }

  if (filters.q) {
    const q = filters.q
    and.push({
      OR: [
        { content: { contains: q, mode: 'insensitive' } },
        { note: { contains: q, mode: 'insensitive' } },
        { category: { contains: q, mode: 'insensitive' } },
        { paymentMethod: { contains: q, mode: 'insensitive' } },
        { fundPool: { contains: q, mode: 'insensitive' } },
        {
          project: {
            OR: [
              { code: { contains: q, mode: 'insensitive' } },
              { title: { contains: q, mode: 'insensitive' } },
            ],
          },
        },
      ],
    })
  }

  return { AND: and }
}

function bumpBucket(map: Map<string, LedgerQueryBucket>, key: string, amountBase: number) {
  const k = key || '（未填）'
  const cur = map.get(k) || { key: k, amountBase: 0, count: 0 }
  cur.amountBase = roundMoney(cur.amountBase + amountBase)
  cur.count += 1
  map.set(k, cur)
}

function topBuckets(map: Map<string, LedgerQueryBucket>, limit = 12): LedgerQueryBucket[] {
  return [...map.values()]
    .sort((a, b) => b.amountBase - a.amountBase || b.count - a.count)
    .slice(0, limit)
}

export async function buildLedgerQueryReport(
  filtersInput: Record<string, string | undefined>,
  opts?: {
    createdById?: string | null
    scopeLabel?: string
    /** Restrict to entity subtree (+ legacy L1 unbound rows). */
    entityId?: string | null
  }
): Promise<LedgerQueryReport> {
  const filters = normalizeLedgerQueryFilters(filtersInput)
  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const { baseCurrency } = resolveCompanyCurrencies(company)

  let entityMeta: LedgerQueryReport['entity']
  const extraAnd: Prisma.LedgerEntryWhereInput[] = []
  if (opts?.entityId) {
    const { buildEntityLedgerScopeWhere } = await import('@/lib/entities')
    const scope = await buildEntityLedgerScopeWhere(opts.entityId)
    extraAnd.push(scope.where)
    entityMeta = {
      id: scope.entity.id,
      name: scope.entity.name,
      code: scope.entity.code,
    }
  }

  const where = buildLedgerQueryWhere(filters, {
    createdById: opts?.createdById,
    extraAnd,
  })
  const take = filters.take

  const entries = await prisma.ledgerEntry.findMany({
    where,
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take: take + 1,
    include: {
      project: { select: { id: true, code: true, title: true } },
    },
  })

  const capped = entries.length > take
  const sliced = capped ? entries.slice(0, take) : entries

  let incomeTotal = 0
  let expenseTotal = 0
  const byCategory = new Map<string, LedgerQueryBucket>()
  const byPaymentMethod = new Map<string, LedgerQueryBucket>()
  const byFundPool = new Map<string, LedgerQueryBucket>()

  const rows: LedgerQueryRow[] = sliced.map((e) => {
    const amountBase = ledgerBaseAmount(e)
    if (e.type === 'INCOME') incomeTotal += amountBase
    else expenseTotal += amountBase
    bumpBucket(byCategory, e.category || '', amountBase)
    bumpBucket(byPaymentMethod, e.paymentMethod || '', amountBase)
    bumpBucket(byFundPool, e.fundPool || '', amountBase)

    return {
      id: e.id,
      type: e.type,
      typeLabel: e.type === 'INCOME' ? '收入' : '支出',
      date: e.date,
      dateLabel: formatHkDate(e.date),
      amount: e.amount,
      amountBase,
      currency: e.currency || baseCurrency,
      fxRate: e.fxRate ?? null,
      category: e.category || '—',
      content: e.content || '',
      note: e.note || '',
      paymentMethod: e.paymentMethod || '',
      fundPool: e.fundPool || '',
      projectId: e.project?.id || null,
      projectLabel: e.project ? `${e.project.code} ${e.project.title}` : '公司恆常',
    }
  })

  incomeTotal = roundMoney(incomeTotal)
  expenseTotal = roundMoney(expenseTotal)

  const periodLabel =
    filters.from || filters.to
      ? `${filters.from || '—'} ～ ${filters.to || '—'}`
      : '全部日期'

  const bits: string[] = []
  if (filters.type === 'INCOME') bits.push('類型：收入')
  if (filters.type === 'EXPENSE') bits.push('類型：支出')
  if (filters.paymentMethod === '__EMPTY__') bits.push('支付方式：（空白）')
  else if (filters.paymentMethod) bits.push(`支付方式：${filters.paymentMethod}`)
  if (filters.fundPool === '__EMPTY__') bits.push('資金池：（空白）')
  else if (filters.fundPool) bits.push(`資金池：${filters.fundPool}`)
  if (filters.category) bits.push(`分類：${filters.category}`)
  if (filters.q) bits.push(`搜尋：${filters.q}`)
  if (opts?.scopeLabel) bits.unshift(opts.scopeLabel)
  else if (entityMeta) {
    bits.unshift(
      `實體：${entityMeta.name}${entityMeta.code ? `（${entityMeta.code}）` : ''}`
    )
  }

  return {
    filters: {
      from: filters.from,
      to: filters.to,
      type: filters.type,
      paymentMethod: filters.paymentMethod,
      fundPool: filters.fundPool,
      category: filters.category,
      q: filters.q,
    },
    periodLabel,
    filterLabel: bits.length ? bits.join(' · ') : '無額外篩選',
    baseCurrency,
    entity: entityMeta,
    incomeTotal,
    expenseTotal,
    balance: roundMoney(incomeTotal - expenseTotal),
    count: rows.length,
    capped,
    take,
    byCategory: topBuckets(byCategory),
    byPaymentMethod: topBuckets(byPaymentMethod),
    byFundPool: topBuckets(byFundPool),
    rows,
  }
}

/** Category path options for filter selects (income + expense). */
export function ledgerQueryCategoryOptions(company: {
  ledgerIncomeCategories?: string | null
  ledgerExpenseCategories?: string | null
} | null): string[] {
  const income = resolveLedgerCategories('INCOME', company)
  const expense = resolveLedgerCategories('EXPENSE', company)
  const seen = new Set<string>()
  const out: string[] = []
  for (const p of [...income, ...expense]) {
    if (seen.has(p)) continue
    seen.add(p)
    out.push(p)
  }
  return out
}
