import type { UserRole } from '@prisma/client'
import type { SessionUser } from './auth'

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: '管理員',
  FINANCE: '財務',
  QUOTER: '出報價',
  UPDATER: '項目日誌',
}

/** Capability matrix — keep narrow and explicit. */
const CAPABILITIES = {
  manageUsers: ['ADMIN'],
  manageCompany: ['ADMIN'],
  manageTemplates: ['ADMIN', 'QUOTER'],
  manageContacts: ['ADMIN', 'QUOTER', 'FINANCE'],
  manageQuotes: ['ADMIN', 'QUOTER'],
  acceptQuotes: ['ADMIN', 'QUOTER', 'FINANCE'],
  viewFinance: ['ADMIN', 'FINANCE'],
  manageFinance: ['ADMIN', 'FINANCE'],
  manageWhatsApp: ['ADMIN', 'FINANCE'],
  updateProjectLog: ['ADMIN', 'FINANCE', 'QUOTER', 'UPDATER'],
  viewProjects: ['ADMIN', 'FINANCE', 'QUOTER', 'UPDATER'],
} as const

export type Capability = keyof typeof CAPABILITIES

export function can(user: SessionUser | null | undefined, capability: Capability) {
  if (!user) return false
  return (CAPABILITIES[capability] as readonly UserRole[]).includes(user.role)
}

export function requireCapability(user: SessionUser, capability: Capability) {
  if (!can(user, capability)) {
    throw new Error('權限不足')
  }
}

export function navLinksFor(user: SessionUser | null) {
  const all = [
    { href: '/', label: '總覽', cap: null as Capability | null },
    { href: '/quotes', label: '報價', cap: 'manageQuotes' as Capability | null },
    { href: '/contacts', label: '聯絡人', cap: 'manageContacts' as Capability | null },
    { href: '/projects', label: '項目', cap: 'viewProjects' as Capability | null },
    { href: '/finance', label: '財務', cap: 'viewFinance' as Capability | null },
    { href: '/settings/company', label: '公司', cap: 'manageCompany' as Capability | null },
    { href: '/settings/templates', label: '模版', cap: 'manageTemplates' as Capability | null },
    { href: '/settings/users', label: '用戶', cap: 'manageUsers' as Capability | null },
    { href: '/settings/whatsapp', label: 'WhatsApp', cap: 'manageWhatsApp' as Capability | null },
  ]
  return all.filter((item) => !item.cap || can(user, item.cap))
}
