import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { buildQuotePdf } from '@/lib/quote-pdf'
import type { QuoteDocumentData } from '@/lib/quote-document'

export const dynamic = 'force-dynamic'

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession().catch(() => null)
  if (!session) return new NextResponse('UNAUTHORIZED', { status: 401 })
  if (!can(session, 'manageQuotes') && !can(session, 'viewFinance')) {
    return new NextResponse('FORBIDDEN', { status: 403 })
  }

  const { id } = await params
  const quote = await prisma.quote.findUnique({
    where: { id },
    include: {
      lines: { orderBy: { sortOrder: 'asc' } },
      installments: { orderBy: { sortOrder: 'asc' } },
      customer: true,
    },
  })
  if (!quote) return new NextResponse('NOT FOUND', { status: 404 })

  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })

  const data: QuoteDocumentData = {
    quote: {
      number: quote.number,
      title: quote.title,
      status: quote.status,
      notes: quote.notes,
      terms: quote.terms,
      paymentMethod: quote.paymentMethod,
      createdAt: quote.createdAt,
      validUntil: quote.validUntil,
    },
    lines: quote.lines,
    installments: quote.installments,
    customer: quote.customer,
    company,
  }

  const bytes = await buildQuotePdf(data)
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${quote.number}.pdf"`,
    },
  })
}
