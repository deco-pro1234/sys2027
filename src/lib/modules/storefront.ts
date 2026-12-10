import { prisma } from '@/lib/prisma'

export type ModuleStorefront = {
  hideUnpurchasedModules: boolean
  moduleSalesMessage: string | null
  personalSeatLimit: number | null
}

const DEFAULTS: ModuleStorefront = {
  hideUnpurchasedModules: false,
  moduleSalesMessage: null,
  personalSeatLimit: null,
}

/** Company-level Super storefront: hide unpurchased + sales blurb. */
export async function getModuleStorefront(): Promise<ModuleStorefront> {
  try {
    const row = await prisma.companyProfile.findUnique({
      where: { id: 'default' },
      select: {
        hideUnpurchasedModules: true,
        moduleSalesMessage: true,
        personalSeatLimit: true,
      },
    })
    if (!row) return DEFAULTS
    return {
      hideUnpurchasedModules: Boolean(row.hideUnpurchasedModules),
      moduleSalesMessage: row.moduleSalesMessage?.trim() || null,
      personalSeatLimit:
        typeof row.personalSeatLimit === 'number' && row.personalSeatLimit > 0
          ? row.personalSeatLimit
          : null,
    }
  } catch {
    return DEFAULTS
  }
}
