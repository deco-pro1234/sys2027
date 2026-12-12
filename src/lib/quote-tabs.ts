import type { QuoteStatus } from '@prisma/client'

export const QUOTE_TABS = [
  'open',
  'accepted',
  'rejected',
  'void',
  'all',
] as const

export type QuoteTab = (typeof QUOTE_TABS)[number]

export const QUOTE_TAB_LABELS: Record<QuoteTab, string> = {
  open: '待處理',
  accepted: '已接受',
  rejected: '已拒絕',
  void: '已作廢',
  all: '全部',
}

/** Statuses included in each list tab. */
export const QUOTE_TAB_STATUSES: Record<QuoteTab, QuoteStatus[] | null> = {
  open: ['DRAFT', 'SENT'],
  accepted: ['ACCEPTED'],
  rejected: ['REJECTED'],
  void: ['VOID'],
  all: null,
}

export function parseQuoteTab(
  raw: string | null | undefined,
  allowed: QuoteTab[] = [...QUOTE_TABS]
): QuoteTab {
  const value = String(raw || '').trim() as QuoteTab
  if (allowed.includes(value)) return value
  return allowed[0] || 'open'
}

export function buildQuoteTabHref(tab: QuoteTab) {
  const qs = new URLSearchParams()
  qs.set('tab', tab)
  return `/quotes?${qs.toString()}`
}
