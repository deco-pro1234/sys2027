import DocumentSignatureArea from '@/components/doc/DocumentSignatureArea'
import {
  customerFields,
  formatDocDate,
  formatHkd,
  ownerFields,
  quoteTotal,
  splitTermsParagraphs,
  type QuoteDocumentData,
} from '@/lib/quote-document'

/** Self-contained print styles — hex only (html2canvas cannot parse lab()/oklch). */
const PRINT_CSS = `
#quote-print-root {
  box-sizing: border-box;
  position: relative;
  margin: 0 auto;
  width: 210mm;
  min-width: 210mm;
  max-width: 210mm;
  padding: 12mm 12mm 14mm;
  background: #ffffff;
  color: #18181b;
  font-family: "PingFang HK", "Noto Sans TC", "Microsoft JhengHei", sans-serif;
  font-size: 12px;
  line-height: 1.45;
  overflow: visible;
}
#quote-print-root *,
#quote-print-root *::before,
#quote-print-root *::after {
  box-sizing: border-box;
}
#quote-print-root .qp-watermark {
  position: absolute;
  left: 50%;
  top: 42%;
  width: 200px;
  transform: translateX(-50%);
  opacity: 0.06;
  pointer-events: none;
  z-index: 0;
}
#quote-print-root .qp-head,
#quote-print-root .qp-meta,
#quote-print-root .qp-parties,
#quote-print-root .qp-table-wrap,
#quote-print-root .qp-block,
#quote-print-root .qp-footer {
  position: relative;
  z-index: 1;
}
#quote-print-root .qp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid #e4e4e7;
  break-inside: avoid;
  page-break-inside: avoid;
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
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #09090b;
}
#quote-print-root .qp-tagline {
  margin-top: 2px;
  font-size: 11px;
  font-weight: 400;
  color: #a1a1aa;
}
#quote-print-root .qp-doc-title span {
  color: #a1a1aa;
}
#quote-print-root .qp-company-meta {
  margin-top: 6px;
  font-size: 10px;
  line-height: 1.5;
  color: #52525b;
}
#quote-print-root .qp-doc-title {
  text-align: right;
  flex-shrink: 0;
}
#quote-print-root .qp-doc-title strong {
  display: block;
  font-size: 20px;
  font-weight: 700;
}
#quote-print-root .qp-doc-title span {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  color: #71717a;
}
#quote-print-root .qp-meta {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  margin-top: 14px;
  font-size: 12px;
  break-inside: avoid;
  page-break-inside: avoid;
}
#quote-print-root .qp-label {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: #71717a;
}
#quote-print-root .qp-value {
  margin-top: 2px;
  font-weight: 600;
  color: #18181b;
  word-break: break-word;
}
#quote-print-root .qp-parties {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-top: 16px;
  break-inside: avoid;
  page-break-inside: avoid;
}
#quote-print-root .qp-field {
  margin-top: 8px;
}
#quote-print-root .qp-field:first-of-type {
  margin-top: 6px;
}
#quote-print-root .qp-field-label {
  font-size: 9px;
  font-weight: 700;
  color: #a1a1aa;
}
#quote-print-root .qp-field-value {
  margin-top: 1px;
  font-size: 12px;
  line-height: 1.45;
  color: #27272a;
  white-space: pre-wrap;
  word-break: break-word;
}
#quote-print-root .qp-table-wrap {
  margin-top: 16px;
  border: 1px solid #e4e4e7;
  overflow: visible;
  break-inside: avoid;
  page-break-inside: avoid;
}
#quote-print-root table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}
#quote-print-root .qp-lines thead th {
  background: #18181b;
  color: #ffffff;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.02em;
  padding: 8px 8px;
}
#quote-print-root .qp-lines tbody td {
  padding: 8px;
  border-top: 1px solid #f4f4f5;
  font-size: 12px;
  vertical-align: top;
  word-break: break-word;
}
#quote-print-root .qp-lines tbody tr {
  break-inside: avoid;
  page-break-inside: avoid;
}
#quote-print-root .qp-total {
  border-top: 1px solid #e4e4e7;
  background: #fafafa;
  padding: 9px 10px;
  text-align: right;
  font-size: 12px;
  font-weight: 700;
}
#quote-print-root .qp-block {
  margin-top: 14px;
}
#quote-print-root .qp-keep {
  break-inside: avoid;
  page-break-inside: avoid;
}
#quote-print-root .qp-notes-box {
  margin-top: 6px;
  padding: 10px 12px;
  background: #f4f4f5;
  border: 1px solid #e4e4e7;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.55;
  color: #27272a;
  white-space: pre-wrap;
  word-break: break-word;
}
#quote-print-root .qp-notes-box.qp-notes-long {
  font-size: 11px;
  line-height: 1.5;
}
#quote-print-root .qp-pay table th,
#quote-print-root .qp-pay table td {
  padding: 6px 0;
  border-bottom: 1px solid #f4f4f5;
  font-size: 12px;
}
#quote-print-root .qp-pay table th {
  font-size: 9px;
  font-weight: 600;
  color: #71717a;
  border-bottom: 1px solid #e4e4e7;
}
#quote-print-root .qp-pay tbody tr {
  break-inside: avoid;
  page-break-inside: avoid;
}
#quote-print-root .qp-terms-title {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: #71717a;
}
#quote-print-root .qp-term-item {
  margin-top: 7px;
  font-size: 10px;
  line-height: 1.5;
  color: #52525b;
  white-space: pre-wrap;
  word-break: break-word;
  orphans: 3;
  widows: 3;
  break-inside: avoid;
  page-break-inside: avoid;
}
#quote-print-root .qp-footer {
  margin-top: 22px;
  padding-top: 10px;
  border-top: 1px solid #e4e4e7;
  text-align: center;
  font-size: 10px;
  color: #71717a;
  break-inside: avoid;
  page-break-inside: avoid;
}
#quote-print-root .qp-sign {
  display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 28px;
  break-inside: avoid; page-break-inside: avoid;
}
#quote-print-root .qp-sign-single { grid-template-columns: 1fr; max-width: 320px; margin-left: auto; }
#quote-print-root .qp-sign-box {
  border: 1px solid #e4e4e7; border-radius: 8px; padding: 10px 12px 12px; min-height: 110px;
}
#quote-print-root .qp-sign-lbl {
  font-size: 9px; font-weight: 700; letter-spacing: 0.03em; color: #71717a;
}
#quote-print-root .qp-sign-space { min-height: 56px; margin-top: 8px; }
#quote-print-root .qp-sign-stamp {
  display: block; margin-top: 8px; max-height: 72px; max-width: 160px; width: auto; object-fit: contain;
}
#quote-print-root .qp-sign-line {
  margin-top: 10px; padding-top: 8px; border-top: 1px solid #d4d4d8; font-size: 10px; color: #52525b;
}
@media print {
  #quote-print-root {
    width: 100%;
    min-width: 0;
    max-width: none;
    padding: 0;
    box-shadow: none;
  }
  #quote-print-root .qp-watermark {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
}
`

function FieldList({ fields }: { fields: Array<{ label: string; value: string }> }) {
  return (
    <>
      {fields.map((field) => (
        <div key={field.label} className="qp-field">
          <div className="qp-field-label">{field.label}</div>
          <div className="qp-field-value">{field.value}</div>
        </div>
      ))}
    </>
  )
}

export default function QuotePrintDocument({
  data,
  docKind = 'quotation',
  includeCompanySignature = false,
}: {
  data: QuoteDocumentData
  /** quotation = 報價單；order = 正式訂單（客戶簽回＋本公司） */
  docKind?: 'quotation' | 'order'
  includeCompanySignature?: boolean
}) {
  const total = quoteTotal(data.lines)
  const company = data.company
  const companyName =
    company?.companyName?.trim() || company?.footerText?.trim() || ''
  const termItems = data.quote.terms ? splitTermsParagraphs(data.quote.terms) : []
  const isOrder = docKind === 'order'
  const titleZh = isOrder ? '正式訂單' : '報價單'
  const titleEn = isOrder ? 'FORMAL ORDER' : 'QUOTATION'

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
              <div className="qp-company-name">{companyName || titleZh}</div>
              <div className="qp-tagline">
                {company?.tagline || '正式文件 Formal document'}
              </div>
              <div className="qp-company-meta">
                {company?.address ? <div>{company.address}</div> : null}
                <div>{[company?.phone, company?.email].filter(Boolean).join(' · ')}</div>
                {company?.website ? <div>{company.website}</div> : null}
              </div>
            </div>
          </div>
          <div className="qp-doc-title">
            <strong>{titleZh}</strong>
            <span>{titleEn}</span>
          </div>
        </div>

        <div className="qp-meta">
          <div>
            <div className="qp-label">編號 No.</div>
            <div className="qp-value">{data.quote.number}</div>
            <div className="qp-label" style={{ marginTop: 10 }}>
              日期 Date
            </div>
            <div className="qp-value">{formatDocDate(data.quote.createdAt)}</div>
          </div>
          <div>
            <div className="qp-label">項目名稱 Project</div>
            <div className="qp-value">{data.quote.title}</div>
          </div>
        </div>

        <div className="qp-parties">
          <div>
            <div className="qp-label">客戶資料 Customer</div>
            <FieldList fields={customerFields(data.customer)} />
          </div>
          <div>
            <div className="qp-label">負責人 Person-in-charge</div>
            <FieldList fields={ownerFields(data.owner, data.company)} />
          </div>
        </div>

        {data.quote.workDate || data.quote.location ? (
          <div className="qp-block qp-keep" style={{ marginTop: 12 }}>
            <div className="qp-label">施工日期／地點 Work date / Location</div>
            <div className="qp-value" style={{ marginTop: 4 }}>
              {[
                data.quote.workDate ? `施工 ${formatDocDate(data.quote.workDate)}` : null,
                data.quote.location ? `地點 ${data.quote.location}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
        ) : null}

        <div className="qp-table-wrap">
          <table className="qp-lines">
            <thead>
              <tr>
                <th>項目／事項 Item / Description</th>
                <th>數量 Qty</th>
                <th>單價 Unit Price</th>
                <th style={{ textAlign: 'right' }}>小計 Amount</th>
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
          <div className="qp-total">合計 Total {formatHkd(total)}</div>
        </div>

        {data.quote.notes ? (
          <div className="qp-block qp-keep">
            <div className="qp-label">備註／項目詳情 Remarks / Project Details</div>
            <div
              className={`qp-notes-box${data.quote.notes.length > 180 ? ' qp-notes-long' : ''}`}
            >
              {data.quote.notes}
            </div>
          </div>
        ) : null}

        {data.installments.length > 0 ? (
          <div className="qp-block qp-keep qp-pay">
            <div className="qp-label">付款期數 Payment Schedule</div>
            <table style={{ marginTop: 6 }}>
              <thead>
                <tr>
                  <th>期數 Stage</th>
                  <th>比例 %</th>
                  <th style={{ textAlign: 'right' }}>金額 Amount</th>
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

        {termItems.length > 0 ? (
          <div className="qp-block">
            <div className="qp-terms-title">條款及細則 Terms &amp; Conditions</div>
            {termItems.map((item, i) => (
              <div key={i} className="qp-term-item">
                {item}
              </div>
            ))}
          </div>
        ) : null}

        {data.quote.paymentMethod || company?.bankInfo ? (
          <div className="qp-block qp-keep">
            <div className="qp-label">付款方法 Payment Method</div>
            <div className="qp-field-value" style={{ marginTop: 6 }}>
              {data.quote.paymentMethod || company?.bankInfo}
            </div>
          </div>
        ) : null}

        <DocumentSignatureArea
          layout="dual"
          company={company}
          includeCompanySignature={includeCompanySignature}
          classPrefix="qp"
          customerBoxLabel={
            isOrder
              ? '客戶簽回 Customer acknowledgement'
              : '客戶簽回（可選）Customer acknowledgement'
          }
          companyBoxLabel="本公司蓋印／簽名 Company chop / signature"
        />

        {company?.footerText || companyName ? (
          <div className="qp-footer">{company?.footerText || companyName}</div>
        ) : null}
      </article>
    </>
  )
}
