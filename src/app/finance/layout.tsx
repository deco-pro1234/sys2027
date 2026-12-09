import { assertModulePage } from '@/lib/modules/guard'

export default async function FinanceLayout({ children }: { children: React.ReactNode }) {
  await assertModulePage('finance')
  return children
}
