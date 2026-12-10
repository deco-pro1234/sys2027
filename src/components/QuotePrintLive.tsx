'use client'

import { useState } from 'react'
import QuotePrintDocument from '@/components/QuotePrintDocument'
import IncludeCompanySignatureToggle from '@/components/doc/IncludeCompanySignatureToggle'
import type { QuoteDocumentData } from '@/lib/quote-document'

export default function QuotePrintLive({
  data,
  docKind = 'quotation',
  canStampSignature = false,
}: {
  data: QuoteDocumentData
  docKind?: 'quotation' | 'order'
  canStampSignature?: boolean
}) {
  const [includeCompanySignature, setIncludeCompanySignature] = useState(false)
  const hasTemplate = Boolean(data.company?.signatureDataUrl)

  return (
    <div className="space-y-3">
      {canStampSignature ? (
        <IncludeCompanySignatureToggle
          checked={includeCompanySignature}
          onChange={setIncludeCompanySignature}
          hasTemplate={hasTemplate}
        />
      ) : null}
      <div className="overflow-x-auto pb-2 [-webkit-overflow-scrolling:touch]">
        <QuotePrintDocument
          data={data}
          docKind={docKind}
          includeCompanySignature={includeCompanySignature}
        />
      </div>
    </div>
  )
}
