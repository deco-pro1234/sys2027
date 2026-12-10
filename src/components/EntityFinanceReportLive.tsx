'use client'

import { useEffect, useState } from 'react'
import QuoteDomPdfButton from '@/components/QuoteDomPdfButton'
import PrintButton from '@/components/PrintButton'
import EntityFinanceReportDocument, {
  ENTITY_FINANCE_REPORT_DETAIL_COLS,
} from '@/components/EntityFinanceReportDocument'
import FinanceReportDetailColPicker from '@/components/FinanceReportDetailColPicker'
import type { EntityFinanceReport } from '@/lib/entities'
import {
  DEFAULT_FINANCE_REPORT_DETAIL_COLS,
  loadFinanceReportDetailCols,
  type FinanceReportDetailCol,
} from '@/lib/finance-report-detail-cols'

export default function EntityFinanceReportLive({
  data,
}: {
  data: EntityFinanceReport
}) {
  const fileName = `entity-${data.entity.code || data.entity.name}-finance-${data.periodLabel}`
  const [detailCols, setDetailCols] = useState<FinanceReportDetailCol[]>(
    DEFAULT_FINANCE_REPORT_DETAIL_COLS
  )

  useEffect(() => {
    setDetailCols(loadFinanceReportDetailCols())
  }, [])

  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap gap-2">
        <QuoteDomPdfButton
          quoteNumber={fileName}
          rootId="entity-finance-report-root"
          missingLabel="找不到實體財務報表內容"
        />
        <PrintButton />
      </div>
      <FinanceReportDetailColPicker
        cols={detailCols}
        onChange={setDetailCols}
        available={ENTITY_FINANCE_REPORT_DETAIL_COLS}
      />
      <EntityFinanceReportDocument data={data} detailCols={detailCols} />
    </div>
  )
}
