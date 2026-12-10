import { redirect } from 'next/navigation'
import ModuleLockedPanel from '@/components/ModuleLockedPanel'
import { isModulePageOpen } from '@/lib/modules/guard'
import { getModuleStorefront } from '@/lib/modules/storefront'
import type { ModuleId } from '@/lib/modules/catalog'

/** Layout gate: open → children; hide-unpurchased → home; else locked panel + sales blurb. */
export default async function ModulePageGate({
  moduleId,
  blurb,
  children,
}: {
  moduleId: ModuleId
  blurb?: string
  children: React.ReactNode
}) {
  if (await isModulePageOpen(moduleId)) return children

  const storefront = await getModuleStorefront()
  if (storefront.hideUnpurchasedModules) {
    redirect('/')
  }

  return (
    <ModuleLockedPanel
      moduleId={moduleId}
      blurb={blurb}
      salesMessage={storefront.moduleSalesMessage}
    />
  )
}
