import { formatHkd, formatMoney } from '@/lib/money'
import type { EntityFinanceReport } from '@/lib/entities'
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

const ENTITY_COLS: FinanceReportDetailCol[] = [
  'date',
  'type',
  'category',
  'content',
  'note',
  'project',
  'currency',
  'fundPool',
  'amount',
]

export default function EntityFinanceReportDocument({
  data,
  detailCols = DEFAULT_FINANCE_REPORT_DETAIL_COLS,
}: {
  data: EntityFinanceReport
  detailCols?: FinanceReportDetailCol[]
}) {
  const cols = ENTITY_COLS.filter((c) => hasFinanceReportDetailCol(detailCols, c))

  return (
    <>
      <style>{`
#entity-finance-report-root {
  width: 210mm; max-width: 100%; margin: 0 auto; padding: 16px 18px;
  border: 1px solid #e4e4e7; background: #fff; color: #18181b;
  font-size: 12px; line-height: 1.45;
}
#entity-finance-report-root * { box-sizing: border-box; }
#entity-finance-report-root h1 { margin: 0; font-size: 18px; font-weight: 800; }
#entity-finance-report-root .meta { margin-top: 6px; font-size: 11px; color: #52525b; }
#entity-finance-report-root .cards {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 14px 0;
}
#entity-finance-report-root .card {
  border: 1px solid #e4e4e7; border-radius: 8px; padding: 8px 10px;
}
#entity-finance-report-root .card .l { font-size: 10px; color: #71717a; }
#entity-finance-report-root .card .v { margin-top: 4px; font-size: 14px; font-weight: 800; }
#entity-finance-report-root h2 {
  margin: 16px 0 8px; font-size: 13px; font-weight: 800;
  border-bottom: 1px solid #e4e4e7; padding-bottom: 4px;
}
#entity-finance-report-root table { width: 100%; border-collapse: collapse; }
#entity-finance-report-root th, #entity-finance-report-root td {
  border-bottom: 1px solid #e4e4e7; padding: 6px 4px; text-align: left; vertical-align: top;
}
#entity-finance-report-root th { font-size: 10px; color: #71717a; font-weight: 700; }
#entity-finance-report-root .right { text-align: right; }
@media print {
  #entity-finance-report-root { width: 100%; border: none; padding: 0; }
}
      `}</style>
      <article id="entity-finance-report-root">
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
            <div style={{ fontSize: 18, fontWeight: 800 }}>實體財務報表</div>
            <div style={{ marginTop: 2, fontSize: 11, color: '#a1a1aa' }}>
              ENTITY FINANCE REPORT
            </div>
          </div>
        </div>
        <div className="meta">
          實體：{data.entity.name}
          {data.entity.code ? `（${data.entity.code}）` : ''}
          <br />
          範圍：本節點＋子孫帳目
          {data.entity.bindings.length
            ? `（舊掛鉤 ${data.entity.bindings
                .map(
                  (b) =>
                    `${b.ledgerType === 'INCOME' ? '收入' : '支出'}「${b.l1Name}」`
                )
                .join('、')}）`
            : ''}
          <br />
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

        <p className="meta">
          應收 {formatHkd(data.arBilled ?? 0)} · 已收 {formatHkd(data.arCollected ?? 0)} · 未收{' '}
          {formatHkd(data.arRemaining ?? 0)}
        </p>
        {data.openPayableTotal > 0 ? (
          <p className="meta">未付應付合計：{formatHkd(data.openPayableTotal)}</p>
        ) : null}

        <h2>分類摘要</h2>
        {data.categories.length === 0 ? (
          <p className="meta">無資料</p>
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

        <h2>明細</h2>
        {data.entries.length === 0 ? (
          <p className="meta">無資料</p>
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
              {data.entries.map((e) => (
                <tr key={e.id}>
                  {cols.map((c) => {
                    if (c === 'date') return <td key={c}>{e.dateLabel}</td>
                    if (c === 'type')
                      return (
                        <td key={c}>{e.type === 'INCOME' ? '收入' : '支出'}</td>
                      )
                    if (c === 'category')
                      return <td key={c}>{e.category || '—'}</td>
                    if (c === 'content')
                      return <td key={c}>{e.content || '—'}</td>
                    if (c === 'note') return <td key={c}>{e.note || '—'}</td>
                    if (c === 'project')
                      return (
                        <td key={c}>
                          {e.project
                            ? `${e.project.code} ${e.project.title}`
                            : '—'}
                        </td>
                      )
                    if (c === 'currency')
                      return <td key={c}>{e.currency || 'HKD'}</td>
                    if (c === 'fundPool')
                      return <td key={c}>{e.fundPool || '—'}</td>
                    return (
                      <td key={c} className="right">
                        {formatMoney(e.amount, e.currency || 'HKD')}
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

export { ENTITY_COLS as ENTITY_FINANCE_REPORT_DETAIL_COLS }
