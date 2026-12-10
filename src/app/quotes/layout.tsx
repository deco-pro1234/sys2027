import ModulePageGate from '@/components/ModulePageGate'

export default async function QuotesLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <ModulePageGate
      moduleId="quotes"
      blurb="報價與接單確認已在系統內提供。開通後可建立報價單；項目營運請另開「項目／工作」板塊。"
    >
      {children}
    </ModulePageGate>
  )
}
