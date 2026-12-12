/** Sub-tabs under finance income / expense / my-entries lists. */
export const LEDGER_LIST_TABS = ['active', 'voided'] as const

/** Recent rows shown on finance list tabs; full history uses 帳目篩選查詢. */
export const LEDGER_LIST_RECENT_TAKE = 20

export type LedgerListTab = (typeof LEDGER_LIST_TABS)[number]

export const LEDGER_LIST_TAB_LABELS: Record<LedgerListTab, string> = {
  active: '有效',
  voided: '已撤銷',
}

export function parseLedgerListTab(
  raw: string | null | undefined,
  allowed: LedgerListTab[] = [...LEDGER_LIST_TABS]
): LedgerListTab {
  const value = String(raw || '').trim() as LedgerListTab
  if (allowed.includes(value)) return value
  return allowed[0] || 'active'
}

/** Prisma where-fragment for the active list sub-tab. */
export function ledgerListVoidWhere(tab: LedgerListTab) {
  return tab === 'voided' ? { voidedAt: { not: null } } : { voidedAt: null }
}
