import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import QuotePrintDocument from '@/components/QuotePrintDocument'
import PrintButton from '@/components/PrintButton'
import type { QuoteDocumentData } from '@/lib/quote-document'

export const dynamic = 'force-dynamic'

export default async function QuotePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ embed?: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')

  const { id } = await params
  const sp = await searchParams
  const embed = sp.embed === '1'

  const quote = await prisma.quote.findUnique({
    where: { id },
    include: {
      lines: { orderBy: { sortOrder: 'asc' } },
      installments: { orderBy: { sortOrder: 'asc' } },
      customer: true,
    },
  })
  if (!quote) notFound()

  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })

  const data: QuoteDocumentData = {
    quote: {
      number: quote.number,
      title: quote.title,
      status: quote.status,
      notes: quote.notes,
      terms: quote.terms,
      paymentMethod: quote.paymentMethod,
      createdAt: quote.createdAt,
      validUntil: quote.validUntil,
    },
    lines: quote.lines,
    installments: quote.installments,
    customer: quote.customer,
    company,
  }

  return (
    <div className={embed ? 'bg-white p-0' : 'space-y-4'}>
      {!embed ? (
        <div className="no-print flex flex-wrap items-center justify-between gap-2">
          <Link href={`/quotes/${id}`} className="text-sm font-medium text-zinc-600">
            ← 返回報價
          </Link>
          <PrintButton />
        </div>
      ) : null}
      <QuotePrintDocument data={data} />
    </div>
  )
}
