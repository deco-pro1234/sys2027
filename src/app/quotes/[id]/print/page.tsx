import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { loadQuoteDocument } from '@/lib/load-quote-document'
import QuotePrintDocument from '@/components/QuotePrintDocument'
import PrintButton from '@/components/PrintButton'
import AutoPrint from '@/components/AutoPrint'

export const dynamic = 'force-dynamic'

export default async function QuotePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ embed?: string; autoprint?: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')

  const { id } = await params
  const sp = await searchParams
  const embed = sp.embed === '1'
  const autoprint = sp.autoprint === '1'

  const data = await loadQuoteDocument(id)
  if (!data) notFound()

  if (embed) {
    return (
      <div style={{ margin: 0, padding: 0, background: '#ffffff' }}>
        <QuotePrintDocument data={data} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <AutoPrint enabled={autoprint} />
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link href={`/quotes/${id}`} className="text-sm font-medium text-zinc-600">
          ← 返回報價
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-zinc-500">列印對話框可選「儲存為 PDF」</p>
          <PrintButton />
        </div>
      </div>
      <QuotePrintDocument data={data} />
    </div>
  )
}
