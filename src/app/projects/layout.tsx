import { assertModulePage } from '@/lib/modules/guard'

export default async function ProjectsLayout({ children }: { children: React.ReactNode }) {
  await assertModulePage('quotes-ops')
  return children
}
