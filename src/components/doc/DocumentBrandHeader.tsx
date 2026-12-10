import {
  companyDisplayName,
  companyMetaLine,
  type DocCompanyBrand,
} from '@/lib/doc-brand'

/** Shared formal header: logo + company name + light title + document title. */
export default function DocumentBrandHeader({
  company,
  titleZh,
  titleEn,
  classPrefix = 'doc',
}: {
  company: DocCompanyBrand | null | undefined
  titleZh: string
  titleEn?: string
  /** CSS class prefix matching the document stylesheet (e.g. qp, co, pn) */
  classPrefix?: string
}) {
  const name = companyDisplayName(company)
  const meta = companyMetaLine(company)
  const p = classPrefix

  return (
    <div className={`${p}-head`}>
      <div className={`${p}-brand`}>
        {company?.logoDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className={`${p}-logo`}
            src={company.logoDataUrl}
            alt={name}
          />
        ) : null}
        <div>
          <div className={`${p}-company-name`}>{name}</div>
          {company?.tagline ? (
            <div className={`${p}-tagline`}>{company.tagline}</div>
          ) : (
            <div className={`${p}-tagline`}>正式文件 Formal document</div>
          )}
          {meta ? <div className={`${p}-company-meta`}>{meta}</div> : null}
        </div>
      </div>
      <div className={`${p}-doc-title`}>
        <strong>{titleZh}</strong>
        {titleEn ? <span>{titleEn}</span> : null}
      </div>
    </div>
  )
}
