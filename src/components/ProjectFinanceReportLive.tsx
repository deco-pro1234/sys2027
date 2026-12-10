'use client'

import { useEffect, useState } from 'react'
import ProjectFinanceReportDocument, {
  PROJECT_LEDGER_DETAIL_COLS,
} from '@/components/ProjectFinanceReportDocument'
import QuoteDomPdfButton from '@/components/QuoteDomPdfButton'
import PrintButton from '@/components/PrintButton'
import FinanceReportDetailColPicker from '@/components/FinanceReportDetailColPicker'
import type { ProjectFinanceReport } from '@/lib/project-finance-report'
import {
  DEFAULT_FINANCE_REPORT_DETAIL_COLS,
  loadFinanceReportDetailCols,
  type FinanceReportDetailCol,
} from '@/lib/finance-report-detail-cols'

export default function ProjectFinanceReportLive({
  data,
}: {
  data: ProjectFinanceReport
}) {
  const fileName = `finance-report-${data.project.code}`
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
          rootId="project-finance-report-root"
          missingLabel="找不到財務報告內容"
        />
        <PrintButton />
      </div>
      <FinanceReportDetailColPicker
        cols={detailCols}
        onChange={setDetailCols}
        available={PROJECT_LEDGER_DETAIL_COLS}
      />
      <ProjectFinanceReportDocument data={data} detailCols={detailCols} />
    </div>
  )
}
