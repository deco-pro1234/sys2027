import Link from 'next/link'
import Image from 'next/image'
import { getSession } from '@/lib/auth'
import { getActiveModuleIds, moduleLabel } from '@/lib/modules'
import { moduleForNavHref, moduleForPath, type ModuleId } from '@/lib/modules/catalog'
import { isModuleId } from '@/lib/modules/catalog'
import { getModuleStorefront } from '@/lib/modules/storefront'
import { can, canAccessSettings, canCreateLedger, navLinksFor } from '@/lib/roles'

type OverviewCard = {
  href: string
  label: string
  locked: boolean
  moduleId: ModuleId | null
}

function cardModule(href: string): ModuleId | null {
  return moduleForNavHref(href) || moduleForPath(href)
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ module?: string; id?: string }>
}) {
  let session = null
  try {
    session = await getSession()
  } catch {
    session = null
  }

  const params = await searchParams
  const disabledModuleId =
    params.module === 'disabled' && params.id && isModuleId(params.id) ? params.id : null

  const [activeModules, storefront] = await Promise.all([
    getActiveModuleIds(),
    getModuleStorefront(),
  ])
  const hideUnpurchased = storefront.hideUnpurchasedModules

  const cards: OverviewCard[] = []

  if (session) {
    // Align with nav: role/seat filter, then module lock or hide.
    for (const link of navLinksFor(session)) {
      if (link.href === '/') continue
      const mod = cardModule(link.href)
      const locked = Boolean(mod && !activeModules.has(mod))
      if (hideUnpurchased && locked) continue
      cards.push({
        href: link.href,
        label: link.label,
        locked,
        moduleId: mod,
      })
    }

    // Extra action card: 新增報價 (same module as quotes)
    if (can(session, 'manageQuotes')) {
      const locked = !activeModules.has('quotes')
      if (!(hideUnpurchased && locked)) {
        cards.unshift({
          href: '/quotes/new',
          label: '新增報價',
          locked,
          moduleId: 'quotes',
        })
      }
    }

    // Finance entry for ledger-only seats (nav already includes this via canCreateLedger)
    if (
      !can(session, 'viewFinance') &&
      canCreateLedger(session) &&
      !cards.some((c) => c.href === '/finance')
    ) {
      const locked = !activeModules.has('finance')
      if (!(hideUnpurchased && locked)) {
        cards.push({
          href: '/finance',
          label: '財務',
          locked,
          moduleId: 'finance',
        })
      }
    }
  }

  const firstOpen = cards.find((c) => !c.locked)
  const primaryCta = !session
    ? { href: '/login', label: '登入開始' }
    : firstOpen
      ? {
          href: firstOpen.href,
          label:
            firstOpen.href === '/quotes/new'
              ? '新增報價'
              : `前往${firstOpen.label}`,
        }
      : canAccessSettings(session)
        ? { href: '/settings', label: '前往設定' }
        : { href: '/login', label: '登入開始' }

  return (
    <div className="space-y-6">
      {disabledModuleId ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          「{moduleLabel(disabledModuleId)}」板塊尚未開通或已到期。請聯絡供應商開通後再使用。
        </div>
      ) : null}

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
          手機優先：報價、聯絡人、項目、實體、財務、個人記事與設定。
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href={primaryCta.href}
            className="inline-flex rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
          >
            {primaryCta.label}
          </Link>
        </div>
      </section>

      {session && cards.length ? (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {cards.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              title={item.locked ? '板塊未開通（可查看說明）' : undefined}
              className={`rounded-2xl border px-4 py-4 text-sm font-semibold shadow-sm active:bg-zinc-50 ${
                item.locked
                  ? 'border-amber-200 bg-amber-50/80 text-zinc-600'
                  : 'border-zinc-200 bg-white text-zinc-900'
              }`}
            >
              {item.label}
              {item.locked ? (
                <span className="mt-1 block text-[11px] font-medium text-amber-800/90">
                  未開通
                </span>
              ) : null}
            </Link>
          ))}
        </section>
      ) : null}
    </div>
  )
}
