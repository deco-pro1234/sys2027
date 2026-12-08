import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { saveCompanyProfile } from '@/app/actions/company'
import CompanySettingsForm from '@/components/CompanySettingsForm'

export const dynamic = 'force-dynamic'

export default async function CompanySettingsPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'manageCompany')) redirect('/')

  const profile = await prisma.companyProfile.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default', companyName: '' },
  })

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">本公司資料</h1>
        <p className="mt-1 text-sm text-zinc-500">
          用於報價／後加單／付款通知文件名頭、頁尾、預設條款、付款資料、水印，以及 Ledger
          收入／支出分類。
        </p>
      </div>
      <CompanySettingsForm action={saveCompanyProfile} initial={profile} />
    </div>
  )
}
