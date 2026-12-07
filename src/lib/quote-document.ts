import { formatHkd, roundMoney } from './money'

export type QuoteDocumentData = {
  quote: {
    number: string
    title: string
    status: string
    notes: string | null
    terms: string | null
    paymentMethod: string | null
    createdAt: Date | string
    validUntil: Date | string | null
  }
  lines: Array<{
    description: string
    quantity: number
    unitPrice: number
    amount: number
  }>
  installments: Array<{
    label: string
    percent: number
    amount: number
  }>
  customer: {
    name: string
    companyName: string | null
    title: string | null
    phone: string | null
    email: string | null
    address: string | null
    taxId: string | null
  } | null
  company: {
    companyName: string
    tagline: string | null
    address: string | null
    phone: string | null
    email: string | null
    website: string | null
    bankInfo: string | null
    logoDataUrl: string | null
    watermarkDataUrl: string | null
    footerText: string | null
  } | null
}

export function quoteTotal(lines: QuoteDocumentData['lines']) {
  return roundMoney(lines.reduce((sum, line) => sum + line.amount, 0))
}

export function formatDocDate(value: Date | string | null | undefined) {
  if (!value) return '—'
  const d = typeof value === 'string' ? new Date(value) : value
  return d.toLocaleDateString('zh-HK', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}

export function customerBlock(customer: QuoteDocumentData['customer']) {
  if (!customer) return '（未指定客戶）'
  const parts = [
    customer.companyName,
    [customer.name, customer.title].filter(Boolean).join(' · '),
    customer.phone,
    customer.email,
    customer.address,
    customer.taxId ? `商業登記／稅號：${customer.taxId}` : null,
  ].filter(Boolean)
  return parts.join('\n')
}

export { formatHkd }
