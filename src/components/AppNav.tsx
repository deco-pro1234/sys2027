import Link from 'next/link'
import type { SessionUser } from '@/lib/auth'

const links = [
  { href: '/', label: '總覽' },
  { href: '/quotes', label: '報價' },
  { href: '/projects', label: '項目' },
  { href: '/finance', label: '財務' },
  { href: '/settings/whatsapp', label: 'WhatsApp' },
]

export default function AppNav({ user }: { user: SessionUser | null }) {
  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-sm font-semibold tracking-tight text-zinc-900">
            sys2027
          </Link>
          <nav className="flex flex-wrap gap-1">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-lg px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="text-sm text-zinc-500">
          {user ? (
            <span>
              {user.name} · {user.role === 'ADMIN' ? '管理者' : '職員'}
            </span>
          ) : (
            <Link href="/login" className="font-medium text-zinc-900">
              登入
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
