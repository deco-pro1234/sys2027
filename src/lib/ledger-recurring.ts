import { prisma } from '@/lib/prisma'
import { roundMoney } from '@/lib/money'
import { hkTodayYmd, parseHkDateInput, toHkDateInputValue } from '@/lib/hk-date-input'
import { formatHkDate } from '@/lib/working-days'
import type {
  LedgerRecurringRule,
  Prisma,
  RecurringIntervalUnit,
  RecurringOccurrenceStatus,
} from '@prisma/client'

export const RECURRING_HORIZON_DAYS = 60

export type RecurringIntervalUnitValue = RecurringIntervalUnit

export function intervalUnitLabel(unit: RecurringIntervalUnitValue) {
  switch (unit) {
    case 'DAY':
      return '日'
    case 'WEEK':
      return '週'
    case 'MONTH':
      return '月'
    case 'YEAR':
      return '年'
    default:
      return unit
  }
}

export function formatRecurringCadence(unit: RecurringIntervalUnitValue, count: number) {
  const n = Math.max(1, count)
  if (n === 1) return `每${intervalUnitLabel(unit)}`
  return `每 ${n} ${intervalUnitLabel(unit)}`
}

/** Add interval on HK calendar YMD, return Date at HK midnight. */
export function addRecurringInterval(
  from: Date,
  unit: RecurringIntervalUnitValue,
  count: number
): Date {
  const n = Math.max(1, Math.floor(count))
  const ymd = toHkDateInputValue(from)
  const [ys, ms, ds] = ymd.split('-').map(Number)
  let y = ys
  let m = ms
  let d = ds

  if (unit === 'DAY') {
    const base = new Date(Date.UTC(y, m - 1, d))
    base.setUTCDate(base.getUTCDate() + n)
    y = base.getUTCFullYear()
    m = base.getUTCMonth() + 1
    d = base.getUTCDate()
  } else if (unit === 'WEEK') {
    const base = new Date(Date.UTC(y, m - 1, d))
    base.setUTCDate(base.getUTCDate() + n * 7)
    y = base.getUTCFullYear()
    m = base.getUTCMonth() + 1
    d = base.getUTCDate()
  } else if (unit === 'MONTH') {
    const targetMonthIndex = m - 1 + n
    const ny = y + Math.floor(targetMonthIndex / 12)
    const nm = ((targetMonthIndex % 12) + 12) % 12
    const lastDay = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate()
    y = ny
    m = nm + 1
    d = Math.min(d, lastDay)
  } else {
    const ny = y + n
    const lastDay = new Date(Date.UTC(ny, m, 0)).getUTCDate()
    y = ny
    d = Math.min(d, lastDay)
  }

  return parseHkDateInput(
    `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  )!
}

function addCalendarDays(from: Date, days: number): Date {
  const ymd = toHkDateInputValue(from)
  const [y, m, d] = ymd.split('-').map(Number)
  const base = new Date(Date.UTC(y, m - 1, d))
  base.setUTCDate(base.getUTCDate() + days)
  return parseHkDateInput(
    `${base.getUTCFullYear()}-${String(base.getUTCMonth() + 1).padStart(2, '0')}-${String(
      base.getUTCDate()
    ).padStart(2, '0')}`
  )!
}

function ymdCompare(a: Date, b: Date) {
  return toHkDateInputValue(a).localeCompare(toHkDateInputValue(b))
}

/**
 * Materialize DUE occurrences up to today+horizon (and advance nextDueDate).
 * Safe to call on page load / digest.
 */
export async function ensureRecurringOccurrences(opts?: {
  horizonDays?: number
  ruleId?: string
}) {
  const horizonDays = opts?.horizonDays ?? RECURRING_HORIZON_DAYS
  const today = parseHkDateInput(hkTodayYmd())!
  const horizon = addCalendarDays(today, horizonDays)

  const rules = await prisma.ledgerRecurringRule.findMany({
    where: {
      active: true,
      ...(opts?.ruleId ? { id: opts.ruleId } : {}),
      nextDueDate: { lte: horizon },
    },
  })

  let created = 0
  for (const rule of rules) {
    created += await materializeRule(rule, horizon)
  }
  return { created }
}

async function materializeRule(rule: LedgerRecurringRule, horizon: Date) {
  let created = 0
  let cursor = rule.nextDueDate
  let guard = 0

  while (ymdCompare(cursor, horizon) <= 0 && guard < 400) {
    guard += 1
    if (rule.endDate && ymdCompare(cursor, rule.endDate) > 0) break

    try {
      await prisma.ledgerRecurringOccurrence.create({
        data: {
          ruleId: rule.id,
          dueDate: cursor,
          amount: rule.amount,
          status: 'DUE',
        },
      })
      created += 1
    } catch (err) {
      // unique(ruleId, dueDate) — already exists
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: string }).code || '')
          : ''
      const msg = err instanceof Error ? err.message : String(err)
      if (code !== 'P2002' && !/Unique constraint|unique/i.test(msg)) throw err
    }

    cursor = addRecurringInterval(cursor, rule.intervalUnit, rule.intervalCount)
    await prisma.ledgerRecurringRule.update({
      where: { id: rule.id },
      data: { nextDueDate: cursor },
    })
  }

  return created
}

export type DueRecurringRow = {
  id: string
  dueDateLabel: string
  amount: number
  currency: string
  fxRate: number | null
  fundPool: string | null
  status: RecurringOccurrenceStatus
  type: 'INCOME' | 'EXPENSE'
  category: string
  content: string | null
  note: string | null
  isPayable: boolean
  paymentMethod: string | null
  cadence: string
  project: { id: string; code: string; title: string } | null
  entity: { id: string; name: string; code: string | null } | null
  remindDaysBefore: number
  overdue: boolean
  dueSoon: boolean
}

/** Occurrences that should show in the inbox (due / overdue / within remind window). */
export async function listDueRecurringOccurrences(opts?: { includePostedDays?: number }) {
  await ensureRecurringOccurrences()
  const today = parseHkDateInput(hkTodayYmd())!
  const remindHorizon = addCalendarDays(today, 14)

  const rows = await prisma.ledgerRecurringOccurrence.findMany({
    where: {
      status: { in: ['DUE', 'SNOOZED'] },
      dueDate: { lte: remindHorizon },
      OR: [
        { status: 'DUE' },
        { status: 'SNOOZED', snoozedUntil: { lte: today } },
      ],
    },
    orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
    include: {
      rule: {
        include: {
          project: { select: { id: true, code: true, title: true } },
          entity: { select: { id: true, name: true, code: true } },
        },
      },
    },
    take: 200,
  })

  const out: DueRecurringRow[] = []
  for (const row of rows) {
    const remindFrom = addCalendarDays(row.dueDate, -Math.max(0, row.rule.remindDaysBefore))
    if (ymdCompare(today, remindFrom) < 0 && ymdCompare(today, row.dueDate) < 0) {
      continue
    }
    if (row.status === 'SNOOZED' && row.snoozedUntil && ymdCompare(today, row.snoozedUntil) < 0) {
      continue
    }
    out.push({
      id: row.id,
      dueDateLabel: formatHkDate(row.dueDate),
      amount: row.amount,
      currency: row.rule.currency || 'HKD',
      fxRate: row.rule.fxRate ?? null,
      fundPool: row.rule.fundPool ?? null,
      status: row.status === 'SNOOZED' ? 'DUE' : row.status,
      type: row.rule.type,
      category: row.rule.category,
      content: row.rule.content,
      note: row.rule.note,
      isPayable: row.rule.isPayable,
      paymentMethod: row.rule.paymentMethod,
      cadence: formatRecurringCadence(row.rule.intervalUnit, row.rule.intervalCount),
      project: row.rule.project,
      entity: row.rule.entity,
      remindDaysBefore: row.rule.remindDaysBefore,
      overdue: ymdCompare(row.dueDate, today) < 0,
      dueSoon: ymdCompare(row.dueDate, today) >= 0,
    })
  }
  return out
}

export async function listRecurringRules() {
  return prisma.ledgerRecurringRule.findMany({
    orderBy: [{ active: 'desc' }, { nextDueDate: 'asc' }],
    include: {
      project: { select: { id: true, code: true, title: true } },
      createdBy: { select: { name: true } },
      _count: { select: { occurrences: true } },
    },
  })
}

export type CreateRecurringRuleInput = {
  type: 'INCOME' | 'EXPENSE'
  category: string
  content?: string | null
  note?: string | null
  amount: number
  currency?: string
  fxRate?: number | null
  fundPool?: string | null
  projectId?: string | null
  entityId?: string | null
  isPayable?: boolean
  paymentMethod?: string | null
  intervalUnit: RecurringIntervalUnitValue
  intervalCount: number
  startDate: Date
  endDate?: Date | null
  remindDaysBefore?: number
  createdById?: string | null
  /** Also create the first occurrence if startDate is within horizon */
  generateNow?: boolean
}

export async function createRecurringRule(input: CreateRecurringRuleInput) {
  const amount = roundMoney(input.amount)
  if (!(amount > 0)) throw new Error('金額須大於 0')
  const intervalCount = Math.max(1, Math.floor(input.intervalCount || 1))
  if (!input.category.trim()) throw new Error('請選擇分類')
  const currency = (input.currency || 'HKD').trim().toUpperCase() || 'HKD'
  const fxRate =
    input.fxRate != null && Number.isFinite(input.fxRate) && input.fxRate > 0
      ? input.fxRate
      : 1

  const rule = await prisma.ledgerRecurringRule.create({
    data: {
      type: input.type,
      category: input.category.trim(),
      content: input.content?.trim() || null,
      note: input.note?.trim() || null,
      amount,
      currency,
      fxRate,
      fundPool: input.fundPool?.trim() || null,
      projectId: input.projectId || null,
      entityId: input.entityId || null,
      isPayable: input.type === 'EXPENSE' && Boolean(input.isPayable),
      paymentMethod: input.paymentMethod?.trim() || null,
      intervalUnit: input.intervalUnit,
      intervalCount,
      startDate: input.startDate,
      endDate: input.endDate || null,
      remindDaysBefore: Math.max(0, Math.floor(input.remindDaysBefore ?? 0)),
      active: true,
      nextDueDate: input.startDate,
      createdById: input.createdById ?? null,
    },
  })

  if (input.generateNow !== false) {
    await ensureRecurringOccurrences({ ruleId: rule.id })
  }
  return rule
}

export async function setRecurringRuleActive(ruleId: string, active: boolean) {
  return prisma.ledgerRecurringRule.update({
    where: { id: ruleId },
    data: { active },
  })
}

export async function postRecurringOccurrence(opts: {
  occurrenceId: string
  actorId: string
  amount?: number
  date?: Date
  content?: string | null
  note?: string | null
  isPayable?: boolean
  paymentMethod?: string | null
}) {
  const occ = await prisma.ledgerRecurringOccurrence.findUnique({
    where: { id: opts.occurrenceId },
    include: { rule: true },
  })
  if (!occ) throw new Error('待入帳項目不存在')
  if (occ.status === 'POSTED') throw new Error('此期已入帳')
  if (occ.status === 'SKIPPED') throw new Error('此期已跳過')

  const amount = roundMoney(opts.amount ?? occ.amount)
  if (!(amount > 0)) throw new Error('金額須大於 0')
  const date = opts.date || occ.dueDate
  const rule = occ.rule
  const content =
    opts.content !== undefined ? opts.content?.trim() || null : rule.content
  const note = opts.note !== undefined ? opts.note?.trim() || null : rule.note
  const isPayable =
    rule.type === 'EXPENSE' &&
    (opts.isPayable !== undefined ? Boolean(opts.isPayable) : rule.isPayable)
  const paymentMethod =
    opts.paymentMethod !== undefined
      ? opts.paymentMethod?.trim() || null
      : rule.paymentMethod
  const { computeAmountBase } = await import('@/lib/currency')
  const currency = rule.currency || 'HKD'
  const fxRate =
    rule.fxRate != null && Number.isFinite(rule.fxRate) && rule.fxRate > 0
      ? rule.fxRate
      : 1
  const amountBase = computeAmountBase(amount, fxRate)
  const fundPool = rule.fundPool?.trim() || null

  const entryId = await prisma.$transaction(async (tx) => {
    const entry = await tx.ledgerEntry.create({
      data: {
        type: rule.type,
        date,
        amount,
        currency,
        fxRate,
        amountBase,
        category: rule.category,
        content,
        note: note
          ? note
          : `重複收支／${formatRecurringCadence(rule.intervalUnit, rule.intervalCount)}`,
        paymentMethod,
        fundPool,
        projectId: rule.projectId,
        entityId: rule.entityId,
        isPayable,
        payableDueDate: isPayable ? date : null,
        createdById: opts.actorId,
      },
    })
    await tx.ledgerRecurringOccurrence.update({
      where: { id: occ.id },
      data: {
        status: 'POSTED',
        amount,
        ledgerEntryId: entry.id,
        postedAt: new Date(),
        postedById: opts.actorId,
        snoozedUntil: null,
      },
    })
    return entry.id
  })

  return { ledgerEntryId: entryId, projectId: rule.projectId, type: rule.type, amount }
}

export async function skipRecurringOccurrence(opts: {
  occurrenceId: string
  reason?: string | null
}) {
  const occ = await prisma.ledgerRecurringOccurrence.findUnique({
    where: { id: opts.occurrenceId },
  })
  if (!occ) throw new Error('待入帳項目不存在')
  if (occ.status === 'POSTED') throw new Error('已入帳不可跳過')
  await prisma.ledgerRecurringOccurrence.update({
    where: { id: occ.id },
    data: {
      status: 'SKIPPED',
      skippedReason: opts.reason?.trim() || null,
      snoozedUntil: null,
    },
  })
}

export async function snoozeRecurringOccurrence(opts: {
  occurrenceId: string
  until: Date
}) {
  const occ = await prisma.ledgerRecurringOccurrence.findUnique({
    where: { id: opts.occurrenceId },
  })
  if (!occ) throw new Error('待入帳項目不存在')
  if (occ.status === 'POSTED' || occ.status === 'SKIPPED') {
    throw new Error('已處理的項目不可延後')
  }
  await prisma.ledgerRecurringOccurrence.update({
    where: { id: occ.id },
    data: {
      status: 'SNOOZED',
      snoozedUntil: opts.until,
    },
  })
}

export type RecurringRuleCreateData = Prisma.LedgerRecurringRuleCreateInput
