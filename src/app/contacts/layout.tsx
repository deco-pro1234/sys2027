import ModulePageGate from '@/components/ModulePageGate'

export default async function ContactsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <ModulePageGate
      moduleId="contacts"
      blurb="聯絡人為獨立板塊。開通後即可管理全域客戶聯絡資料（報價、實體、應收共用）。"
    >
      {children}
    </ModulePageGate>
  )
}
