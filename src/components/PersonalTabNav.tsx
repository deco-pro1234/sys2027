import Link from 'next/link'
import {
  PERSONAL_TAB_LABELS,
  buildPersonalTabHref,
  type PersonalTab,
} from '@/lib/personal-tabs'

export default function PersonalTabNav({
  active,
  tabs,
  counts,
}: {
  active: PersonalTab
  tabs: PersonalTab[]
  counts?: Partial<Record<PersonalTab, number>>
}) {
  return (
    <nav
      className="sticky top-0 z-10 -mx-1 overflow-x-auto bg-[color:var(--area-nav-bg)]/95 px-1 py-2 backdrop-blur"
      aria-label="個人域分類"
    >
      <ul className="flex min-w-max gap-1 border-b border-zinc-200">
        {tabs.map((tab) => {
          const selected = tab === active
          const count = counts?.[tab]
          const label =
            typeof count === 'number'
              ? `${PERSONAL_TAB_LABELS[tab]} (${count})`
              : PERSONAL_TAB_LABELS[tab]
          return (
            <li key={tab}>
              <Link
                href={buildPersonalTabHref(tab)}
                scroll={false}
                className={`block whitespace-nowrap px-3 py-2 text-sm font-semibold transition ${
                  selected
                    ? 'border-b-2 border-zinc-900 text-zinc-900'
                    : 'border-b-2 border-transparent text-zinc-500 hover:text-zinc-800'
                }`}
              >
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
