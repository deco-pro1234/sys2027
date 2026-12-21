import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { can, canCreateLedger, canCreateScheduleItem, canViewProjectReceivables } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { formatHkd, roundMoney } from '@/lib/money'
import { listStaffOptions } from '@/lib/staff'
import {
  addProjectUpdate,
  updateProjectCustomer,
  updateProjectOwner,
  updateProjectWhatsAppGroup,
} from '@/app/actions/projects'
import {
  parseProjectDetailTab,
  type ProjectDetailTab,
} from '@/lib/project-detail-tabs'
import { evaluateProjectCompletion, PROJECT_STATUS_LABELS } from '@/lib/project-status'
import ProjectAuditSection from '@/components/ProjectAuditSection'
import ProjectDetailTabNav from '@/components/ProjectDetailTabNav'
import ProjectScheduleSection from '@/components/ProjectScheduleSection'
import ProjectChangeOrderSection from '@/components/ProjectChangeOrderSection'
import ProjectOverviewTab from '@/components/ProjectOverviewTab'
import ProjectReceivablesTab from '@/components/ProjectReceivablesTab'
import ProjectLogSection from '@/components/ProjectLogSection'
import { listOpenPayables, sumOpenPayables } from '@/lib/accounts-payable'
import { sumQuoteLines } from '@/components/ProjectBillingProgress'
import { hkParts } from '@/lib/schedule-hub'
import { resolveLedgerCategoryTree } from '@/lib/ledger-categories'
import { resolveLedgerPaymentMethods } from '@/lib/ledger-payment-methods'
import { mapProjectLedgerRow } from '@/lib/project-ledger-row'
import {
  earliestSetupStartsAt,
  projectCardHeadline,
  resolveProjectCardDate,
} from '@/lib/project-card'

export const dynamic = 'force-dynamic'

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  if (!can(session, 'viewProjects')) redirect('/')

  const { id } = await params
  const sp = await searchParams
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      customer: true,
      owner: { select: { id: true, name: true, email: true, phoneDigits: true } },
      order: {
        include: {
          quote: {
            include: {
              owner: { select: { name: true } },
              lines: { orderBy: { sortOrder: 'asc' } },
            },
          },
          owner: { select: { name: true } },
        },
      },
      receivables: {
        orderBy: { createdAt: 'asc' },
        include: {
          payments: {
            where: { voidedAt: null },
            orderBy: { paidAt: 'desc' },
            select: {
              id: true,
              amount: true,
              paidAt: true,
              method: true,
            },
          },
        },
      },
      ledgerEntries: {
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        take: 50,
        include: {
          attachments: { orderBy: { createdAt: 'asc' } },
          statusUpdates: {
            orderBy: { createdAt: 'desc' },
            include: { author: { select: { name: true } } },
          },
        },
      },
      changeOrders: {
        orderBy: { createdAt: 'desc' },
        include: {
          lines: { orderBy: { sortOrder: 'asc' } },
          createdBy: { select: { name: true } },
        },
      },
      scheduleItems: {
        orderBy: [{ startsAt: 'asc' }, { sortOrder: 'asc' }],
        include: { attachments: { orderBy: { createdAt: 'asc' } } },
      },
      updates: {
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: { author: { select: { name: true } } },
      },
    },
  })
  if (!project) notFound()

  const staff = await listStaffOptions()
  const canChangeContact = ['ADMIN', 'FINANCE', 'QUOTER'].includes(session.role)
  let customers: Array<{ id: string; name: string; companyName: string | null }> = []
  if (canChangeContact) {
    customers = await prisma.customer.findMany({
      orderBy: { name: 'asc' },
      take: 300,
      select: { id: true, name: true, companyName: true },
    })
    if (
      project.customer &&
      !customers.some((c) => c.id === project.customer!.id)
    ) {
      customers = [
        {
          id: project.customer.id,
          name: project.customer.name,
          companyName: project.customer.companyName,
        },
        ...customers,
      ]
    }
  }
  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const { isModuleActive } = await import('@/lib/modules')
  const aiModuleActive = await isModuleActive('ai')
  let entityLedgerOptions: Array<{ id: string; label: string; depth: number }> = []
  try {
    if (await isModuleActive('entities')) {
      const { flattenEntityOptions, loadEntityForestForUser } = await import(
        '@/lib/entity-tree'
      )
      const { isEntityStaff } = await import('@/lib/entities')
      const forest = await loadEntityForestForUser({
        staff: isEntityStaff(session),
        userId: session.userId,
      })
      entityLedgerOptions = flattenEntityOptions(forest)
    }
  } catch {
    // Entity tables may not exist yet before migration.
  }
  const incomeCategoryTree = resolveLedgerCategoryTree('INCOME', company)
  const expenseCategoryTree = resolveLedgerCategoryTree('EXPENSE', company)
  const paymentMethodOptions = resolveLedgerPaymentMethods(company)
  const { resolveLedgerFundPools } = await import('@/lib/ledger-fund-pools')
  const { resolveCompanyCurrencies } = await import('@/lib/currency')
  const fundPoolOptions = resolveLedgerFundPools(company)
  const multiCurrencyOn = await isModuleActive('multi-currency')
  const { baseCurrency, allowed: currencyOptions } = resolveCompanyCurrencies(company)
  const audit = await prisma.auditEvent.findMany({
    where: { projectId: project.id },
    orderBy: { createdAt: 'desc' },
    take: 20,
    include: { actor: { select: { name: true } } },
  })

  const receivableTotal = project.receivables.reduce((s, r) => s + r.amount, 0)
  const paidTotal = project.receivables.reduce((s, r) => s + r.paidAmount, 0)
  const canUpdate = can(session, 'updateProjectLog')
  const canSeePnl = can(session, 'viewFinance')
  const reportYear = hkParts(new Date()).year
  const canSeeReceivables = canViewProjectReceivables(session, project.ownerId)
  const canManageFinance = can(session, 'manageFinance')
  const canLedger = canCreateLedger(session)
  const canSeeQuotes = can(session, 'viewQuotes')
  const canManageChangeOrders = can(session, 'manageQuotes')
  const canChangeOwner = canChangeContact
  const canCreateWork = canCreateScheduleItem(session, {
    updaterCanCreateScheduleItems: company?.updaterCanCreateScheduleItems ?? true,
  })
  const confirmedDelta = project.changeOrders
    .filter((c) => c.status === 'CONFIRMED')
    .reduce((s, c) => s + c.amountDelta, 0)
  const quoteLinesForBilling =
    project.order?.quote?.lines.map((l) => ({
      id: l.id,
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      amount: l.amount,
    })) || []
  const quoteTotalForBilling = sumQuoteLines(quoteLinesForBilling)
  const canManageStatus = can(session, 'viewFinance') || can(session, 'manageUsers')
  const completion = evaluateProjectCompletion({
    scheduleItems: project.scheduleItems,
    receivables: project.receivables,
    changeOrders: project.changeOrders,
  })
  const projectPayables =
    canLedger || canSeePnl
      ? await listOpenPayables({ projectId: project.id })
      : []
  const projectPayableTotal =
    canLedger || canSeePnl ? await sumOpenPayables({ projectId: project.id }) : 0

  const allowedTabs: ProjectDetailTab[] = ['overview', 'work']
  if (canManageChangeOrders) allowedTabs.push('changes')
  allowedTabs.push('log')
  if (canSeeReceivables) allowedTabs.push('receivables')
  if (canSeeQuotes || canSeePnl) allowedTabs.push('audit')

  const activeTab = parseProjectDetailTab(sp.tab, allowedTabs)

  async function postUpdate(formData: FormData) {
    'use server'
    await addProjectUpdate(id, formData)
  }

  async function changeOwner(formData: FormData) {
    'use server'
    await updateProjectOwner(id, formData)
  }

  async function changeCustomer(formData: FormData) {
    'use server'
    await updateProjectCustomer(id, formData)
  }

  const tabCounts: Partial<Record<ProjectDetailTab, number>> = {
    work: project.scheduleItems.length,
    changes: project.changeOrders.length,
    log: project.updates.length,
    receivables: project.receivables.length,
    audit: audit.length,
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900">
            {projectCardHeadline(
              project.title,
              resolveProjectCardDate({
                setupStartsAt: earliestSetupStartsAt(project.scheduleItems),
                startDate: project.startDate,
                createdAt: project.createdAt,
              })
            )}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {project.customer && can(session, 'manageContacts') ? (
              <Link href={`/contacts/${project.customer.id}`} className="underline">
                {[project.customer.companyName, project.customer.name]
                  .filter(Boolean)
                  .join(' · ')}
              </Link>
            ) : (
              [project.customer?.companyName, project.customer?.name]
                .filter(Boolean)
                .join(' · ') || '未指定客戶'
            )}
          </p>
          <p className="mt-0.5 text-sm text-zinc-500">
            {project.code}
            {project.owner ? ` · 負責人 ${project.owner.name}` : ''}
            {' · '}
            {PROJECT_STATUS_LABELS[project.status]}
            {project.order && canSeeQuotes ? ` · 訂單 ${project.order.number}` : ''}
          </p>
        </div>
        <Link
          href={
            project.status === 'COMPLETED'
              ? '/projects?filter=completed'
              : project.status === 'CANCELLED'
                ? '/projects?filter=cancelled'
                : '/projects'
          }
          className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-700"
        >
          ← 返回項目列表
        </Link>
      </div>

      {canSeeReceivables ? (
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          <div className="rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 sm:text-xs">
              應收
            </div>
            <div className="mt-1 text-sm font-semibold sm:text-lg">{formatHkd(receivableTotal)}</div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 sm:text-xs">
              已收
            </div>
            <div className="mt-1 text-sm font-semibold sm:text-lg">{formatHkd(paidTotal)}</div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 sm:text-xs">
              未收
            </div>
            <div className="mt-1 text-sm font-semibold sm:text-lg">
              {formatHkd(receivableTotal - paidTotal)}
            </div>
          </div>
        </div>
      ) : null}

      {canSeeReceivables && confirmedDelta !== 0 ? (
        <p className="text-xs text-zinc-500">
          已確認後加／減單淨額 {confirmedDelta >= 0 ? '+' : ''}
          {formatHkd(confirmedDelta)}（已反映於應收）
        </p>
      ) : null}

      <ProjectDetailTabNav
        projectId={project.id}
        active={activeTab}
        tabs={allowedTabs}
        counts={tabCounts}
      />

      {activeTab === 'overview' ? (
        <ProjectOverviewTab
          projectId={project.id}
          status={project.status}
          canManageStatus={canManageStatus}
          completion={completion}
          canSeeQuotes={canSeeQuotes}
          quoteOwnerName={project.order?.quote?.owner?.name || null}
          orderOwnerName={project.order?.owner?.name || null}
          projectOwner={
            project.owner
              ? { name: project.owner.name, phoneDigits: project.owner.phoneDigits }
              : null
          }
          ownerId={project.ownerId}
          canChangeOwner={canChangeOwner}
          staff={staff}
          changeOwnerAction={changeOwner}
          customerId={project.customerId}
          customerLabel={
            [project.customer?.companyName, project.customer?.name]
              .filter(Boolean)
              .join(' · ') || '未指定客戶'
          }
          customers={customers}
          canChangeCustomer={canChangeContact}
          changeCustomerAction={changeCustomer}
          canEditWhatsAppGroup={canManageStatus || can(session, 'manageWhatsApp')}
          whatsappGroupJid={project.whatsappGroupJid}
          updateWhatsAppGroupAction={updateProjectWhatsAppGroup.bind(null, project.id)}
          quote={
            project.order?.quote
              ? { id: project.order.quote.id, number: project.order.quote.number }
              : null
          }
          quoteLinesForBilling={quoteLinesForBilling}
          quoteTotalForBilling={quoteTotalForBilling}
          confirmedChangeOrders={project.changeOrders
            .filter((c) => c.status === 'CONFIRMED')
            .map((c) => ({
              id: c.id,
              number: c.number,
              title: c.title,
              type: c.type,
              amountDelta: c.amountDelta,
              status: c.status,
            }))}
          confirmedDelta={confirmedDelta}
          canSeeReceivables={canSeeReceivables}
          canSeePnl={canSeePnl}
          reportYear={reportYear}
          canLedger={canLedger}
          projectCode={project.code}
          projectTitle={project.title}
          incomeCategoryTree={incomeCategoryTree}
          expenseCategoryTree={expenseCategoryTree}
          myLedgerEntries={project.ledgerEntries
            .filter((e) => e.createdById === session.userId)
            .map(mapProjectLedgerRow)}
          myPayables={projectPayables.filter((p) =>
            project.ledgerEntries.some(
              (e) => e.id === p.id && e.createdById === session.userId
            )
          )}
          myPayableTotal={roundMoney(
            projectPayables
              .filter((p) =>
                project.ledgerEntries.some(
                  (e) => e.id === p.id && e.createdById === session.userId
                )
              )
              .reduce((s, p) => s + p.amount, 0)
          )}
          aiModuleActive={aiModuleActive}
          paymentMethodOptions={paymentMethodOptions}
          fundPoolOptions={fundPoolOptions}
          entityLedgerOptions={entityLedgerOptions}
          multiCurrencyOn={multiCurrencyOn}
          currencyOptions={currencyOptions}
          baseCurrency={baseCurrency}
        />
      ) : null}

      {activeTab === 'work' ? (
        <ProjectScheduleSection
          projectId={project.id}
          canEdit={canUpdate}
          canCreate={canCreateWork}
          items={project.scheduleItems.map((item) => ({
            id: item.id,
            kind: item.kind,
            title: item.title,
            location: item.location,
            notes: item.notes,
            startsAt: item.startsAt.toISOString(),
            endsAt: item.endsAt ? item.endsAt.toISOString() : null,
            completedAt: item.completedAt ? item.completedAt.toISOString() : null,
            attachments: item.attachments.map((a) => ({
              id: a.id,
              fileUrl: a.fileUrl,
              fileName: a.fileName,
              sourceName: a.sourceName,
              size: a.size,
            })),
          }))}
        />
      ) : null}

      {activeTab === 'changes' && canManageChangeOrders ? (
        <ProjectChangeOrderSection
          projectId={project.id}
          canManage={canManageChangeOrders}
          defaultTerms={company?.defaultChangeOrderTerms}
          items={project.changeOrders.map((co) => ({
            id: co.id,
            number: co.number,
            type: co.type,
            status: co.status,
            title: co.title,
            description: co.description,
            terms: co.terms,
            remarks: co.remarks,
            amountDelta: co.amountDelta,
            confirmedAt: co.confirmedAt ? co.confirmedAt.toISOString() : null,
            createdAt: co.createdAt.toISOString(),
            createdByName: co.createdBy.name,
            lines: co.lines.map((line) => ({
              id: line.id,
              description: line.description,
              amountDelta: line.amountDelta,
            })),
          }))}
        />
      ) : null}

      {activeTab === 'log' ? (
        <ProjectLogSection
          canCreate={canUpdate}
          action={postUpdate}
          entries={project.updates.map((u) => ({
            id: u.id,
            body: u.body,
            createdAtLabel: u.createdAt.toLocaleString('zh-HK', { timeZone: 'Asia/Hong_Kong' }),
            authorName: u.author.name,
          }))}
        />
      ) : null}

      {activeTab === 'receivables' && canSeeReceivables ? (
        <ProjectReceivablesTab
          projectId={project.id}
          canSeePnl={canSeePnl}
          canLedger={canLedger}
          projectCode={project.code}
          projectTitle={project.title}
          incomeCategoryTree={incomeCategoryTree}
          expenseCategoryTree={expenseCategoryTree}
          ledgerEntries={project.ledgerEntries.map(mapProjectLedgerRow)}
          projectPayables={projectPayables}
          projectPayableTotal={projectPayableTotal}
          aiModuleActive={aiModuleActive}
          paymentMethodOptions={paymentMethodOptions}
          fundPoolOptions={fundPoolOptions}
          entityLedgerOptions={entityLedgerOptions}
          multiCurrencyOn={multiCurrencyOn}
          currencyOptions={currencyOptions}
          baseCurrency={baseCurrency}
          canManageFinance={canManageFinance}
          receivables={project.receivables.map((r) => ({
            id: r.id,
            label: r.label,
            status: r.status,
            amount: r.amount,
            paidAmount: r.paidAmount,
            dueDate: r.dueDate ? r.dueDate.toISOString() : null,
          }))}
          payments={project.receivables
            .flatMap((r) =>
              r.payments.map((p) => ({
                id: p.id,
                amount: p.amount,
                paidAtLabel: p.paidAt.toLocaleDateString('zh-HK', {
                  timeZone: 'Asia/Hong_Kong',
                }),
                receivableLabel: r.label,
                method: p.method,
              }))
            )
            .sort((a, b) => b.paidAtLabel.localeCompare(a.paidAtLabel))}
        />
      ) : null}

      {activeTab === 'audit' && (canSeeQuotes || canSeePnl) ? (
        <ProjectAuditSection
          events={audit.map((e) => ({
            id: e.id,
            summary: e.summary,
            createdAtLabel: e.createdAt.toLocaleString('zh-HK', {
              timeZone: 'Asia/Hong_Kong',
            }),
            actorName: e.actor?.name || null,
          }))}
        />
      ) : null}
    </div>
  )
}
