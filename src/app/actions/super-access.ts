'use server'

import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { tryBootstrapPlatformAdmin } from '@/lib/modules/guard'

/** Logged-in user requests Super Admin access (env match or first ADMIN claim). */
export async function claimPlatformAdminAccess() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login?next=/super')

  const result = await tryBootstrapPlatformAdmin(session)
  if (result.ok) {
    redirect('/super')
  }
  redirect(`/super?need=access&reason=${encodeURIComponent(result.reason)}`)
}
