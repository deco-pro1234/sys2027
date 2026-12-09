import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { loadProjectFinanceReport } from '@/lib/load-project-finance-report'
import ProjectFinanceReportLive from '@/components/ProjectFinanceReportLive'
import PrintTitle from '@/components/PrintTitle'
import AuditExportButton from '@/components/AuditExportButton'
import { hkParts } from '@/lib/schedule-hub'

export const dynamic = 'force-dynamic'

export default async function ProjectFinanceReportPrintPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'viewFinance')) redirect('/')

  const { id } = await params
  const data = await loadProjectFinanceReport(id)
  if (!data) notFound()

  const now = hkParts(new Date())

  return (
    <div className="space-y-4">
      <PrintTitle title={`財務報告 · ${data.project.code}`} />
      <div className="no-print flex flex-wrap items-start gap-2">
        <Link
          href={`/projects/${id}?tab=overview`}
          className="inline-flex rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-800"
        >
          ← 返回項目
        </Link>
        <AuditExportButton
          scope="project"
          params={{
            projectId: id,
            mode: 'year',
            year: String(now.year),
          }}
          label={`匯出完整記錄（${now.year}）`}
        />
      </div>
      <ProjectFinanceReportLive data={data} />
    </div>
  )
}
