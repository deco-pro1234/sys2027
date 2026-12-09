import ModuleLockedPanel from '@/components/ModuleLockedPanel'
import { isModulePageOpen } from '@/lib/modules/guard'

export default async function EntitiesLayout({
  children,
}: {
  children: React.ReactNode
}) {
  if (!(await isModulePageOpen('entities'))) {
    return (
      <ModuleLockedPanel
        moduleId="entities"
        blurb="實體板塊可建立代管公司／分支／單元樹，入帳時直接關聯節點，並獨立檢視帳目與產生向上彙總報表。開通後即可使用。"
      />
    )
  }
  return children
}
