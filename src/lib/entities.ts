import { randomUUID } from 'crypto'
import { prisma } from '@/lib/prisma'
import { CATEGORY_PATH_SEP, splitCategoryPath } from '@/lib/ledger-categories'
import { listEntityAncestorIds, listEntitySubtreeIds } from '@/lib/entity-tree'
import { LEDGER_NOT_VOIDED } from '@/lib/ledger-void'
import { formatMoney, roundMoney } from '@/lib/money'
import { formatHkDate } from '@/lib/working-days'
import { can, requireCapability } from '@/lib/roles'
import type { SessionUser } from '@/lib/auth'
import type { EntityMemberRole, EntityStatus, LedgerType, Prisma } from '@prisma/client'

export function newL1Key() {
  return `l1_${randomUUID().replace(/-/g, '').slice(0, 16)}`
}

export function categoryL1(category: string | null | undefined) {
  return splitCategoryPath(String(category || ''))[0] || ''
}

/** Prisma OR filter: category is L1 or starts with `L1 / `. */
export function ledgerWhereForL1Names(l1Names: string[]): Prisma.LedgerEntryWhereInput {
  const names = [...new Set(l1Names.map((n) => n.trim()).filter(Boolean))]
  if (!names.length) return { id: '__none__' }
  return {
    OR: names.flatMap((name) => [
      { category: name },
      { category: { startsWith: `${name}${CATEGORY_PATH_SEP}` } },
    ]),
  }
}

/** ADMIN／FINANCE：見全部實體（不需 membership）。 */
export function isEntityStaff(user: SessionUser | null | undefined) {
  return can(user, 'manageEntities') || (can(user, 'viewEntities') && can(user, 'viewFinance'))
}

export async function listActiveEntities() {
  return prisma.entity.findMany({
    where: { status: 'ACTIVE' },
    orderBy: [{ name: 'asc' }],
    include: {
      bindings: { orderBy: { ledgerType: 'asc' } },
    },
  })
}

/** Scoped list: staff see all ACTIVE; others only membership. */
export async function listEntitiesForUser(user: SessionUser) {
  if (isEntityStaff(user)) return listActiveEntities()
  return prisma.entity.findMany({
    where: {
      status: 'ACTIVE',
      members: { some: { userId: user.userId } },
    },
    orderBy: [{ name: 'asc' }],
    include: {
      bindings: { orderBy: { ledgerType: 'asc' } },
    },
  })
}

export async function getEntityOrThrow(id: string) {
  const row = await prisma.entity.findUnique({
    where: { id },
    include: {
      bindings: { orderBy: { ledgerType: 'asc' } },
      parent: { select: { id: true, name: true, code: true, depth: true } },
      children: {
        where: { status: 'ACTIVE' },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, code: true, depth: true, status: true },
      },
    },
  })
  if (!row) throw new Error('實體不存在')
  return row
}

export async function getEntityMembership(entityId: string, userId: string) {
  return prisma.entityMember.findUnique({
    where: { entityId_userId: { entityId, userId } },
  })
}

/**
 * VIEW: staff or member of this node or any ancestor.
 * EDIT: manageEntities, or EntityMember.role === EDIT on this node or an ancestor.
 * Membership on a parent covers its subtree (L2／L3 inherit L1 access).
 */
export async function assertEntityAccess(
  user: SessionUser,
  entityId: string,
  mode: 'VIEW' | 'EDIT'
) {
  requireCapability(user, 'viewEntities')
  const entity = await prisma.entity.findUnique({
    where: { id: entityId },
    select: { id: true, status: true },
  })
  if (!entity) throw new Error('實體不存在')

  if (isEntityStaff(user)) {
    if (mode === 'EDIT') requireCapability(user, 'manageEntities')
    return { entity, memberRole: 'EDIT' as EntityMemberRole | 'STAFF' }
  }

  const chain = [entityId, ...(await listEntityAncestorIds(entityId))]
  const memberships = await prisma.entityMember.findMany({
    where: { userId: user.userId, entityId: { in: chain } },
  })
  if (!memberships.length) throw new Error('權限不足：未獲授權此實體')
  if (mode === 'EDIT' && !memberships.some((m) => m.role === 'EDIT')) {
    throw new Error('權限不足：需要此實體的編輯權限')
  }
  const direct = memberships.find((m) => m.entityId === entityId)
  const best =
    memberships.find((m) => m.role === 'EDIT') || direct || memberships[0]
  return { entity, memberRole: best.role }
}

export async function canEditEntity(user: SessionUser, entityId: string) {
  try {
    await assertEntityAccess(user, entityId, 'EDIT')
    return true
  } catch {
    return false
  }
}

export async function listCategoryBindings() {
  return prisma.entityCategoryBinding.findMany({
    include: { entity: { select: { id: true, name: true, code: true, status: true } } },
    orderBy: [{ ledgerType: 'asc' }, { l1Name: 'asc' }],
  })
}

export type EntityLedgerRow = {
  id: string
  type: LedgerType
  dateLabel: string
  amount: number
  amountBase?: number
  currency?: string
  category: string | null
  content?: string | null
  note: string | null
  fundPool?: string | null
  project: { id: string; code: string; title: string } | null
  entityId?: string | null
  isPayable: boolean
  payablePaidAtLabel: string | null
}

/**
 * Prisma scope for an entity node: self + descendants, plus legacy null-entityId
 * rows matching this node's old L1 category bindings.
 */
export async function buildEntityLedgerScopeWhere(
  entityId: string
): Promise<{
  entity: Awaited<ReturnType<typeof getEntityOrThrow>>
  subtreeIds: string[]
  where: Prisma.LedgerEntryWhereInput
}> {
  const entity = await getEntityOrThrow(entityId)
  const subtreeIds = await listEntitySubtreeIds(entityId)

  const l1ByType = {
    INCOME: entity.bindings.filter((b) => b.ledgerType === 'INCOME').map((b) => b.l1Name),
    EXPENSE: entity.bindings.filter((b) => b.ledgerType === 'EXPENSE').map((b) => b.l1Name),
  }

  const legacyFilters: Prisma.LedgerEntryWhereInput[] = []
  if (l1ByType.INCOME.length) {
    legacyFilters.push({
      type: 'INCOME',
      entityId: null,
      AND: [ledgerWhereForL1Names(l1ByType.INCOME)],
    })
  }
  if (l1ByType.EXPENSE.length) {
    legacyFilters.push({
      type: 'EXPENSE',
      entityId: null,
      AND: [ledgerWhereForL1Names(l1ByType.EXPENSE)],
    })
  }

  return {
    entity,
    subtreeIds,
    where: {
      OR: [{ entityId: { in: subtreeIds } }, ...legacyFilters],
    },
  }
}

/**
 * Ledger for an entity node: entries linked to self + descendants (upward rollup into parent).
 * Legacy fallback: null entityId rows matching this node's old L1 category bindings only.
 */
export async function listEntityLedgerEntries(
  entityId: string,
  opts?: { from?: Date | null; to?: Date | null; take?: number }
) {
  const { entity, subtreeIds, where: scopeWhere } = await buildEntityLedgerScopeWhere(entityId)

  const dateFilter =
    opts?.from || opts?.to
      ? {
          date: {
            ...(opts.from ? { gte: opts.from } : {}),
            ...(opts.to ? { lte: opts.to } : {}),
          },
        }
      : {}

  const entries = await prisma.ledgerEntry.findMany({
    where: {
      ...LEDGER_NOT_VOIDED,
      AND: [scopeWhere, dateFilter],
    },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take: opts?.take ?? 200,
    include: {
      project: { select: { id: true, code: true, title: true } },
    },
  })

  const { ledgerBaseAmount } = await import('@/lib/currency')
  let incomeTotal = 0
  let expenseTotal = 0
  let openPayableTotal = 0
  const rows: EntityLedgerRow[] = entries.map((e) => {
    const base = ledgerBaseAmount(e)
    if (e.type === 'INCOME') incomeTotal += base
    else {
      expenseTotal += base
      if (e.isPayable && !e.payablePaidAt) {
        const paid = e.payablePaidAmount || 0
        const remain = Math.max(0, e.amount - paid)
        openPayableTotal += e.amount > 0 ? base * (remain / e.amount) : remain
      }
    }
    return {
      id: e.id,
      type: e.type,
      dateLabel: formatHkDate(e.date),
      amount: e.amount,
      amountBase: base,
      currency: e.currency || 'HKD',
      category: e.category,
      content: e.content,
      note: e.note,
      fundPool: e.fundPool,
      project: e.project,
      entityId: e.entityId,
      isPayable: e.isPayable,
      payablePaidAtLabel: e.payablePaidAt ? formatHkDate(e.payablePaidAt) : null,
    }
  })

  return {
    entity,
    subtreeIds,
    rows,
    incomeTotal: roundMoney(incomeTotal),
    expenseTotal: roundMoney(expenseTotal),
    openPayableTotal: roundMoney(openPayableTotal),
  }
}

/** Resolve entityId from form when entities module is active; otherwise null. */
export async function resolveOptionalEntityId(raw: unknown): Promise<string | null> {
  const id = String(raw || '').trim()
  if (!id) return null
  const { isModuleActive } = await import('@/lib/modules')
  if (!(await isModuleActive('entities'))) return null
  const row = await prisma.entity.findFirst({
    where: { id, status: 'ACTIVE' },
    select: { id: true },
  })
  if (!row) throw new Error('實體不存在或已封存')
  return row.id
}

export async function buildEntityFinanceReport(
  entityId: string,
  period: { from: Date; to: Date; label: string }
) {
  const { entity, rows, incomeTotal, expenseTotal, openPayableTotal } =
    await listEntityLedgerEntries(entityId, {
      from: period.from,
      to: period.to,
      take: 2000,
    })

  // Re-sort ascending for print
  const chronological = [...rows].reverse()
  const byCategory = new Map<string, { income: number; expense: number }>()
  for (const e of chronological) {
    const cat = e.category || '未分類'
    const bucket = byCategory.get(cat) || { income: 0, expense: 0 }
    const base = 'amountBase' in e && e.amountBase != null ? e.amountBase : e.amount
    if (e.type === 'INCOME') bucket.income = roundMoney(bucket.income + base)
    else bucket.expense = roundMoney(bucket.expense + base)
    byCategory.set(cat, bucket)
  }

  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const { loadEntityArStatement } = await import('@/lib/entity-ar')
  const { sumOpenPayables } = await import('@/lib/accounts-payable')
  const { listEntitySubtreeIds } = await import('@/lib/entity-tree')
  const ar = await loadEntityArStatement(entityId)
  const subtreeIds = await listEntitySubtreeIds(entityId)
  const payableOpen = await sumOpenPayables({ entityIds: subtreeIds })

  return {
    periodLabel: period.label,
    issuedAtIso: new Date().toISOString(),
    companyName: company?.companyName || '本公司',
    entity: {
      id: entity.id,
      name: entity.name,
      code: entity.code,
      status: entity.status as EntityStatus,
      bindings: entity.bindings.map((b) => ({
        ledgerType: b.ledgerType,
        l1Name: b.l1Name,
      })),
    },
    incomeTotal,
    expenseTotal,
    balance: roundMoney(incomeTotal - expenseTotal),
    openPayableTotal: payableOpen,
    arBilled: ar?.billed ?? 0,
    arCollected: ar?.collected ?? 0,
    arRemaining: ar?.remaining ?? 0,
    categories: [...byCategory.entries()]
      .map(([category, v]) => ({
        category,
        income: v.income,
        expense: v.expense,
      }))
      .sort((a, b) => a.category.localeCompare(b.category, 'zh-Hant')),
    entries: chronological.map((e) => ({
      ...e,
      amountLabel: formatMoney(e.amount, e.currency || 'HKD'),
    })),
  }
}

export type EntityFinanceReport = Awaited<ReturnType<typeof buildEntityFinanceReport>>
