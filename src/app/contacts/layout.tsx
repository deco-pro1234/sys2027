import ModuleLockedPanel from '@/components/ModuleLockedPanel'
import { isModulePageOpen } from '@/lib/modules/guard'

export default async function ContactsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  if (!(await isModulePageOpen('quotes'))) {
    return (
      <ModuleLockedPanel
        moduleId="quotes"
        blurb="聯絡人隨報價板塊提供。開通「報價」後即可管理客戶聯絡資料。"
      />
    )
  }
  return children
}
