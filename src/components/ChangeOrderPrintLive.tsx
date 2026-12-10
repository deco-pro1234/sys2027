'use client'

import { useState } from 'react'
import ChangeOrderPrintDocument from '@/components/ChangeOrderPrintDocument'
import IncludeCompanySignatureToggle from '@/components/doc/IncludeCompanySignatureToggle'
import type { ChangeOrderDocumentData } from '@/lib/change-order-document'

export default function ChangeOrderPrintLive({
  data,
  canStampSignature = false,
}: {
  data: ChangeOrderDocumentData
  canStampSignature?: boolean
}) {
  const [includeCompanySignature, setIncludeCompanySignature] = useState(false)
  return (
    <div className="space-y-3">
      {canStampSignature ? (
        <IncludeCompanySignatureToggle
          checked={includeCompanySignature}
          onChange={setIncludeCompanySignature}
          hasTemplate={Boolean(data.company?.signatureDataUrl)}
        />
      ) : null}
      <div className="no-print-scroll overflow-x-auto pb-2 [-webkit-overflow-scrolling:touch]">
        <ChangeOrderPrintDocument
          data={data}
          includeCompanySignature={includeCompanySignature}
        />
      </div>
    </div>
  )
}
