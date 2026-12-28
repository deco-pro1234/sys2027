import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import {
  assertEntityAccess,
  canEditEntity,
  listEntityLedgerEntries,
} from '@/lib/entities'
import { ENTITY_MAX_DEPTH, entityDepthLabel } from '@/lib/entity-tree'
import {
  ENTITY_DETAIL_TABS,
  parseEntityDetailTab,
  type EntityDetailTab,
} from '@/lib/entity-detail-tabs'
import { formatHkd } from '@/lib/money'
import { formatHkDate } from '@/lib/working-days'
import { toHkDateInputValue } from '@/lib/hk-date-input'
import { toHkDatetimeLocal } from '@/lib/schedule'
import { prisma } from '@/lib/prisma'
import { updateEntity } from '@/app/actions/entities'
import EntityCreateForm from '@/components/EntityCreateForm'
import EntityDetailTabNav from '@/components/EntityDetailTabNav'
import EntityEditForm from '@/components/EntityEditForm'
import EntityDocumentsPanel from '@/components/EntityDocumentsPanel'
import EntityTasksPanel from '@/components/EntityTasksPanel'
import EntityContractsPanel from '@/components/EntityContractsPanel'
import EntityMembersPanel from '@/components/EntityMembersPanel'
import EntityContactsPanel from '@/components/EntityContactsPanel'
import CollapsibleCreatePanel from '@/components/CollapsibleCreatePanel'
import CustomerArPanel from '@/components/CustomerArPanel'
import PaymentBatchForm from '@/components/PaymentBatchForm'
import FinancePayablesPanel from '@/components/FinancePayablesPanel'
import EntityPayablePayForm from '@/components/EntityPayablePayForm'
import { isModuleActive } from '@/lib/modules'
import { loadEntityArStatement } from '@/lib/entity-ar'
import { listOpenPayables, sumOpenPayables } from '@/lib/accounts-payable'
import { listEntitySubtreeIds } from '@/lib/entity-tree'
import { resolveLedgerPaymentMethods } from '@/lib/ledger-payment-methods'

export const dynamic = 'force-dynamic'

export default async function EntityDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'viewEntities')) redirect('/')

  const { id } = await params
  const sp = await searchParams
  try {
    await assertEntityAccess(session, id, 'VIEW')
  } catch {
    notFound()
  }

  const canManageStaff = can(session, 'manageEntities')
  const canEdit = await canEditEntity(session, id)

  let data: Awaited<ReturnType<typeof listEntityLedgerEntries>>
  try {
    data = await listEntityLedgerEntries(id, { take: 120 })
  } catch {
    notFound()
  }

  const { entity, rows, incomeTotal, expenseTotal, openPayableTotal } = data

  const [attachmentRows, taskRows, contractRows, memberRows, allUsers, contactRows, allCustomers, aiOn] =
    await Promise.all([
      prisma.attachment.findMany({
        where: { entityId: id, entityContractId: null, entityTaskId: null },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          fileUrl: true,
          fileName: true,
          sourceName: true,
          mimeType: true,
          size: true,
          createdAt: true,
        },
      }),
      prisma.entityTask.findMany({
        where: { entityId: id },
        orderBy: [{ status: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
        include: {
          assignee: { select: { id: true, name: true } },
          attachments: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              fileUrl: true,
              fileName: true,
              sourceName: true,
              mimeType: true,
              size: true,
            },
          },
        },
      }),
      prisma.entityContract.findMany({
        where: { entityId: id },
        orderBy: [{ status: 'asc' }, { endAt: 'asc' }, { createdAt: 'desc' }],
        include: {
          attachments: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              fileUrl: true,
              fileName: true,
              sourceName: true,
              mimeType: true,
              size: true,
            },
          },
        },
      }),
      prisma.entityMember.findMany({
        where: { entityId: id },
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.user.findMany({
        select: { id: true, name: true, email: true, role: true },
        orderBy: { name: 'asc' },
        take: 300,
      }),
      prisma.entityContact.findMany({
        where: { entityId: id },
        orderBy: { createdAt: 'desc' },
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              companyName: true,
              title: true,
              phone: true,
              email: true,
            },
          },
        },
      }),
      prisma.customer.findMany({
        select: { id: true, name: true, companyName: true, phone: true },
        orderBy: { name: 'asc' },
        take: 400,
      }),
      isModuleActive('ai'),
    ])
  const userCandidates = allUsers.filter((u) => u.role === 'QUOTER' || u.role === 'UPDATER')

  const documents = attachmentRows.map((a) => ({
    id: a.id,
    fileUrl: a.fileUrl,
    fileName: a.fileName,
    sourceName: a.sourceName,
    mimeType: a.mimeType,
    size: a.size,
    createdAtLabel: formatHkDate(a.createdAt),
  }))

  const tasks = taskRows.map((t) => ({
    id: t.id,
    title: t.title,
    content: t.content,
    dueAtLabel: t.dueAt ? formatHkDate(t.dueAt) : null,
    dueAtInput: t.dueAt ? toHkDatetimeLocal(t.dueAt) : '',
    status: t.status,
    assigneeName: t.assignee?.name || null,
    assigneeId: t.assigneeId,
    attachments: t.attachments,
  }))

  const contracts = contractRows.map((c) => ({
    id: c.id,
    title: c.title,
    counterparty: c.counterparty,
    status: c.status,
    startAtInput: toHkDateInputValue(c.startAt),
    endAtInput: toHkDateInputValue(c.endAt),
    startAtLabel: c.startAt ? formatHkDate(c.startAt) : null,
    endAtLabel: c.endAt ? formatHkDate(c.endAt) : null,
    note: c.note,
    attachments: c.attachments,
  }))

  const members = memberRows.map((m) => ({
    id: m.id,
    userId: m.userId,
    name: m.user.name,
    email: m.user.email,
    role: m.role,
  }))

  const entityContacts = contactRows.map((row) => ({
    id: row.id,
    customerId: row.customer.id,
    name: row.customer.name,
    companyName: row.customer.companyName,
    title: row.customer.title,
    phone: row.customer.phone,
    email: row.customer.email,
    roleLabel: row.roleLabel,
    note: row.note,
  }))
  const linkedCustomerIds = new Set(entityContacts.map((c) => c.customerId))
  const contactCandidates = allCustomers
    .filter((c) => !linkedCustomerIds.has(c.id))
    .map((c) => ({
      id: c.id,
      name: c.name,
      companyName: c.companyName,
      phone: c.phone,
    }))

  const memberIds = new Set(members.map((m) => m.userId))
  const candidates = userCandidates
    .filter((u) => !memberIds.has(u.id))
    .map((u) => ({ id: u.id, name: u.name, email: u.email }))

  const assigneeOptions = allUsers.map((u) => ({ id: u.id, name: u.name }))
  const canManageContacts = canEdit && can(session, 'manageContacts')
  const enableContactOcr = Boolean(aiOn && canManageContacts)

  async function save(formData: FormData) {
    'use server'
    await updateEntity(id, formData)
  }

  const layer = entityDepthLabel(entity.depth)
  const canAddChild = canManageStaff && entity.depth < ENTITY_MAX_DEPTH && entity.status === 'ACTIVE'
  const showTreeTab = entity.children.length > 0 || canAddChild || entity.depth < ENTITY_MAX_DEPTH

  const canSettle = can(session, 'viewFinance')
  const allowedTabs: EntityDetailTab[] = ENTITY_DETAIL_TABS.filter((tab) => {
    if (tab === 'tree') return showTreeTab
    if (tab === 'settle') return canSettle
    return true
  })
  const activeTab = parseEntityDetailTab(sp.tab, allowedTabs)

  const openTaskCount = tasks.filter((t) => t.status === 'OPEN').length
  const subtreeIds = await listEntitySubtreeIds(id)
  const arStatement = canSettle ? await loadEntityArStatement(id) : null
  const entityPayables = canSettle
    ? await listOpenPayables({ entityIds: subtreeIds })
    : []
  const entityPayableTotal = canSettle
    ? await sumOpenPayables({ entityIds: subtreeIds })
    : openPayableTotal
  const companyProfile = canSettle
    ? await prisma.companyProfile.findUnique({ where: { id: 'default' } })
    : null
  const paymentMethodOptions = resolveLedgerPaymentMethods(companyProfile)
  const canCollect = can(session, 'manageFinance')
  const formProjects =
    arStatement?.projects.map((p) => ({
      projectId: p.projectId,
      code: p.code,
      title: p.title,
      remaining: p.remaining,
      installments: p.installments.map((i) => ({
        id: i.id,
        label: i.label,
        remaining: i.remaining,
        dueDateLabel: i.dueDateLabel,
      })),
    })) || []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            L{entity.depth} · {layer}
          </p>
          <h1 className="text-xl font-semibold text-zinc-900">
            {entity.name}
            {entity.code ? (
              <span className="ml-2 text-sm font-medium text-zinc-500">{entity.code}</span>
            ) : null}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {entity.parent ? (
              <>
                上層：
                <Link href={`/entities/${entity.parent.id}`} className="underline">
                  {entity.parent.name}
                </Link>
                {' · '}
              </>
            ) : null}
            報表含本節點與子孫帳目
            {entity.bindings.length
              ? ` · 舊掛鉤：${entity.bindings
                  .map(
                    (b) =>
                      `${b.ledgerType === 'INCOME' ? '收入' : '支出'}「${b.l1Name}」`
                  )
                  .join('、')}`
              : ''}
          </p>
        </div>
        <Link
          href="/entities"
          className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-700"
        >
          ← 列表
        </Link>
      </div>

      <EntityDetailTabNav
        entityId={id}
        active={activeTab}
        tabs={allowedTabs}
        counts={{
          tree: entity.children.length || undefined,
          members: members.length || undefined,
          contacts: entityContacts.length || undefined,
          documents: documents.length || undefined,
          tasks: openTaskCount || undefined,
          contracts: contracts.length || undefined,
          ledger: rows.length || undefined,
        }}
      />

      {activeTab === 'overview' ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                收入
              </div>
              <div className="mt-1 text-lg font-semibold">{formatHkd(incomeTotal)}</div>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                支出
              </div>
              <div className="mt-1 text-lg font-semibold">{formatHkd(expenseTotal)}</div>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                結餘
              </div>
              <div className="mt-1 text-lg font-semibold">
                {formatHkd(incomeTotal - expenseTotal)}
              </div>
              {entityPayableTotal > 0 ? (
                <p className="mt-1 text-xs text-amber-800">
                  未付應付 {formatHkd(entityPayableTotal)}
                </p>
              ) : null}
              {arStatement && arStatement.remaining > 0 ? (
                <p className="mt-1 text-xs text-amber-800">
                  未收應收 {formatHkd(arStatement.remaining)}
                </p>
              ) : null}
            </div>
          </div>

          <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">實體財務報告</h2>
                <p className="mt-1 text-xs text-zinc-500">
                  彙總本節點與子孫帳目；期間報表或按支付方式／資金池／分類／關鍵字篩選匯出。
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/entities/${id}/ledger-query`}
                  className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-800"
                >
                  帳目篩選查詢
                </Link>
                <Link
                  href={`/entities/${id}/finance-report`}
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white"
                >
                  產生財務報告
                </Link>
              </div>
            </div>
          </section>

          {canManageStaff ? (
            <EntityEditForm
              action={save}
              initial={{
                name: entity.name,
                code: entity.code || '',
                note: entity.note || '',
                status: entity.status,
              }}
            />
          ) : null}
        </div>
      ) : null}

      {activeTab === 'tree' ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-zinc-900">
            下層（{entityDepthLabel(entity.depth + 1)}）
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            分支／單元獨立關聯帳目；本節點報表會向上彙總子孫。
          </p>
          {entity.children.length === 0 ? (
            <p className="mt-3 text-sm text-zinc-500">尚無下層節點。</p>
          ) : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {entity.children.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/entities/${c.id}`}
                    className="block rounded-xl border border-zinc-200 px-3 py-3 text-sm active:bg-zinc-50"
                  >
                    <span className="font-semibold text-zinc-900">{c.name}</span>
                    {c.code ? (
                      <span className="ml-2 text-xs text-zinc-500">{c.code}</span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {canAddChild ? (
            <div className="mt-3">
              <CollapsibleCreatePanel
                buttonLabel={`＋ 新增${entityDepthLabel(entity.depth + 1)}`}
              >
                <EntityCreateForm
                  parentId={entity.id}
                  parentName={entity.name}
                  parentDepth={entity.depth}
                />
              </CollapsibleCreatePanel>
            </div>
          ) : null}
        </section>
      ) : null}

      {activeTab === 'members' ? (
        <EntityMembersPanel
          entityId={id}
          members={members}
          candidates={candidates}
          canManage={canManageStaff}
        />
      ) : null}

      {activeTab === 'contacts' ? (
        <EntityContactsPanel
          entityId={id}
          contacts={entityContacts}
          candidates={contactCandidates}
          canEdit={canManageContacts}
          enableOcr={enableContactOcr}
        />
      ) : null}

      {activeTab === 'documents' ? (
        <EntityDocumentsPanel entityId={id} documents={documents} canManage={canEdit} />
      ) : null}

      {activeTab === 'tasks' ? (
        <EntityTasksPanel
          entityId={id}
          tasks={tasks}
          assignees={assigneeOptions}
          canEdit={canEdit}
          aiModuleActive={Boolean(aiOn)}
        />
      ) : null}

      {activeTab === 'contracts' ? (
        <EntityContractsPanel
          entityId={id}
          contracts={contracts}
          canEdit={canEdit}
          aiModuleActive={Boolean(aiOn)}
        />
      ) : null}

      {activeTab === 'settle' && canSettle ? (
        <div className="space-y-4">
          <p className="text-xs text-zinc-500">
            應收來自本實體（含下層）通訊錄聯絡人底下的項目。收款／付款按最早到期先進先出攤分。請先在通訊錄掛上相關聯絡人。
          </p>
          {arStatement ? (
            <CustomerArPanel
              data={arStatement}
              statementHref={`/entities/${id}?tab=settle`}
              collectHref={canCollect ? '#collect' : undefined}
              showContacts
            />
          ) : (
            <p className="text-sm text-zinc-500">尚無應收資料</p>
          )}
          {canCollect ? (
            <section id="collect" className="rounded-2xl border border-zinc-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-zinc-900">整筆收款分拆</h2>
              <p className="mt-1 text-xs text-zinc-500">
                向此實體收款後，自動攤到通訊錄聯絡人的未收項目（最早到期優先）。
              </p>
              <div className="mt-3">
                <PaymentBatchForm
                  projects={formProjects}
                  payerEntityId={id}
                  paymentMethodOptions={paymentMethodOptions}
                />
              </div>
            </section>
          ) : null}
          <FinancePayablesPanel
            items={entityPayables}
            total={entityPayableTotal}
            canManage={canCollect}
            title="應付款"
            emptyLabel="目前沒有未付應付款（支出須關聯此實體並標記為應付款）"
            paymentMethodOptions={paymentMethodOptions}
          />
          {canCollect ? (
            <EntityPayablePayForm
              entityId={id}
              openTotal={entityPayableTotal}
              paymentMethodOptions={paymentMethodOptions}
            />
          ) : null}
        </div>
      ) : null}

      {activeTab === 'ledger' ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                收入
              </div>
              <div className="mt-1 text-lg font-semibold">{formatHkd(incomeTotal)}</div>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                支出
              </div>
              <div className="mt-1 text-lg font-semibold">{formatHkd(expenseTotal)}</div>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                結餘
              </div>
              <div className="mt-1 text-lg font-semibold">
                {formatHkd(incomeTotal - expenseTotal)}
              </div>
            </div>
          </div>

          <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">實體財務報告</h2>
                <p className="mt-1 text-xs text-zinc-500">
                  彙總本節點與子孫帳目；期間報表或按支付方式／資金池／分類／關鍵字篩選匯出。
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/entities/${id}/ledger-query`}
                  className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-800"
                >
                  帳目篩選查詢
                </Link>
                <Link
                  href={`/entities/${id}/finance-report`}
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white"
                >
                  產生財務報告
                </Link>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-zinc-900">近期收支</h2>
            <p className="mt-1 text-xs text-zinc-500">
              含本節點與子孫直接關聯的帳目（及舊版 L1 掛鉤未遷移帳）；最多 120 筆。入帳請到財務或項目選「關聯實體」。
            </p>
            {rows.length === 0 ? (
              <p className="mt-3 text-sm text-zinc-500">尚無符合的帳目</p>
            ) : (
              <ul className="mt-3 divide-y divide-zinc-100 text-sm">
                {rows.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-start justify-between gap-2 py-3"
                  >
                    <div>
                      <div className="font-medium text-zinc-900">
                        {e.type === 'INCOME' ? '收入' : '支出'} · {e.category || '—'}
                        {e.isPayable && !e.payablePaidAtLabel ? (
                          <span className="ml-2 text-xs font-semibold text-amber-800">應付</span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 text-xs text-zinc-500">
                        {e.dateLabel}
                        {e.project ? ` · ${e.project.code}` : ''}
                        {e.note ? ` · ${e.note}` : ''}
                      </div>
                    </div>
                    <div className="font-semibold text-zinc-900">{formatHkd(e.amount)}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </div>
  )
}
