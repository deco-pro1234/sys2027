export const PERSONAL_TABS = ['notes', 'ledger'] as const

export type PersonalTab = (typeof PERSONAL_TABS)[number]

export const PERSONAL_TAB_LABELS: Record<PersonalTab, string> = {
  notes: '記事',
  ledger: '私帳',
}

export function parsePersonalTab(
  raw: string | null | undefined,
  allowed: PersonalTab[] = [...PERSONAL_TABS]
): PersonalTab {
  const value = String(raw || '').trim() as PersonalTab
  if (allowed.includes(value)) return value
  return allowed[0] || 'notes'
}

export function buildPersonalTabHref(tab: PersonalTab) {
  const qs = new URLSearchParams()
  qs.set('tab', tab)
  return `/personal?${qs.toString()}`
}
