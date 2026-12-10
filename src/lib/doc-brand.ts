/** Shared company branding for printable / PDF documents. */
export type DocCompanyBrand = {
  companyName: string
  tagline?: string | null
  address?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  logoDataUrl?: string | null
  watermarkDataUrl?: string | null
  signatureDataUrl?: string | null
  footerText?: string | null
  bankInfo?: string | null
}

export function companyDisplayName(company: DocCompanyBrand | null | undefined) {
  const name = company?.companyName?.trim()
  if (name) return name
  const footer = company?.footerText?.trim()
  if (footer) return footer
  return '本公司'
}

export function companyMetaLine(company: DocCompanyBrand | null | undefined) {
  if (!company) return ''
  return [company.address, company.phone, company.email, company.website]
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(' · ')
}
