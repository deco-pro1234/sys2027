import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { updateQuote } from '@/app/actions/quotes'
import QuoteForm from '@/components/QuoteForm'

export const dynamic = 'force-dynamic'

export default async function EditQuotePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')

  const { id } = await params
  const quote = await prisma.quote.findUnique({
    where: { id },
    include: {
      lines: { orderBy: { sortOrder: 'asc' } },
      customer: true,
    },
  })
  if (!quote) notFound()
  if (quote.status !== 'DRAFT' && quote.status !== 'SENT') {
    redirect(`/quotes/${id}`)
  }

  const customers = await prisma.customer.findMany({
    orderBy: { name: 'asc' },
    select: { id: true, name: true, phone: true },
  })

  async function save(formData: FormData) {
    'use server'
    await updateQuote(id, formData)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900">編輯報價 {quote.number}</h1>
          <p className="mt-1 text-sm text-zinc-500">{quote.title}</p>
        </div>
        <Link href={`/quotes/${id}`} className="text-sm font-medium text-zinc-600">
          取消
        </Link>
      </div>
      <QuoteForm
        action={save}
        submitLabel="儲存變更"
        customers={customers}
        initial={{
          title: quote.title,
          notes: quote.notes,
          customerId: quote.customerId,
          customerName: quote.customer?.name || '',
          customerPhone: quote.customer?.phone || '',
          lines: quote.lines.map((line) => ({
            description: line.description,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
          })),
        }}
      />
    </div>
  )
}
