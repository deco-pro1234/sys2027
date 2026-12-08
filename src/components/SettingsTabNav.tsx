'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  SETTINGS_TAB_LABELS,
  settingsHref,
  type SettingsTab,
} from '@/lib/settings-tabs'

export default function SettingsTabNav({ tabs }: { tabs: SettingsTab[] }) {
  const pathname = usePathname()

  return (
    <nav
      className="sticky top-0 z-10 -mx-1 overflow-x-auto bg-[color:var(--area-nav-bg)]/95 px-1 py-2 backdrop-blur"
      aria-label="設定分類"
    >
      <ul className="flex min-w-max gap-1 border-b border-zinc-200/80">
        {tabs.map((tab) => {
          const href = settingsHref(tab)
          const selected = pathname === href || pathname.startsWith(`${href}/`)
          return (
            <li key={tab}>
              <Link
                href={href}
                scroll={false}
                className={`block whitespace-nowrap px-3 py-2 text-sm font-semibold transition ${
                  selected
                    ? 'border-b-2 border-zinc-900 text-zinc-900'
                    : 'border-b-2 border-transparent text-zinc-500 hover:text-zinc-800'
                }`}
              >
                {SETTINGS_TAB_LABELS[tab]}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
