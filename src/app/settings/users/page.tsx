import { redirect } from 'next/navigation'
import { UserRole } from '@prisma/client'
import { getSession } from '@/lib/auth'
import { ROLE_LABELS, can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import {
  createUser,
  deleteUser,
  resetUserPassword,
  updateUserProfile,
} from '@/app/actions/users'

export const dynamic = 'force-dynamic'

const ROLES: UserRole[] = ['ADMIN', 'FINANCE', 'QUOTER', 'UPDATER']

export default async function UsersSettingsPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'manageUsers')) redirect('/')

  const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } })
  const waTargets = await prisma.whatsAppTarget.findMany({
    where: { kind: 'USER', userId: { not: null } },
    select: { userId: true, address: true, enabled: true },
  })
  const waByUser = new Map(waTargets.map((t) => [t.userId!, t]))

  async function createAction(formData: FormData) {
    'use server'
    await createUser(formData)
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">用戶與角色</h1>
        <p className="mt-1 text-sm text-zinc-500">
          填寫電話並勾選白名單後，會同步寫入 WhatsApp 本地白名單（有 Token 時再推 Gateway）。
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
        <input
          name="name"
          required
          placeholder="姓名"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
        />
        <input
          name="email"
          type="email"
          required
          placeholder="電郵"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
        />
        <input
          name="password"
          type="password"
          required
          minLength={8}
          placeholder="密碼（最少 8 位）"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
        />
        <input
          name="phoneDigits"
          placeholder="電話（852xxxxxxxx 或 8 位本地號碼）"
          inputMode="tel"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
        />
        <select
          name="role"
          defaultValue="UPDATER"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
        >
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </select>
        <label className="flex items-start gap-2 text-sm text-zinc-700">
          <input type="checkbox" name="waWhitelist" defaultChecked className="mt-1" />
          <span>有電話時加入 WhatsApp 白名單（系統通知／催收可傳至此號碼）</span>
        </label>
        <button
          type="submit"
          className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white sm:w-auto"
        >
          建立用戶
        </button>
      </form>

      <ul className="space-y-3">
        {users.map((user) => {
          const wa = waByUser.get(user.id)
          const isSelf = user.id === session.userId
          return (
            <li key={user.id} className="rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-medium text-zinc-900">
                    {user.name}
                    {isSelf ? (
                      <span className="ml-2 text-xs font-normal text-zinc-400">（目前登入）</span>
                    ) : null}
                  </div>
                  <div className="text-sm text-zinc-500">{user.email}</div>
                  <div className="mt-1 text-xs text-zinc-500">
                    {user.phoneDigits ? `電話 ${user.phoneDigits}` : '未設電話'}
                    {wa?.enabled ? (
                      <span className="ml-2 text-emerald-700">· 已在 WhatsApp 白名單</span>
                    ) : user.phoneDigits ? (
                      <span className="ml-2 text-amber-700">· 未加入白名單</span>
                    ) : null}
                  </div>
                </div>
                <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-600">
                  {ROLE_LABELS[user.role]}
                </span>
              </div>

              <form
                action={async (formData) => {
                  'use server'
                  await updateUserProfile(user.id, formData)
                }}
                className="mt-3 space-y-2"
              >
                <input
                  name="name"
                  defaultValue={user.name}
                  required
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                  placeholder="姓名"
                />
                <input
                  name="phoneDigits"
                  defaultValue={user.phoneDigits || ''}
                  inputMode="tel"
                  placeholder="電話 852…"
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                />
                <select
                  name="role"
                  defaultValue={user.role}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
                </select>
                <label className="flex items-start gap-2 text-sm text-zinc-700">
                  <input
                    type="checkbox"
                    name="waWhitelist"
                    defaultChecked={Boolean(wa?.enabled)}
                    className="mt-1"
                  />
                  <span>加入 WhatsApp 白名單</span>
                </label>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white sm:w-auto"
                >
                  儲存資料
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

              {!isSelf ? (
                <form
                  action={async () => {
                    'use server'
                    await deleteUser(user.id)
                  }}
                  className="mt-3"
                >
                  <button type="submit" className="text-sm font-semibold text-red-600">
                    刪除此用戶
                  </button>
                </form>
              ) : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
