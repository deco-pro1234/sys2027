import Link from 'next/link'
import {
  SCHEDULE_STATUS_TABS,
  SCHEDULE_STATUS_TAB_LABELS,
  buildScheduleStatusHref,
  type ScheduleStatusTab,
} from '@/lib/schedule-tabs'

export default function ScheduleStatusTabNav({
  active,
  counts,
  params,
}: {
  active: ScheduleStatusTab
  counts?: Partial<Record<ScheduleStatusTab, number>>
  params: {
    view?: string
    mode?: string
    month?: string
    from?: string
    to?: string
    months?: string | number
  }
}) {
  return (
    <nav
      className="sticky top-0 z-10 -mx-1 overflow-x-auto bg-[color:var(--area-nav-bg)]/95 px-1 py-2 backdrop-blur"
      aria-label="排程狀態"
    >
      <ul className="flex min-w-max gap-1 border-b border-zinc-200">
        {SCHEDULE_STATUS_TABS.map((tab) => {
          const selected = tab === active
          const count = counts?.[tab]
          const label =
            typeof count === 'number'
              ? `${SCHEDULE_STATUS_TAB_LABELS[tab]} (${count})`
              : SCHEDULE_STATUS_TAB_LABELS[tab]
          return (
            <li key={tab}>
              <Link
                href={buildScheduleStatusHref(tab, params)}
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
