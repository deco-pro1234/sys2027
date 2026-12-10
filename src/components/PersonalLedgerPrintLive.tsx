'use client'

import QuoteDomPdfButton from '@/components/QuoteDomPdfButton'
import PrintButton from '@/components/PrintButton'
import PersonalLedgerDocument, {
  type PersonalLedgerPrintData,
} from '@/components/PersonalLedgerDocument'

export default function PersonalLedgerPrintLive({
  data,
}: {
  data: PersonalLedgerPrintData
}) {
  const safeName = data.userName.replace(/[^\w\u4e00-\u9fff-]+/g, '_').slice(0, 40)
  const fileName = `personal-ledger-${safeName}`

  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap gap-2">
        <QuoteDomPdfButton
          quoteNumber={fileName}
          rootId="personal-ledger-report-root"
          missingLabel="找不到私帳報表內容"
        />
        <PrintButton />
      </div>
      <PersonalLedgerDocument data={data} />
    </div>
  )
}
