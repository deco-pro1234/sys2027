import ModuleLockedPanel from '@/components/ModuleLockedPanel'
import { isModulePageOpen } from '@/lib/modules/guard'

export default async function QuotesLayout({
  children,
}: {
  children: React.ReactNode
}) {
  if (!(await isModulePageOpen('quotes'))) {
    return (
      <ModuleLockedPanel
        moduleId="quotes"
        blurb="報價與接單確認已在系統內提供。開通後可建立報價單；項目營運請另開「項目／工作」板塊。"
      />
    )
  }
  return children
}
