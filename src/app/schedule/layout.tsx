import ModulePageGate from '@/components/ModulePageGate'

export default async function ScheduleLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <ModulePageGate
      moduleId="projects"
      blurb="工作排程總覽屬於「項目／工作」板塊。開通後即可查看與安排。"
    >
      {children}
    </ModulePageGate>
  )
}
