import { redirect } from 'next/navigation'
import { isModuleActive } from '@/lib/modules/entitlements'
import type { ModuleId } from '@/lib/modules/catalog'
import {
  getPlatformSession,
  isPlatformTokenConfigured,
  type PlatformSession,
} from '@/lib/platform-auth'

/** Require independent Super Admin session (env token login). */
export async function requirePlatformAdmin(): Promise<PlatformSession> {
  const session = await getPlatformSession()
  if (!session) {
    redirect('/super/login')
  }
  return session
}

export async function requirePlatformAdminOrRedirect() {
  return requirePlatformAdmin()
}

export function platformAdminConfigured() {
  return isPlatformTokenConfigured()
}

/** True when company entitlement allows the module (role checked separately). */
export async function isModulePageOpen(moduleId: ModuleId) {
  return isModuleActive(moduleId)
}
