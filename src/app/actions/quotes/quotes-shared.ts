import { ReceivableKind } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { parseHkDateInput } from '@/lib/hk-date-input'
import type { InstallmentInput } from '@/lib/installments'

export const QUOTE_STATUS_ZH: Record<string, string> = {
  DRAFT: '草稿',
  SENT: '已送出',
  ACCEPTED: '已接受',
  REJECTED: '已拒絕',
  VOID: '已作廢',
}

export type QuoteLineInput = {
  description: string
  quantity: number
  unitPrice: number
}

export function parseQuoteWorkDate(raw: FormDataEntryValue | null): Date | null {
  const s = String(raw || '').trim()
  if (!s) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return parseHkDateInput(s)
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

export function parseLines(raw: FormDataEntryValue | null): QuoteLineInput[] {
  if (!raw || typeof raw !== 'string') return []
  try {
    const parsed = JSON.parse(raw) as Array<Partial<QuoteLineInput>>
    return parsed
      .map((line) => ({
        description: String(line.description || '').trim(),
        quantity: Number(line.quantity) || 0,
        unitPrice: Number(line.unitPrice) || 0,
      }))
      .filter((line) => line.description && line.quantity > 0)
  } catch {
    return []
  }
}

export function parseInstallments(raw: FormDataEntryValue | null): InstallmentInput[] {
  if (!raw || typeof raw !== 'string') return []
  try {
    const parsed = JSON.parse(raw) as InstallmentInput[]
    return parsed.map((item) => ({
      label: String(item.label || '').trim(),
      percent: Number(item.percent) || 0,
      amount: item.amount != null ? Number(item.amount) : undefined,
    }))
  } catch {
    return []
  }
}

export async function ensureCustomer(opts: {
  customerId?: string
  customerName?: string
  customerPhone?: string
  customerCompany?: string
}) {
  if (opts.customerId) {
    const existing = await prisma.customer.findUnique({ where: { id: opts.customerId } })
    if (existing) return existing.id
  }
  const name = opts.customerName?.trim()
  if (!name) return null
  const created = await prisma.customer.create({
    data: {
      name,
      phone: opts.customerPhone?.trim() || null,
      companyName: opts.customerCompany?.trim() || null,
    },
  })
  return created.id
}

export function receivableKindFromLabel(label: string, index: number, total: number): ReceivableKind {
  const lower = label.toLowerCase()
  if (label.includes('訂金') || lower.includes('deposit')) return 'DEPOSIT'
  if (label.includes('尾') || label.includes('完工') || lower.includes('final')) return 'FINAL'
  if (index === 0) return 'DEPOSIT'
  if (index === total - 1) return 'FINAL'
  return 'PROGRESS'
}
