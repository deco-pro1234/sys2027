'use client'

import { useEffect, useState } from 'react'
import QuoteDomPdfButton from '@/components/QuoteDomPdfButton'
import PrintButton from '@/components/PrintButton'
import CompanyFinanceReportDocument, {
  COMPANY_FINANCE_REPORT_DETAIL_COLS,
} from '@/components/CompanyFinanceReportDocument'
import FinanceReportDetailColPicker from '@/components/FinanceReportDetailColPicker'
import type { CompanyFinanceReport } from '@/lib/company-finance-report'
import {
  DEFAULT_FINANCE_REPORT_DETAIL_COLS,
  loadFinanceReportDetailCols,
  type FinanceReportDetailCol,
} from '@/lib/finance-report-detail-cols'

export default function CompanyFinanceReportLive({
  data,
}: {
  data: CompanyFinanceReport
}) {
  const fileName = `company-finance-${data.periodLabel}`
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
          rootId="company-finance-report-root"
          missingLabel="找不到財務報表內容"
        />
        <PrintButton />
      </div>
      <FinanceReportDetailColPicker
        cols={detailCols}
        onChange={setDetailCols}
        available={COMPANY_FINANCE_REPORT_DETAIL_COLS}
      />
      <CompanyFinanceReportDocument data={data} detailCols={detailCols} />
    </div>
  )
}
