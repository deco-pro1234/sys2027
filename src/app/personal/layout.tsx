import { redirect } from 'next/navigation'
import ModulePageGate from '@/components/ModulePageGate'
import { getSession } from '@/lib/auth'
import { canUsePersonalWorkspace } from '@/lib/roles'

export default async function PersonalLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login?next=/personal')
  if (!canUsePersonalWorkspace(session)) {
    redirect('/')
  }

  return (
    <ModulePageGate
      moduleId="personal"
      blurb="個人記事與私帳為獨立板塊（不入公司財務）。公司開通後，管理員於「用戶」勾選可用座位即可使用。WhatsApp 提醒需另開 WhatsApp 板塊。"
    >
      {children}
    </ModulePageGate>
  )
}
