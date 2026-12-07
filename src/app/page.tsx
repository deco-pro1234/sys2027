import Link from 'next/link'
import Image from 'next/image'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'

export default async function HomePage() {
  let session = null
  try {
    session = await getSession()
  } catch {
    session = null
  }

  const shortcuts = [
    { href: '/quotes/new', label: '新增報價', show: can(session, 'manageQuotes') },
    { href: '/quotes', label: '報價列表', show: can(session, 'manageQuotes') },
    { href: '/contacts', label: '聯絡人', show: can(session, 'manageContacts') },
    { href: '/projects', label: '項目', show: can(session, 'viewProjects') },
    { href: '/schedule', label: '工作排程總覽', show: can(session, 'viewProjects') },
    { href: '/finance', label: '財務', show: can(session, 'viewFinance') },
    { href: '/settings/company', label: '公司設定', show: can(session, 'manageCompany') },
    { href: '/settings/templates', label: '報價模版', show: can(session, 'manageTemplates') },
    { href: '/settings/users', label: '用戶角色', show: can(session, 'manageUsers') },
  ].filter((item) => item.show)

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-3">
          <Image
            src="/brand/deco-sys-logo.jpg"
            alt="deco sys"
            width={48}
            height={48}
            className="rounded-full object-cover"
            priority
          />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">deco sys</p>
            <h1 className="mt-0.5 text-2xl font-semibold text-zinc-900">工程作業系統</h1>
          </div>
        </div>
        <p className="mt-3 text-sm leading-6 text-zinc-600">
          手機優先：報價（期數＋PDF）、聯絡人、公司資料／模版、四層角色。
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {!session ? (
            <Link
              href="/login"
              className="inline-flex rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              登入開始
            </Link>
          ) : can(session, 'manageQuotes') ? (
            <Link
              href="/quotes/new"
              className="inline-flex rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              新增報價
            </Link>
          ) : (
            <Link
              href="/projects"
              className="inline-flex rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              前往項目日誌
            </Link>
          )}
        </div>
      </section>

      {session ? (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shortcuts.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-2xl border border-zinc-200 bg-white px-4 py-4 text-sm font-semibold text-zinc-900 shadow-sm active:bg-zinc-50"
            >
              {item.label}
            </Link>
          ))}
        </section>
      ) : null}
    </div>
  )
}
