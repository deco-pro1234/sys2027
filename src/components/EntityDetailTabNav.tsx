import Link from 'next/link'
import {
  ENTITY_DETAIL_TAB_LABELS,
  buildEntityDetailTabHref,
  type EntityDetailTab,
} from '@/lib/entity-detail-tabs'

export default function EntityDetailTabNav({
  entityId,
  active,
  tabs,
  counts,
}: {
  entityId: string
  active: EntityDetailTab
  tabs: EntityDetailTab[]
  counts?: Partial<Record<EntityDetailTab, number>>
}) {
  return (
    <nav
      className="sticky top-0 z-10 -mx-1 overflow-x-auto bg-[color:var(--area-nav-bg)]/95 px-1 py-2 backdrop-blur"
      aria-label="實體分類"
    >
      <ul className="flex min-w-max gap-1 border-b border-zinc-200">
        {tabs.map((tab) => {
          const selected = tab === active
          const count = counts?.[tab]
          const label =
            typeof count === 'number'
              ? `${ENTITY_DETAIL_TAB_LABELS[tab]} (${count})`
              : ENTITY_DETAIL_TAB_LABELS[tab]
          return (
            <li key={tab}>
              <Link
                href={buildEntityDetailTabHref(entityId, tab)}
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
