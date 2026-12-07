import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { loadQuoteDocument } from '@/lib/load-quote-document'
import QuotePrintDocument from '@/components/QuotePrintDocument'
import PrintButton from '@/components/PrintButton'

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

  const data = await loadQuoteDocument(id)
  if (!data) notFound()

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
