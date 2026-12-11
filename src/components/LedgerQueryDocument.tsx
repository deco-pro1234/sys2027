import { formatMoney } from '@/lib/money'
import type { LedgerQueryReport } from '@/lib/ledger-query-report'

function issuedLabel(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('zh-HK', { timeZone: 'Asia/Hong_Kong' })
}

export type LedgerQueryPrintData = {
  title: string
  issuedAtIso: string
  report: LedgerQueryReport
}

export default function LedgerQueryDocument({ data }: { data: LedgerQueryPrintData }) {
  const { report } = data
  return (
    <>
      <style>{`
#ledger-query-root {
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
#ledger-query-root * { box-sizing: border-box; }
#ledger-query-root h1 { margin: 0; font-size: 18px; font-weight: 800; }
#ledger-query-root h2 { margin: 16px 0 8px; font-size: 13px; font-weight: 700; }
#ledger-query-root .meta { margin-top: 6px; font-size: 11px; color: #52525b; }
#ledger-query-root .sum {
  display: flex; flex-wrap: wrap; gap: 16px;
  margin: 14px 0; padding: 10px 0; border-top: 1px solid #e4e4e7; border-bottom: 1px solid #e4e4e7;
}
#ledger-query-root table { width: 100%; border-collapse: collapse; }
#ledger-query-root th, #ledger-query-root td {
  border-bottom: 1px solid #e4e4e7; padding: 6px 4px; text-align: left; vertical-align: top;
}
#ledger-query-root th { font-size: 10px; color: #71717a; font-weight: 700; }
#ledger-query-root .right { text-align: right; }
@media print {
  #ledger-query-root { width: 100%; border: none; padding: 0; }
}
      `}</style>
      <article id="ledger-query-root">
        <h1>{data.title}</h1>
        <div className="meta">
          期間：{report.periodLabel}
          <br />
          篩選：{report.filterLabel}
          <br />
          列印時間：{issuedLabel(data.issuedAtIso)}
          {report.capped ? (
            <>
              <br />
              注意：結果已截斷至前 {report.take} 筆
            </>
          ) : null}
        </div>
        <div className="sum">
          <div>收入 {formatMoney(report.incomeTotal, report.baseCurrency)}</div>
          <div>支出 {formatMoney(report.expenseTotal, report.baseCurrency)}</div>
          <div>結餘 {formatMoney(report.balance, report.baseCurrency)}</div>
          <div>筆數 {report.count}</div>
          <div>本位 {report.baseCurrency}</div>
        </div>

        {report.byCategory.length ? (
          <>
            <h2>分類彙總（本位）</h2>
            <table>
              <thead>
                <tr>
                  <th>分類</th>
                  <th className="right">筆數</th>
                  <th className="right">合計</th>
                </tr>
              </thead>
              <tbody>
                {report.byCategory.map((b) => (
                  <tr key={b.key}>
                    <td>{b.key}</td>
                    <td className="right">{b.count}</td>
                    <td className="right">
                      {formatMoney(b.amountBase, report.baseCurrency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}

        <h2>詳細帳目</h2>
        {report.rows.length === 0 ? (
          <p>沒有符合條件的帳目。</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>日期</th>
                <th>類型</th>
                <th>分類</th>
                <th>項目</th>
                <th>支付方式</th>
                <th>資金池</th>
                <th>幣種</th>
                <th>內容／備註</th>
                <th className="right">金額</th>
                <th className="right">本位</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.dateLabel}</td>
                  <td>{r.typeLabel}</td>
                  <td>{r.category}</td>
                  <td>{r.projectLabel}</td>
                  <td>{r.paymentMethod || '—'}</td>
                  <td>{r.fundPool || '—'}</td>
                  <td>{r.currency}</td>
                  <td>
                    {[r.content, r.note].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="right">{formatMoney(r.amount, r.currency)}</td>
                  <td className="right">
                    {formatMoney(r.amountBase, report.baseCurrency)}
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
