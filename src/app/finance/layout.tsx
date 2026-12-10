import ModulePageGate from '@/components/ModulePageGate'

export default async function FinanceLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <ModulePageGate moduleId="finance">{children}</ModulePageGate>
}
