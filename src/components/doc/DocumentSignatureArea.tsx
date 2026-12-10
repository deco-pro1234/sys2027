import type { DocCompanyBrand } from '@/lib/doc-brand'
import { companyDisplayName } from '@/lib/doc-brand'

export type SignatureLayout = 'dual' | 'company'

/**
 * Reserved stamp/signature blocks.
 * dual = customer + company (quotes / formal orders)
 * company = company only (payment notice / receipt / change-order company side)
 */
export default function DocumentSignatureArea({
  layout = 'dual',
  company,
  includeCompanySignature = false,
  classPrefix = 'doc',
  companyBoxLabel = '本公司蓋印／簽名 Company chop / signature',
  customerBoxLabel = '客戶簽回 Customer acknowledgement',
}: {
  layout?: SignatureLayout
  company: DocCompanyBrand | null | undefined
  includeCompanySignature?: boolean
  classPrefix?: string
  companyBoxLabel?: string
  customerBoxLabel?: string
}) {
  const p = classPrefix
  const stamp =
    includeCompanySignature && company?.signatureDataUrl
      ? company.signatureDataUrl
      : null
  const name = companyDisplayName(company)

  return (
    <div className={`${p}-sign${layout === 'company' ? ` ${p}-sign-single` : ''}`}>
      {layout === 'dual' ? (
        <div className={`${p}-sign-box`}>
          <div className={`${p}-sign-lbl`}>{customerBoxLabel}</div>
          <div className={`${p}-sign-space`} />
          <div className={`${p}-sign-line`}>簽署／公司蓋章 · 日期 Date</div>
        </div>
      ) : null}
      <div className={`${p}-sign-box`}>
        <div className={`${p}-sign-lbl`}>{companyBoxLabel}</div>
        {stamp ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={`${p}-sign-stamp`} src={stamp} alt={`${name} 簽名`} />
        ) : (
          <div className={`${p}-sign-space`} />
        )}
        <div className={`${p}-sign-line`}>
          {stamp ? `${name}` : '簽署／公司蓋章 · 日期 Date'}
        </div>
      </div>
    </div>
  )
}
