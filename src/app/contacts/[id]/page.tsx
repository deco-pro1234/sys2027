import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { deleteContact, updateContact } from '@/app/actions/contacts'
import ContactForm from '@/components/ContactForm'

export const dynamic = 'force-dynamic'

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'manageContacts')) redirect('/')

  const { id } = await params
  const contact = await prisma.customer.findUnique({
    where: { id },
    include: {
      quotes: { orderBy: { createdAt: 'desc' }, take: 10, select: { id: true, number: true, title: true } },
    },
  })
  if (!contact) notFound()

  async function save(formData: FormData) {
    'use server'
    await updateContact(id, formData)
  }

  async function remove() {
    'use server'
    await deleteContact(id)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900">{contact.name}</h1>
          <p className="mt-1 text-sm text-zinc-500">{contact.companyName || '個人聯絡人'}</p>
        </div>
        <Link href="/contacts" className="text-sm font-medium text-zinc-600">
          列表
        </Link>
      </div>

      <ContactForm
        action={save}
        submitLabel="儲存變更"
        initial={{
          name: contact.name,
          companyName: contact.companyName,
          title: contact.title,
          phone: contact.phone,
          email: contact.email,
          address: contact.address,
          taxId: contact.taxId,
          note: contact.note,
        }}
      />

      {contact.quotes.length > 0 ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-zinc-900">相關報價</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {contact.quotes.map((q) => (
              <li key={q.id}>
                <Link href={`/quotes/${q.id}`} className="font-medium text-zinc-800 underline">
                  {q.number} · {q.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <form action={remove}>
        <button type="submit" className="text-sm font-semibold text-red-600">
          刪除此聯絡人
        </button>
      </form>
    </div>
  )
}
