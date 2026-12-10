import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can, canViewProjectReceivables } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { buildOfficialReceiptData } from '@/lib/official-receipt'
import OfficialReceiptLive from '@/components/OfficialReceiptLive'
import PrintTitle from '@/components/PrintTitle'

export const dynamic = 'force-dynamic'

export default async function OfficialReceiptPrintPage({
  params,
}: {
  params: Promise<{ id: string; paymentId: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')

  const { id: projectId, paymentId } = await params

  const payment = await prisma.payment.findFirst({
    where: {
      id: paymentId,
      voidedAt: null,
      receivable: { projectId },
    },
    include: {
      receivable: {
        select: {
          label: true,
          project: {
            select: {
              id: true,
              code: true,
              title: true,
              ownerId: true,
              customer: { select: { name: true, companyName: true } },
            },
          },
        },
      },
      recordedBy: { select: { name: true } },
    },
  })
  if (!payment?.receivable?.project) notFound()

  const project = payment.receivable.project
  if (!canViewProjectReceivables(session, project.ownerId)) {
    redirect(`/projects/${project.id}`)
  }

  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const data = buildOfficialReceiptData({
    payment,
    receivable: { label: payment.receivable.label },
    project: { code: project.code, title: project.title },
    customer: project.customer,
    company,
    recordedByName: payment.recordedBy?.name || null,
  })

  return (
    <div className="space-y-4">
      <PrintTitle title={`正式收據 · ${data.receiptNumber}`} />
      <div className="no-print">
        <Link
          href={`/projects/${projectId}?tab=receivables`}
          className="inline-flex rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-800"
        >
          ← 返回項目應收
        </Link>
      </div>
      <OfficialReceiptLive
        data={data}
        canStampSignature={can(session, 'viewFinance')}
      />
    </div>
  )
}
