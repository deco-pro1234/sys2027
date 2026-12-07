import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import {
  createTemplate,
  deleteTemplate,
  setDefaultTemplate,
  updateTemplate,
} from '@/app/actions/templates'

export const dynamic = 'force-dynamic'

export default async function TemplatesPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'manageTemplates')) redirect('/')

  const templates = await prisma.quoteTemplate.findMany({ orderBy: { updatedAt: 'desc' } })

  async function createAction(formData: FormData) {
    'use server'
    await createTemplate(formData)
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">報價模版</h1>
        <p className="mt-1 text-sm text-zinc-500">預設條款細則與付款方法，建立報價時可一鍵套用。</p>
      </div>

      <form action={createAction} className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold">新增模版</h2>
        <input
          name="name"
          required
          placeholder="模版名稱"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
        />
        <textarea
          name="terms"
          rows={4}
          placeholder="條款細則"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
        />
        <textarea
          name="paymentMethod"
          rows={3}
          placeholder="付款方法"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
        />
        <textarea
          name="notes"
          rows={2}
          placeholder="內部備註（可選）"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
        />
        <label className="flex items-center gap-2 text-sm text-zinc-700">
          <input type="checkbox" name="isDefault" /> 設為預設
        </label>
        <button type="submit" className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white sm:w-auto">
          建立模版
        </button>
      </form>

      <ul className="space-y-4">
        {templates.map((t) => (
          <li key={t.id} className="rounded-2xl border border-zinc-200 bg-white p-4">
            <form
              action={async (formData) => {
                'use server'
                await updateTemplate(t.id, formData)
              }}
              className="space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  name="name"
                  defaultValue={t.name}
                  required
                  className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm font-semibold"
                />
                {t.isDefault ? (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    預設
                  </span>
                ) : null}
              </div>
              <textarea
                name="terms"
                defaultValue={t.terms || ''}
                rows={3}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                placeholder="條款細則"
              />
              <textarea
                name="paymentMethod"
                defaultValue={t.paymentMethod || ''}
                rows={2}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                placeholder="付款方法"
              />
              <textarea
                name="notes"
                defaultValue={t.notes || ''}
                rows={2}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                placeholder="備註"
              />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="isDefault" defaultChecked={t.isDefault} /> 設為預設
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white">
                  儲存
                </button>
              </div>
            </form>
            <div className="mt-3 flex flex-wrap gap-3">
              {!t.isDefault ? (
                <form
                  action={async () => {
                    'use server'
                    await setDefaultTemplate(t.id)
                  }}
                >
                  <button type="submit" className="text-sm font-semibold text-zinc-700">
                    設為預設
                  </button>
                </form>
              ) : null}
              <form
                action={async () => {
                  'use server'
                  await deleteTemplate(t.id)
                }}
              >
                <button type="submit" className="text-sm font-semibold text-red-600">
                  刪除
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>

      {templates.length === 0 ? (
        <p className="text-sm text-zinc-500">尚無模版。可先在上方建立，或於公司設定填寫預設條款。</p>
      ) : null}

      <p className="text-xs text-zinc-400">
        公司預設條款見 <Link href="/settings/company" className="underline">本公司資料</Link>
      </p>
    </div>
  )
}
