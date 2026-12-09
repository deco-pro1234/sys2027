'use server'

import { revalidatePath } from 'next/cache'
import { normalizeCompanyName } from '@/lib/customer-ar'

export function revalidateFinancePaths(projectId?: string | null, entityId?: string | null) {
  revalidatePath('/finance')
  revalidatePath('/finance/accounts')
  if (projectId) {
    revalidatePath(`/projects/${projectId}`)
    revalidatePath(`/projects/${projectId}/payment-notice/print`)
    revalidatePath(`/projects/${projectId}/finance-report/print`)
  }
  if (entityId) {
    revalidatePath('/entities')
    revalidatePath(`/entities/${entityId}`)
    revalidatePath(`/entities/${entityId}/finance-report/print`)
  }
}

export function revalidateCustomerArPaths(opts: {
  customerId?: string | null
  companyName?: string | null
  projectIds?: string[]
}) {
  revalidatePath('/finance')
  revalidatePath('/finance/accounts')
  if (opts.customerId) {
    revalidatePath(`/finance/accounts/contact/${opts.customerId}`)
    revalidatePath(`/contacts/${opts.customerId}`)
  }
  if (opts.companyName) {
    revalidatePath(
      `/finance/accounts/company/${encodeURIComponent(normalizeCompanyName(opts.companyName))}`
    )
  }
  for (const projectId of opts.projectIds || []) {
    revalidateFinancePaths(projectId)
  }
}
