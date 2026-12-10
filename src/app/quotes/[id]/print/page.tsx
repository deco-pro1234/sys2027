import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { loadQuoteDocument } from '@/lib/load-quote-document'
import QuotePrintLive from '@/components/QuotePrintLive'
import PrintButton from '@/components/PrintButton'
import QuoteDomPdfButton from '@/components/QuoteDomPdfButton'
import AutoDownloadPdf from '@/components/AutoDownloadPdf'
import PrintTitle from '@/components/PrintTitle'
import { can } from '@/lib/roles'
import QuotePrintDocument from '@/components/QuotePrintDocument'

export const dynamic = 'force-dynamic'

export default async function QuotePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{
    embed?: string
    autodownload?: string
    autoprint?: string
    kind?: string
  }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')

  const { id } = await params
  const sp = await searchParams
  const embed = sp.embed === '1'
  const autodownload = sp.autodownload === '1' || sp.autoprint === '1'
  const docKind = sp.kind === 'order' ? 'order' : 'quotation'

  const data = await loadQuoteDocument(id)
  if (!data) notFound()

  const docLabel = docKind === 'order' ? '正式訂單' : '報價'
  const printTitle =
    [data.company?.companyName?.trim(), data.quote.number, data.quote.title?.trim()]
      .filter(Boolean)
      .join(' · ') || data.quote.number

  const canStamp = can(session, 'viewFinance')
  const backHref =
    docKind === 'order' ? `/quotes/${id}` : `/quotes/${id}`

  if (embed) {
    return (
      <div style={{ margin: 0, padding: 0, background: '#ffffff' }}>
        <PrintTitle title={printTitle} />
        <QuotePrintDocument data={data} docKind={docKind} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <PrintTitle title={printTitle} />
      <AutoDownloadPdf enabled={autodownload} quoteNumber={data.quote.number} />
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link href={backHref} className="text-sm font-medium text-zinc-600">
          ← 返回報價
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <QuoteDomPdfButton quoteNumber={`${data.quote.number}-${docKind}`} />
          <PrintButton />
        </div>
      </div>
      <p className="no-print text-[11px] text-zinc-500">
        預覽：{docLabel}。以 A4 闊度顯示；「下載 PDF」強制 A4。財務員／管理員可勾選加入公司簽名範本。
      </p>
      <QuotePrintLive
        data={data}
        docKind={docKind}
        canStampSignature={canStamp}
      />
    </div>
  )
}
