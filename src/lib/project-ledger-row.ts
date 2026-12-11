import type { ProjectLedgerRow } from '@/components/ProjectLedgerSection'
import { formatHkDate } from '@/lib/working-days'

type LedgerAttachment = {
  id: string
  fileUrl: string
  fileName: string | null
  sourceName: string | null
  size: number | null
}

type LedgerStatusUpdate = {
  id: string
  body: string
  createdAt: Date
  author: { name: string }
}

/** Map a Prisma ledger entry (+ attachments / statusUpdates) into ProjectLedgerSection row shape. */
export function mapProjectLedgerRow(e: {
  id: string
  type: 'INCOME' | 'EXPENSE'
  date: Date
  amount: number
  currency?: string | null
  fxRate?: number | null
  category: string | null
  content: string | null
  note: string | null
  paymentMethod: string | null
  fundPool?: string | null
  isPayable: boolean
  payablePaidAt: Date | null
  voidedAt: Date | null
  voidReason: string | null
  attachments: LedgerAttachment[]
  statusUpdates: LedgerStatusUpdate[]
}): ProjectLedgerRow {
  return {
    id: e.id,
    type: e.type,
    dateLabel: formatHkDate(e.date),
    amount: e.amount,
    currency: e.currency || 'HKD',
    fxRate: e.fxRate ?? null,
    category: e.category,
    content: e.content,
    note: e.note,
    paymentMethod: e.paymentMethod,
    fundPool: e.fundPool ?? null,
    isPayable: e.isPayable,
    payablePaidAtLabel: e.payablePaidAt ? formatHkDate(e.payablePaidAt) : null,
    voidedAtLabel: e.voidedAt ? formatHkDate(e.voidedAt) : null,
    voidReason: e.voidReason,
    attachments: e.attachments.map((a) => ({
      id: a.id,
      fileUrl: a.fileUrl,
      fileName: a.fileName,
      sourceName: a.sourceName,
      size: a.size,
    })),
    updates: e.statusUpdates.map((u) => ({
      id: u.id,
      body: u.body,
      createdAtLabel: u.createdAt.toLocaleString('zh-HK', { timeZone: 'Asia/Hong_Kong' }),
      authorName: u.author.name,
    })),
  }
}
