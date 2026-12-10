import DocumentSignatureArea from '@/components/doc/DocumentSignatureArea'
import type { OfficialReceiptData } from '@/lib/official-receipt'
import { companyDisplayName } from '@/lib/doc-brand'

const CSS = `
#official-receipt-print-root {
  box-sizing: border-box;
  margin: 0 auto;
  width: 210mm;
  min-width: 210mm;
  max-width: 210mm;
  padding: 14mm 14mm 16mm;
  background: #ffffff;
  color: #18181b;
  font-family: "PingFang HK", "Noto Sans TC", "Microsoft JhengHei", sans-serif;
  font-size: 12px;
  line-height: 1.45;
}
#official-receipt-print-root * { box-sizing: border-box; }
#official-receipt-print-root .or-head {
  display: flex; justify-content: space-between; gap: 16px; align-items: flex-start;
  padding-bottom: 12px; border-bottom: 1px solid #e4e4e7;
}
#official-receipt-print-root .or-brand { display: flex; gap: 12px; min-width: 0; }
#official-receipt-print-root .or-logo {
  height: 52px; width: auto; max-width: 140px; object-fit: contain;
}
#official-receipt-print-root .or-company-name {
  font-size: 16px; font-weight: 700; color: #09090b;
}
#official-receipt-print-root .or-tagline {
  margin-top: 2px; font-size: 11px; font-weight: 400; color: #a1a1aa;
}
#official-receipt-print-root .or-company-meta {
  margin-top: 6px; font-size: 10px; color: #52525b; line-height: 1.5;
}
#official-receipt-print-root .or-doc-title { text-align: right; flex-shrink: 0; }
#official-receipt-print-root .or-doc-title strong {
  display: block; font-size: 18px; font-weight: 700;
}
#official-receipt-print-root .or-doc-title span {
  display: block; margin-top: 2px; font-size: 11px; color: #a1a1aa;
}
#official-receipt-print-root .or-box {
  margin-top: 16px; border: 1px solid #e4e4e7; border-radius: 8px; padding: 12px 14px;
}
#official-receipt-print-root .or-label {
  font-size: 9px; font-weight: 700; letter-spacing: 0.03em; color: #71717a;
}
#official-receipt-print-root .or-value {
  margin-top: 2px; font-size: 13px; font-weight: 600;
}
#official-receipt-print-root .or-amount {
  margin-top: 14px; font-size: 22px; font-weight: 800; text-align: right;
}
#official-receipt-print-root .or-sign {
  display: grid; grid-template-columns: 1fr; max-width: 320px; margin-left: auto;
  gap: 18px; margin-top: 28px;
}
#official-receipt-print-root .or-sign-box {
  border: 1px solid #e4e4e7; border-radius: 8px; padding: 10px 12px 12px; min-height: 110px;
}
#official-receipt-print-root .or-sign-lbl {
  font-size: 9px; font-weight: 700; letter-spacing: 0.03em; color: #71717a;
}
#official-receipt-print-root .or-sign-space { min-height: 56px; margin-top: 8px; }
#official-receipt-print-root .or-sign-stamp {
  display: block; margin-top: 8px; max-height: 72px; max-width: 160px; object-fit: contain;
}
#official-receipt-print-root .or-sign-line {
  margin-top: 10px; padding-top: 8px; border-top: 1px solid #d4d4d8; font-size: 10px; color: #52525b;
}
#official-receipt-print-root .or-sign-single { max-width: 320px; margin-left: auto; }
#official-receipt-print-root .or-footer {
  margin-top: 22px; padding-top: 10px; border-top: 1px solid #e4e4e7;
  text-align: center; font-size: 10px; color: #71717a;
}
@media print {
  #official-receipt-print-root { width: 100%; min-width: 0; max-width: none; padding: 0; }
}
`

export default function OfficialReceiptDocument({
  data,
  includeCompanySignature = false,
}: {
  data: OfficialReceiptData
  includeCompanySignature?: boolean
}) {
  const name = companyDisplayName(data.company)
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <article id="official-receipt-print-root">
        <div className="or-head">
          <div className="or-brand">
            {data.company?.logoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="or-logo" src={data.company.logoDataUrl} alt={name} />
            ) : null}
            <div>
              <div className="or-company-name">{name}</div>
              <div className="or-tagline">
                {data.company?.tagline || '正式文件 Formal document'}
              </div>
              <div className="or-company-meta">
                {[
                  data.company?.address,
                  data.company?.phone,
                  data.company?.email,
                  data.company?.website,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
          </div>
          <div className="or-doc-title">
            <strong>正式收據</strong>
            <span>OFFICIAL RECEIPT</span>
          </div>
        </div>

        <div className="or-box">
          <div className="or-label">收據編號 Receipt No.</div>
          <div className="or-value">{data.receiptNumber}</div>
          <div className="or-label" style={{ marginTop: 10 }}>
            收款日期 Received
          </div>
          <div className="or-value">{data.paidAtLabel}</div>
          <div className="or-label" style={{ marginTop: 10 }}>
            付款方 Received from
          </div>
          <div className="or-value">{data.customerName}</div>
          {data.project ? (
            <>
              <div className="or-label" style={{ marginTop: 10 }}>
                項目 Project
              </div>
              <div className="or-value">
                {data.project.code} · {data.project.title}
              </div>
            </>
          ) : null}
          {data.receivableLabel ? (
            <>
              <div className="or-label" style={{ marginTop: 10 }}>
                對應期數 Against
              </div>
              <div className="or-value">{data.receivableLabel}</div>
            </>
          ) : null}
          {data.method ? (
            <>
              <div className="or-label" style={{ marginTop: 10 }}>
                付款方法 Method
              </div>
              <div className="or-value">{data.method}</div>
            </>
          ) : null}
          {data.note ? (
            <>
              <div className="or-label" style={{ marginTop: 10 }}>
                備註 Note
              </div>
              <div className="or-value" style={{ fontWeight: 400 }}>
                {data.note}
              </div>
            </>
          ) : null}
          <div className="or-amount">{data.amountLabel}</div>
        </div>

        <DocumentSignatureArea
          layout="company"
          company={data.company}
          includeCompanySignature={includeCompanySignature}
          classPrefix="or"
        />

        <div className="or-footer">
          {data.company?.footerText ||
            `${name} · 正式收據 ${data.receiptNumber}${
              data.recordedByName ? ` · 經手 ${data.recordedByName}` : ''
            }`}
        </div>
      </article>
    </>
  )
}
