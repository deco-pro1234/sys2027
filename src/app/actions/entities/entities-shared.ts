'use server'

import { revalidatePath } from 'next/cache'

export function revalidateEntityPaths(entityId?: string | null) {
  revalidatePath('/entities')
  revalidatePath('/finance')
  if (entityId) {
    revalidatePath(`/entities/${entityId}`)
    revalidatePath(`/entities/${entityId}/finance-report/print`)
  }
}
