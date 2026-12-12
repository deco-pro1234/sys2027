'use client'

import {
  DEFAULT_FINANCE_REPORT_DETAIL_COLS,
  FINANCE_REPORT_DETAIL_COL_LABELS,
  type FinanceReportDetailCol,
  saveFinanceReportDetailCols,
} from '@/lib/finance-report-detail-cols'

const PICKABLE: FinanceReportDetailCol[] = [
  'date',
  'type',
  'category',
  'content',
  'note',
  'project',
  'currency',
  'fundPool',
  'paymentMethod',
  'amount',
]

export default function FinanceReportDetailColPicker({
  cols,
  onChange,
  available = PICKABLE,
}: {
  cols: FinanceReportDetailCol[]
  onChange: (next: FinanceReportDetailCol[]) => void
  /** Subset of columns that exist on this report */
  available?: FinanceReportDetailCol[]
}) {
  function toggle(col: FinanceReportDetailCol) {
    const has = cols.includes(col)
    let next: FinanceReportDetailCol[]
    if (has) {
      next = cols.filter((c) => c !== col)
      // Keep at least date + amount when possible
      if (!next.length) next = ['amount']
    } else {
      next = DEFAULT_FINANCE_REPORT_DETAIL_COLS.filter(
        (c) => cols.includes(c) || c === col
      )
    }
    saveFinanceReportDetailCols(next)
    onChange(next)
  }

  return (
    <div className="no-print rounded-xl border border-zinc-200 bg-white px-3 py-2.5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
        明細欄位
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5">
        {available.map((col) => (
          <label key={col} className="flex items-center gap-1.5 text-xs text-zinc-700">
            <input
              type="checkbox"
              checked={cols.includes(col)}
              onChange={() => toggle(col)}
              className="h-3.5 w-3.5 rounded border-zinc-300"
            />
            {FINANCE_REPORT_DETAIL_COL_LABELS[col]}
          </label>
        ))}
      </div>
    </div>
  )
}
