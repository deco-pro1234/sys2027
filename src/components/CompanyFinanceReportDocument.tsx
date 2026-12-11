import { formatHkd, formatMoney } from '@/lib/money'
import type { CompanyFinanceReport } from '@/lib/company-finance-report'
import {
  DEFAULT_FINANCE_REPORT_DETAIL_COLS,
  FINANCE_REPORT_DETAIL_COL_LABELS,
  hasFinanceReportDetailCol,
  type FinanceReportDetailCol,
} from '@/lib/finance-report-detail-cols'

function issuedLabel(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('zh-HK', { timeZone: 'Asia/Hong_Kong' })
}

const COMPANY_COLS: FinanceReportDetailCol[] = [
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

export default function CompanyFinanceReportDocument({
  data,
  detailCols = DEFAULT_FINANCE_REPORT_DETAIL_COLS,
}: {
  data: CompanyFinanceReport
  detailCols?: FinanceReportDetailCol[]
}) {
  const cols = COMPANY_COLS.filter((c) => hasFinanceReportDetailCol(detailCols, c))

  return (
    <>
      <style>{`
#company-finance-report-root {
  width: 210mm; max-width: 100%; margin: 0 auto; padding: 16px 18px;
  border: 1px solid #e4e4e7; background: #fff; color: #18181b;
  font-size: 12px; line-height: 1.45;
}
#company-finance-report-root * { box-sizing: border-box; }
#company-finance-report-root h1 { margin: 0; font-size: 18px; font-weight: 800; }
#company-finance-report-root .meta { margin-top: 6px; font-size: 11px; color: #52525b; }
#company-finance-report-root .cards {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 14px 0;
}
#company-finance-report-root .card {
  border: 1px solid #e4e4e7; border-radius: 8px; padding: 8px 10px;
}
#company-finance-report-root .card .l { font-size: 10px; color: #71717a; }
#company-finance-report-root .card .v { margin-top: 4px; font-size: 14px; font-weight: 800; }
#company-finance-report-root h2 {
  margin: 16px 0 8px; font-size: 13px; font-weight: 800;
  border-bottom: 1px solid #e4e4e7; padding-bottom: 4px;
}
#company-finance-report-root table { width: 100%; border-collapse: collapse; }
#company-finance-report-root th, #company-finance-report-root td {
  border-bottom: 1px solid #e4e4e7; padding: 6px 4px; text-align: left; vertical-align: top;
}
#company-finance-report-root th { font-size: 10px; color: #71717a; font-weight: 700; }
#company-finance-report-root .right { text-align: right; }
@media print {
  #company-finance-report-root { width: 100%; border: none; padding: 0; }
}
      `}</style>
      <article id="company-finance-report-root">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            alignItems: 'flex-start',
            marginBottom: 8,
          }}
        >
          <div>
            <div style={{ fontSize: 16, fontWeight: 800 }}>{data.companyName}</div>
            <div style={{ marginTop: 2, fontSize: 11, color: '#a1a1aa' }}>
              正式文件 Formal document
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 18, fontWeight: 800 }}>公司財務報表</div>
            <div style={{ marginTop: 2, fontSize: 11, color: '#a1a1aa' }}>
              COMPANY FINANCE REPORT
            </div>
          </div>
        </div>
        <div className="meta">
          期間：{data.periodLabel}
          <br />
          列印時間：{issuedLabel(data.issuedAtIso)}
        </div>

        <div className="cards">
          <div className="card">
            <div className="l">Ledger 收入</div>
            <div className="v">{formatHkd(data.incomeTotal)}</div>
          </div>
          <div className="card">
            <div className="l">Ledger 支出</div>
            <div className="v">{formatHkd(data.expenseTotal)}</div>
          </div>
          <div className="card">
            <div className="l">Ledger 結餘</div>
            <div className="v">{formatHkd(data.balance)}</div>
          </div>
        </div>

        <div className="cards">
          <div className="card">
            <div className="l">項目相關（收／支）</div>
            <div className="v">
              {formatHkd(data.projectIncome)} / {formatHkd(data.projectExpense)}
            </div>
          </div>
          <div className="card">
            <div className="l">公司恆常（收／支）</div>
            <div className="v">
              {formatHkd(data.companyIncome)} / {formatHkd(data.companyExpense)}
            </div>
          </div>
          <div className="card">
            <div className="l">其中應收收款／其他收入</div>
            <div className="v">
              {formatHkd(data.collectionIncome)} / {formatHkd(data.otherIncome)}
            </div>
          </div>
        </div>

        <h2>應收／應付概況（截至列印，非僅本期間）</h2>
        <div className="cards">
          <div className="card">
            <div className="l">應收合計</div>
            <div className="v">{formatHkd(data.arBilled)}</div>
          </div>
          <div className="card">
            <div className="l">已收合計</div>
            <div className="v">{formatHkd(data.arCollected)}</div>
          </div>
          <div className="card">
            <div className="l">未收合計</div>
            <div className="v">{formatHkd(data.arOutstanding)}</div>
          </div>
        </div>
        <div className="cards">
          <div className="card">
            <div className="l">應付未付合計</div>
            <div className="v">{formatHkd(data.openPayableTotal)}</div>
          </div>
        </div>

        <h2>分類彙總</h2>
        {data.categories.length === 0 ? (
          <p>此期間無分類資料。</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>分類</th>
                <th className="right">收入</th>
                <th className="right">支出</th>
              </tr>
            </thead>
            <tbody>
              {data.categories.map((c) => (
                <tr key={c.category}>
                  <td>{c.category}</td>
                  <td className="right">{formatHkd(c.income)}</td>
                  <td className="right">{formatHkd(c.expense)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h2>明細（{data.rows.length} 筆）</h2>
        {data.rows.length === 0 ? (
          <p>此期間沒有 Ledger 紀錄。</p>
        ) : (
          <table>
            <thead>
              <tr>
                {cols.map((c) => (
                  <th key={c} className={c === 'amount' ? 'right' : undefined}>
                    {FINANCE_REPORT_DETAIL_COL_LABELS[c]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id}>
                  {cols.map((c) => {
                    if (c === 'date') return <td key={c}>{r.dateLabel}</td>
                    if (c === 'type')
                      return (
                        <td key={c}>
                          {r.typeLabel}
                          {r.reducesReceivable ? '／應收' : ''}
                        </td>
                      )
                    if (c === 'category') return <td key={c}>{r.category}</td>
                    if (c === 'content')
                      return <td key={c}>{r.content || '—'}</td>
                    if (c === 'note') return <td key={c}>{r.note || '—'}</td>
                    if (c === 'project')
                      return <td key={c}>{r.projectLabel}</td>
                    if (c === 'currency')
                      return <td key={c}>{r.currency || 'HKD'}</td>
                    if (c === 'fundPool')
                      return <td key={c}>{r.fundPool || '—'}</td>
                    if (c === 'paymentMethod')
                      return <td key={c}>{r.paymentMethod || '—'}</td>
                    return (
                      <td key={c} className="right">
                        {formatMoney(r.amount, r.currency || 'HKD')}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </article>
    </>
  )
}

export { COMPANY_COLS as COMPANY_FINANCE_REPORT_DETAIL_COLS }
