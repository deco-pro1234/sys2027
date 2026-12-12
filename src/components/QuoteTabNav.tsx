import Link from 'next/link'
import {
  QUOTE_TAB_LABELS,
  buildQuoteTabHref,
  type QuoteTab,
} from '@/lib/quote-tabs'

export default function QuoteTabNav({
  active,
  tabs,
  counts,
}: {
  active: QuoteTab
  tabs: QuoteTab[]
  counts?: Partial<Record<QuoteTab, number>>
}) {
  return (
    <nav
      className="sticky top-0 z-10 -mx-1 overflow-x-auto bg-[color:var(--area-nav-bg)]/95 px-1 py-2 backdrop-blur"
      aria-label="報價狀態"
    >
      <ul className="flex min-w-max gap-1 border-b border-zinc-200">
        {tabs.map((tab) => {
          const selected = tab === active
          const count = counts?.[tab]
          const label =
            typeof count === 'number'
              ? `${QUOTE_TAB_LABELS[tab]} (${count})`
              : QUOTE_TAB_LABELS[tab]
          return (
            <li key={tab}>
              <Link
                href={buildQuoteTabHref(tab)}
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
