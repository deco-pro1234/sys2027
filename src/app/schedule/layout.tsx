import ModuleLockedPanel from '@/components/ModuleLockedPanel'
import { isModulePageOpen } from '@/lib/modules/guard'

export default async function ScheduleLayout({
  children,
}: {
  children: React.ReactNode
}) {
  if (!(await isModulePageOpen('projects'))) {
    return (
      <ModuleLockedPanel
        moduleId="projects"
        blurb="工作排程總覽屬於「項目／工作」板塊。開通後即可查看與安排。"
      />
    )
  }
  return children
}
