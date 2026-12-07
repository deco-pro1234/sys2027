import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { createQuote } from '@/app/actions/quotes'
import QuoteForm from '@/components/QuoteForm'

export const dynamic = 'force-dynamic'

export default async function NewQuotePage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')

  let customers: Array<{ id: string; name: string; phone: string | null }> = []
  try {
    customers = await prisma.customer.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, phone: true },
    })
  } catch {
    customers = []
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900">新增報價</h1>
          <p className="mt-1 text-sm text-zinc-500">Phase 1：獨立報價，確認後可轉訂單與項目。</p>
        </div>
        <Link href="/quotes" className="text-sm font-medium text-zinc-600 hover:text-zinc-900">
          返回列表
        </Link>
      </div>
      <QuoteForm action={createQuote} submitLabel="建立報價" customers={customers} />
    </div>
  )
}
