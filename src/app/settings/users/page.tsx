import { redirect } from 'next/navigation'
import { UserRole } from '@prisma/client'
import { getSession } from '@/lib/auth'
import { ROLE_LABELS, can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { createUser, resetUserPassword, updateUserRole } from '@/app/actions/users'

export const dynamic = 'force-dynamic'

const ROLES: UserRole[] = ['ADMIN', 'FINANCE', 'QUOTER', 'UPDATER']

export default async function UsersSettingsPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'manageUsers')) redirect('/')

  const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } })

  async function createAction(formData: FormData) {
    'use server'
    await createUser(formData)
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">用戶與角色</h1>
        <p className="mt-1 text-sm text-zinc-500">
          四層角色：管理員／財務／出報價／項目日誌。
        </p>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-600">
        <ul className="space-y-1.5">
          <li>
            <strong>管理員</strong>：全部權限
          </li>
          <li>
            <strong>財務</strong>：除公司／用戶設定及 WhatsApp，其餘全部開放
          </li>
          <li>
            <strong>出報價</strong>：除公司／用戶設定、收款、財務、WhatsApp，其餘全部開放
          </li>
          <li>
            <strong>項目日誌</strong>：僅可為項目新增更新內容
          </li>
        </ul>
      </div>

      <form action={createAction} className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold">新增用戶</h2>
        <input name="name" required placeholder="姓名" className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm" />
        <input name="email" type="email" required placeholder="電郵" className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm" />
        <input name="password" type="password" required minLength={8} placeholder="密碼（最少 8 位）" className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm" />
        <input name="phoneDigits" placeholder="電話（可選，852…）" className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm" />
        <select name="role" defaultValue="UPDATER" className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm">
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </select>
        <button type="submit" className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white sm:w-auto">
          建立用戶
        </button>
      </form>

      <ul className="space-y-3">
        {users.map((user) => (
          <li key={user.id} className="rounded-2xl border border-zinc-200 bg-white p-4">
            <div className="font-medium text-zinc-900">{user.name}</div>
            <div className="text-sm text-zinc-500">{user.email}</div>
            <form
              action={async (formData) => {
                'use server'
                await updateUserRole(user.id, formData)
              }}
              className="mt-3 flex flex-wrap items-center gap-2"
            >
              <select
                name="role"
                defaultValue={user.role}
                className="rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              >
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
              <button type="submit" className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold">
                更新角色
              </button>
            </form>
            <form
              action={async (formData) => {
                'use server'
                await resetUserPassword(user.id, formData)
              }}
              className="mt-2 flex flex-wrap items-center gap-2"
            >
              <input
                name="password"
                type="password"
                minLength={8}
                required
                placeholder="新密碼"
                className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
              <button type="submit" className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold">
                重設密碼
              </button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  )
}
