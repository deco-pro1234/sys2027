import type { SessionUser } from '@/lib/auth'
import type { ModuleId } from '@/lib/modules/catalog'
import { can } from '@/lib/roles'

export const SETTINGS_TABS = ['company', 'users', 'whatsapp', 'ai', 'ops'] as const
export type SettingsTab = (typeof SETTINGS_TABS)[number]

export const SETTINGS_TAB_LABELS: Record<SettingsTab, string> = {
  company: '公司',
  users: '用戶',
  whatsapp: 'WhatsApp',
  ai: 'AI',
  ops: '運作日誌',
}

export function settingsTabsFor(
  user: SessionUser | null | undefined,
  activeModules?: ReadonlySet<ModuleId> | 'all'
): SettingsTab[] {
  const tabs: SettingsTab[] = []
  if (can(user, 'manageCompany')) tabs.push('company')
  if (can(user, 'manageUsers')) tabs.push('users')
  if (
    can(user, 'manageWhatsApp') &&
    (activeModules === 'all' ||
      !activeModules ||
      activeModules.has('whatsapp'))
  ) {
    tabs.push('whatsapp')
  }
  if (can(user, 'manageCompany')) tabs.push('ai')
  if (can(user, 'viewOpsReview')) tabs.push('ops')
  return tabs
}

export function settingsHref(tab: SettingsTab) {
  return `/settings/${tab}`
}

export function firstSettingsHref(user: SessionUser | null | undefined) {
  const tabs = settingsTabsFor(user)
  return tabs[0] ? settingsHref(tabs[0]) : '/'
}
