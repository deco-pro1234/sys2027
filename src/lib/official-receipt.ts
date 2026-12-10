import { formatHkd } from '@/lib/money'
import { formatHkDate } from '@/lib/working-days'
import type { DocCompanyBrand } from '@/lib/doc-brand'

export type OfficialReceiptData = {
  receiptNumber: string
  paidAtLabel: string
  amount: number
  amountLabel: string
  method: string | null
  note: string | null
  project: { code: string; title: string } | null
  receivableLabel: string | null
  customerName: string
  company: DocCompanyBrand | null
  recordedByName: string | null
}

export function buildOfficialReceiptData(opts: {
  payment: {
    id: string
    amount: number
    paidAt: Date
    method: string | null
    note: string | null
  }
  receivable: { label: string } | null
  project: { code: string; title: string } | null
  customer: { name: string; companyName: string | null } | null
  company: DocCompanyBrand | null
  recordedByName: string | null
}): OfficialReceiptData {
  const customerName =
    opts.customer?.companyName || opts.customer?.name || '—'
  const short = opts.payment.id.replace(/-/g, '').slice(0, 8).toUpperCase()
  return {
    receiptNumber: `R-${formatHkDate(opts.payment.paidAt).replace(/\//g, '')}-${short}`,
    paidAtLabel: formatHkDate(opts.payment.paidAt),
    amount: opts.payment.amount,
    amountLabel: formatHkd(opts.payment.amount),
    method: opts.payment.method,
    note: opts.payment.note,
    project: opts.project,
    receivableLabel: opts.receivable?.label || null,
    customerName,
    company: opts.company,
    recordedByName: opts.recordedByName,
  }
}
