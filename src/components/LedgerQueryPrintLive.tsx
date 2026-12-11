'use client'

import QuoteDomPdfButton from '@/components/QuoteDomPdfButton'
import PrintButton from '@/components/PrintButton'
import LedgerQueryDocument, {
  type LedgerQueryPrintData,
} from '@/components/LedgerQueryDocument'

export default function LedgerQueryPrintLive({ data }: { data: LedgerQueryPrintData }) {
  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap gap-2">
        <QuoteDomPdfButton
          quoteNumber="ledger-query"
          rootId="ledger-query-root"
          missingLabel="找不到帳目查詢內容"
        />
        <PrintButton />
      </div>
      <LedgerQueryDocument data={data} />
    </div>
  )
}
