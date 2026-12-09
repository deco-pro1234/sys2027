import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import { isEntityStaff } from '@/lib/entities'
import { loadEntityForestForUser } from '@/lib/entity-tree'
import EntityCreateForm from '@/components/EntityCreateForm'
import EntityTreeList from '@/components/EntityTreeList'
import CollapsibleCreatePanel from '@/components/CollapsibleCreatePanel'

export const dynamic = 'force-dynamic'

export default async function EntitiesPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'viewEntities')) redirect('/')

  const canManage = can(session, 'manageEntities')
  let forest: Awaited<ReturnType<typeof loadEntityForestForUser>> = []
  let dbError = ''
  try {
    forest = await loadEntityForestForUser({
      staff: isEntityStaff(session),
      userId: session.userId,
    })
  } catch (e) {
    dbError = e instanceof Error ? e.message : 'database_unavailable'
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900">實體</h1>
        <p className="mt-1 text-sm text-zinc-500">
          代管公司／品牌樹：實體（L1）→ 分支（L2）→ 單元（L3）。點進詳情以分頁管理下層、成員、文件、事項、合約與帳目。
          {!canManage ? ' 你只會看到獲授權的實體及其下層。' : ''}
        </p>
      </div>

      {dbError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          資料庫尚未就緒：{dbError}
        </div>
      ) : null}

      {canManage ? (
        <CollapsibleCreatePanel buttonLabel="＋ 新增實體（L1）">
          <EntityCreateForm />
        </CollapsibleCreatePanel>
      ) : null}

      {forest.length === 0 ? (
        <p className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-500">
          尚無實體。
          {canManage
            ? '請先新增頂層實體，再到詳情頁新增分支／單元；入帳時於財務表單選擇實體。'
            : '請聯絡管理員為你授權實體。'}
        </p>
      ) : (
        <EntityTreeList forest={forest} />
      )}

      {canManage ? (
        <p className="text-xs text-zinc-500">
          舊版「分類 L1 掛鉤」仍可在
          <Link href="/finance?tab=categories" className="ml-1 underline">
            財務 → 分類設置
          </Link>
          維護，僅影響未直接關聯實體的歷史帳目。
        </p>
      ) : null}
    </div>
  )
}
