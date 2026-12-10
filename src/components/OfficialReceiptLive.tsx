'use client'

import { useState } from 'react'
import OfficialReceiptDocument from '@/components/OfficialReceiptDocument'
import IncludeCompanySignatureToggle from '@/components/doc/IncludeCompanySignatureToggle'
import QuoteDomPdfButton from '@/components/QuoteDomPdfButton'
import PrintButton from '@/components/PrintButton'
import type { OfficialReceiptData } from '@/lib/official-receipt'

export default function OfficialReceiptLive({
  data,
  canStampSignature = false,
}: {
  data: OfficialReceiptData
  canStampSignature?: boolean
}) {
  const [includeCompanySignature, setIncludeCompanySignature] = useState(false)
  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap gap-2">
        <QuoteDomPdfButton
          quoteNumber={data.receiptNumber}
          rootId="official-receipt-print-root"
          missingLabel="找不到收據內容"
        />
        <PrintButton />
      </div>
      {canStampSignature ? (
        <IncludeCompanySignatureToggle
          checked={includeCompanySignature}
          onChange={setIncludeCompanySignature}
          hasTemplate={Boolean(data.company?.signatureDataUrl)}
        />
      ) : null}
      <div className="overflow-x-auto pb-2 [-webkit-overflow-scrolling:touch]">
        <OfficialReceiptDocument
          data={data}
          includeCompanySignature={includeCompanySignature}
        />
      </div>
    </div>
  )
}
