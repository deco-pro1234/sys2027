import ModuleLockedPanel from '@/components/ModuleLockedPanel'
import { isModulePageOpen } from '@/lib/modules/guard'

export default async function ProjectsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  if (!(await isModulePageOpen('projects'))) {
    return (
      <ModuleLockedPanel
        moduleId="projects"
        blurb="項目、排程、後加與項目應收已在系統內提供。開通「項目／工作」後即可使用；可獨立運作或由已確認訂單晉升。"
      />
    )
  }
  return children
}
