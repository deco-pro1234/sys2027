import { formatMoney } from '@/lib/money'

export type PersonalLedgerPrintData = {
  userName: string
  periodLabel: string
  typeLabel: string
  issuedAtIso: string
  /** Totals in company base currency. */
  incomeTotal: number
  expenseTotal: number
  baseCurrency?: string
  rows: Array<{
    id: string
    typeLabel: string
    dateLabel: string
    amount: number
    currency: string
    category: string
    note: string
  }>
}

function issuedLabel(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('zh-HK', { timeZone: 'Asia/Hong_Kong' })
}

/** Personal private-ledger report — user name only (no company brand/logo). */
export default function PersonalLedgerDocument({
  data,
}: {
  data: PersonalLedgerPrintData
}) {
  return (
    <>
      <style>{`
#personal-ledger-report-root {
  width: 210mm;
  max-width: 100%;
  margin: 0 auto;
  padding: 16px 18px;
  border: 1px solid #e4e4e7;
  background: #fff;
  color: #18181b;
  font-size: 12px;
  line-height: 1.45;
}
#personal-ledger-report-root * { box-sizing: border-box; }
#personal-ledger-report-root h1 { margin: 0; font-size: 18px; font-weight: 800; }
#personal-ledger-report-root .meta { margin-top: 6px; font-size: 11px; color: #52525b; }
#personal-ledger-report-root .sum {
  display: flex; flex-wrap: wrap; gap: 16px;
  margin: 14px 0; padding: 10px 0; border-top: 1px solid #e4e4e7; border-bottom: 1px solid #e4e4e7;
}
#personal-ledger-report-root table { width: 100%; border-collapse: collapse; }
#personal-ledger-report-root th, #personal-ledger-report-root td {
  border-bottom: 1px solid #e4e4e7; padding: 6px 4px; text-align: left; vertical-align: top;
}
#personal-ledger-report-root th { font-size: 10px; color: #71717a; font-weight: 700; }
#personal-ledger-report-root .right { text-align: right; }
@media print {
  #personal-ledger-report-root { width: 100%; border: none; padding: 0; }
}
      `}</style>
      <article id="personal-ledger-report-root">
        <h1>私帳報表</h1>
        <div className="meta">
          用戶：{data.userName}
          <br />
          期間：{data.periodLabel} · {data.typeLabel}
          <br />
          列印時間：{issuedLabel(data.issuedAtIso)}
          <br />
          （個人私帳 · 不屬公司財務）
        </div>
        <div className="sum">
          <div>
            收入合計 {formatMoney(data.incomeTotal, data.baseCurrency || 'HKD')}
          </div>
          <div>
            支出合計 {formatMoney(data.expenseTotal, data.baseCurrency || 'HKD')}
          </div>
          <div>
            淨額{' '}
            {formatMoney(
              data.incomeTotal - data.expenseTotal,
              data.baseCurrency || 'HKD'
            )}
          </div>
          <div>筆數 {data.rows.length}</div>
        </div>
        {data.rows.length === 0 ? (
          <p>此期間沒有私帳紀錄。</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>日期</th>
                <th>類型</th>
                <th>分類</th>
                <th>幣種</th>
                <th>備註</th>
                <th className="right">金額</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.dateLabel}</td>
                  <td>{r.typeLabel}</td>
                  <td>{r.category || '—'}</td>
                  <td>{r.currency || 'HKD'}</td>
                  <td>{r.note || '—'}</td>
                  <td className="right">
                    {formatMoney(r.amount, r.currency || 'HKD')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </article>
    </>
  )
}
