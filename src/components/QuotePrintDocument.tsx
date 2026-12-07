import {
  customerBlock,
  formatDocDate,
  formatHkd,
  ownerBlock,
  quoteTotal,
  type QuoteDocumentData,
} from '@/lib/quote-document'

/** Self-contained print styles — hex only (html2canvas cannot parse lab()/oklch). */
const PRINT_CSS = `
#quote-print-root {
  box-sizing: border-box;
  position: relative;
  margin: 0 auto;
  max-width: 210mm;
  padding: 14mm 14mm 16mm;
  background: #ffffff;
  color: #18181b;
  font-family: "PingFang HK", "Noto Sans TC", "Microsoft JhengHei", sans-serif;
  font-size: 12px;
  line-height: 1.45;
}
#quote-print-root *,
#quote-print-root *::before,
#quote-print-root *::after {
  box-sizing: border-box;
}
#quote-print-root .qp-watermark {
  position: absolute;
  left: 50%;
  top: 38%;
  width: 220px;
  transform: translateX(-50%);
  opacity: 0.07;
  pointer-events: none;
}
#quote-print-root .qp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 14px;
  border-bottom: 1px solid #e4e4e7;
}
#quote-print-root .qp-brand {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
}
#quote-print-root .qp-logo {
  display: block;
  height: 56px;
  width: auto;
  max-width: 160px;
  object-fit: contain;
}
#quote-print-root .qp-company-name {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #09090b;
}
#quote-print-root .qp-tagline {
  margin-top: 2px;
  font-size: 12px;
  color: #71717a;
}
#quote-print-root .qp-company-meta {
  margin-top: 6px;
  font-size: 11px;
  line-height: 1.5;
  color: #52525b;
}
#quote-print-root .qp-doc-title {
  text-align: right;
  flex-shrink: 0;
}
#quote-print-root .qp-doc-title strong {
  display: block;
  font-size: 22px;
  font-weight: 700;
}
#quote-print-root .qp-doc-title span {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: #71717a;
}
#quote-print-root .qp-meta {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  margin-top: 16px;
  font-size: 12px;
}
#quote-print-root .qp-label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #71717a;
}
#quote-print-root .qp-value {
  margin-top: 3px;
  font-weight: 600;
  color: #18181b;
}
#quote-print-root .qp-parties {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px;
  margin-top: 18px;
}
#quote-print-root .qp-pre {
  margin: 6px 0 0;
  white-space: pre-wrap;
  font-family: inherit;
  font-size: 12px;
  line-height: 1.55;
  color: #27272a;
}
#quote-print-root .qp-table-wrap {
  margin-top: 18px;
  border: 1px solid #e4e4e7;
  overflow: hidden;
}
#quote-print-root table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}
#quote-print-root .qp-lines thead th {
  background: #18181b;
  color: #ffffff;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 8px 10px;
}
#quote-print-root .qp-lines tbody td {
  padding: 8px 10px;
  border-top: 1px solid #f4f4f5;
  font-size: 12px;
  vertical-align: top;
}
#quote-print-root .qp-total {
  border-top: 1px solid #e4e4e7;
  background: #fafafa;
  padding: 10px;
  text-align: right;
  font-size: 13px;
  font-weight: 700;
}
#quote-print-root .qp-section {
  margin-top: 16px;
  break-inside: avoid;
  page-break-inside: avoid;
}
#quote-print-root .qp-pay table th,
#quote-print-root .qp-pay table td {
  padding: 7px 0;
  border-bottom: 1px solid #f4f4f5;
  font-size: 12px;
}
#quote-print-root .qp-pay table th {
  font-size: 10px;
  font-weight: 600;
  color: #71717a;
  border-bottom: 1px solid #e4e4e7;
}
#quote-print-root .qp-terms-title {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #71717a;
}
#quote-print-root .qp-terms-body {
  margin: 6px 0 0;
  white-space: pre-wrap;
  font-size: 10px;
  line-height: 1.5;
  color: #52525b;
}
#quote-print-root .qp-footer {
  margin-top: 28px;
  padding-top: 10px;
  border-top: 1px solid #e4e4e7;
  text-align: center;
  font-size: 10px;
  color: #71717a;
}
@media print {
  #quote-print-root {
    max-width: none;
    padding: 0;
    box-shadow: none;
  }
}
`

export default function QuotePrintDocument({ data }: { data: QuoteDocumentData }) {
  const total = quoteTotal(data.lines)
  const company = data.company
  const companyName =
    company?.companyName?.trim() ||
    company?.footerText?.trim() ||
    ''

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <article id="quote-print-root">
        {company?.watermarkDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="qp-watermark" src={company.watermarkDataUrl} alt="" />
        ) : null}

        <div className="qp-head">
          <div className="qp-brand">
            {company?.logoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="qp-logo" src={company.logoDataUrl} alt={companyName || 'logo'} />
            ) : null}
            <div>
              <div className="qp-company-name">{companyName || '報價單'}</div>
              {company?.tagline ? <div className="qp-tagline">{company.tagline}</div> : null}
              <div className="qp-company-meta">
                {company?.address ? <div>{company.address}</div> : null}
                <div>{[company?.phone, company?.email].filter(Boolean).join(' · ')}</div>
                {company?.website ? <div>{company.website}</div> : null}
              </div>
            </div>
          </div>
          <div className="qp-doc-title">
            <strong>報價單</strong>
            <span>QUOTATION</span>
          </div>
        </div>

        <div className="qp-meta">
          <div>
            <div className="qp-label">編號</div>
            <div className="qp-value">{data.quote.number}</div>
            <div className="qp-label" style={{ marginTop: 10 }}>
              日期
            </div>
            <div className="qp-value">{formatDocDate(data.quote.createdAt)}</div>
          </div>
          <div>
            <div className="qp-label">標題</div>
            <div className="qp-value">{data.quote.title}</div>
          </div>
        </div>

        <div className="qp-parties">
          <div>
            <div className="qp-label">客戶資料</div>
            <pre className="qp-pre">{customerBlock(data.customer)}</pre>
          </div>
          <div>
            <div className="qp-label">本公司負責人</div>
            <pre className="qp-pre">{ownerBlock(data.owner, data.company)}</pre>
          </div>
        </div>

        <div className="qp-table-wrap qp-section">
          <table className="qp-lines">
            <thead>
              <tr>
                <th>說明</th>
                <th>數量</th>
                <th>單價</th>
                <th style={{ textAlign: 'right' }}>小計</th>
              </tr>
            </thead>
            <tbody>
              {data.lines.map((line, i) => (
                <tr key={i}>
                  <td>{line.description}</td>
                  <td>{line.quantity}</td>
                  <td>{formatHkd(line.unitPrice)}</td>
                  <td style={{ textAlign: 'right' }}>{formatHkd(line.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="qp-total">合計 {formatHkd(total)}</div>
        </div>

        {data.quote.notes ? (
          <div className="qp-section">
            <div className="qp-label">備註</div>
            <p className="qp-pre" style={{ marginTop: 6 }}>
              {data.quote.notes}
            </p>
          </div>
        ) : null}

        {data.installments.length > 0 ? (
          <div className="qp-section qp-pay">
            <div className="qp-label">付款期數</div>
            <table style={{ marginTop: 6 }}>
              <thead>
                <tr>
                  <th>期數</th>
                  <th>比例</th>
                  <th style={{ textAlign: 'right' }}>金額</th>
                </tr>
              </thead>
              <tbody>
                {data.installments.map((item, i) => (
                  <tr key={i}>
                    <td>{item.label}</td>
                    <td>{item.percent}%</td>
                    <td style={{ textAlign: 'right' }}>{formatHkd(item.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {data.quote.terms ? (
          <div className="qp-section">
            <div className="qp-terms-title">條款及細則 Terms &amp; Conditions</div>
            <p className="qp-terms-body">{data.quote.terms}</p>
          </div>
        ) : null}

        {data.quote.paymentMethod || company?.bankInfo ? (
          <div className="qp-section">
            <div className="qp-label">付款方法</div>
            <p className="qp-pre" style={{ marginTop: 6 }}>
              {data.quote.paymentMethod || company?.bankInfo}
            </p>
          </div>
        ) : null}

        {company?.footerText || companyName ? (
          <div className="qp-footer">{company?.footerText || companyName}</div>
        ) : null}
      </article>
    </>
  )
}
