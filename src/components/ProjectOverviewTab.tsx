import Link from 'next/link'
import FinancePayablesPanel from '@/components/FinancePayablesPanel'
import ProjectBillingProgress from '@/components/ProjectBillingProgress'
import ProjectLedgerSection, {
  type ProjectLedgerRow,
} from '@/components/ProjectLedgerSection'
import ProjectStatusPanel from '@/components/ProjectStatusPanel'
import type { OpenPayableRow } from '@/lib/accounts-payable'
import type { LedgerCategoryNode } from '@/lib/ledger-categories'
import type { LedgerEntityOption } from '@/components/LedgerEntryForm'
import { roundMoney } from '@/lib/money'
import type { CompletionSnapshot } from '@/lib/project-status'
import type { StaffOption } from '@/lib/staff'
import type { ProjectStatus } from '@prisma/client'

type QuoteLineBilling = {
  id: string
  description: string
  quantity: number
  unitPrice: number
  amount: number
}

type ConfirmedChangeOrderBilling = {
  id: string
  number: string
  title: string
  type: string
  amountDelta: number
  status: string
}

export default function ProjectOverviewTab({
  projectId,
  status,
  canManageStatus,
  completion,
  canSeeQuotes,
  quoteOwnerName,
  orderOwnerName,
  projectOwner,
  ownerId,
  canChangeOwner,
  staff,
  changeOwnerAction,
  customerId,
  customerLabel,
  customers,
  canChangeCustomer,
  changeCustomerAction,
  canEditWhatsAppGroup,
  whatsappGroupJid,
  updateWhatsAppGroupAction,
  quote,
  quoteLinesForBilling,
  quoteTotalForBilling,
  confirmedChangeOrders,
  confirmedDelta,
  canSeeReceivables,
  canSeePnl,
  reportYear,
  canLedger,
  projectCode,
  projectTitle,
  incomeCategoryTree,
  expenseCategoryTree,
  myLedgerEntries,
  myPayables,
  myPayableTotal,
  aiModuleActive,
  paymentMethodOptions,
  fundPoolOptions = [],
  entityLedgerOptions,
  multiCurrencyOn = false,
  currencyOptions = ['HKD'],
  baseCurrency = 'HKD',
}: {
  projectId: string
  status: ProjectStatus
  canManageStatus: boolean
  completion: CompletionSnapshot
  canSeeQuotes: boolean
  quoteOwnerName: string | null
  orderOwnerName: string | null
  projectOwner: { name: string; phoneDigits: string | null } | null
  ownerId: string | null
  canChangeOwner: boolean
  staff: StaffOption[]
  changeOwnerAction: (formData: FormData) => Promise<void>
  customerId: string | null
  customerLabel: string
  customers: Array<{ id: string; name: string; companyName: string | null }>
  canChangeCustomer: boolean
  changeCustomerAction: (formData: FormData) => Promise<void>
  canEditWhatsAppGroup: boolean
  whatsappGroupJid: string | null
  updateWhatsAppGroupAction: (formData: FormData) => Promise<void>
  quote: { id: string; number: string } | null
  quoteLinesForBilling: QuoteLineBilling[]
  quoteTotalForBilling: number
  confirmedChangeOrders: ConfirmedChangeOrderBilling[]
  confirmedDelta: number
  canSeeReceivables: boolean
  canSeePnl: boolean
  reportYear: number
  canLedger: boolean
  projectCode: string
  projectTitle: string
  incomeCategoryTree: LedgerCategoryNode[]
  expenseCategoryTree: LedgerCategoryNode[]
  myLedgerEntries: ProjectLedgerRow[]
  myPayables: OpenPayableRow[]
  myPayableTotal: number
  aiModuleActive: boolean
  paymentMethodOptions: string[]
  fundPoolOptions?: string[]
  entityLedgerOptions: LedgerEntityOption[]
  multiCurrencyOn?: boolean
  currencyOptions?: string[]
  baseCurrency?: string
}) {
  return (
    <div className="space-y-4">
      <ProjectStatusPanel
        projectId={projectId}
        status={status}
        canManageStatus={canManageStatus}
        completion={completion}
      />

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
        <h2 className="text-sm font-semibold text-zinc-900">客戶聯絡人（可按進程更換）</h2>
        <p className="mt-1 text-xs text-zinc-500">
          進行中亦可更換。改動後，客戶應收查詢會跟新聯絡人／公司名稱歸屬；已發出報價上的聯絡人維持不變。
        </p>
        <p className="mt-3 text-zinc-700">{customerLabel}</p>
        {canChangeCustomer ? (
          <form action={changeCustomerAction} className="mt-4 space-y-2">
            <select
              name="customerId"
              defaultValue={customerId || ''}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
            >
              <option value="">不指定</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName ? `${c.companyName}／` : ''}
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white sm:w-auto"
            >
              更新客戶聯絡人
            </button>
          </form>
        ) : null}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
        <h2 className="text-sm font-semibold text-zinc-900">本公司負責人（可按進程更換）</h2>
        <dl className="mt-3 space-y-2 text-zinc-600">
          {canSeeQuotes ? (
            <>
              <div>
                <dt className="text-xs text-zinc-400">報價階段</dt>
                <dd>{quoteOwnerName || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-400">訂單階段</dt>
                <dd>{orderOwnerName || '—'}</dd>
              </div>
            </>
          ) : null}
          <div>
            <dt className="text-xs text-zinc-400">項目階段</dt>
            <dd>
              {projectOwner
                ? `${projectOwner.name}${projectOwner.phoneDigits ? ` · ${projectOwner.phoneDigits}` : ''}`
                : '—'}
            </dd>
          </div>
        </dl>
        {canChangeOwner ? (
          <form action={changeOwnerAction} className="mt-4 space-y-2">
            <select
              name="ownerId"
              defaultValue={ownerId || ''}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
            >
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.role}
                  {s.phoneDigits ? ` · ${s.phoneDigits}` : ''}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white sm:w-auto"
            >
              更新項目負責人
            </button>
          </form>
        ) : null}
      </section>

      {canEditWhatsAppGroup ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
          <h2 className="text-sm font-semibold text-zinc-900">WhatsApp 項目群</h2>
          <p className="mt-1 text-xs text-zinc-500">
            排程提醒優先發到此群；留空則用公司「大眾群組」。JID 須以 @g.us 結尾。
          </p>
          <form action={updateWhatsAppGroupAction} className="mt-3 space-y-2">
            <input
              name="whatsappGroupJid"
              defaultValue={whatsappGroupJid || ''}
              placeholder="貼上真實群組 JID（須以 @g.us 結尾）"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white sm:w-auto"
            >
              儲存群組
            </button>
          </form>
        </section>
      ) : null}

      {quote && (canSeeQuotes || canSeeReceivables) ? (
        <ProjectBillingProgress
          quoteId={quote.id}
          quoteNumber={quote.number}
          quoteLines={quoteLinesForBilling}
          quoteTotal={quoteTotalForBilling}
          changeOrders={confirmedChangeOrders}
          changeDelta={confirmedDelta}
          grandTotal={roundMoney(quoteTotalForBilling + confirmedDelta)}
        />
      ) : null}

      {canSeePnl ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">項目財務報告</h2>
              <p className="mt-1 text-xs text-zinc-500">
                彙整報價、已確認後加、應收／已收、Ledger 支出；可下載 PDF，或匯出本年度審計完整記錄 ZIP。
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/projects/${projectId}/finance-report/print`}
                className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white"
              >
                產生財務報告
              </Link>
              <a
                href={`/api/finance/audit-export?scope=project&projectId=${projectId}&mode=year&year=${reportYear}`}
                className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-900"
              >
                匯出完整記錄
              </a>
            </div>
          </div>
        </section>
      ) : null}

      {canLedger && !canSeePnl ? (
        <>
          <ProjectLedgerSection
            projectId={projectId}
            projectCode={projectCode}
            projectTitle={projectTitle}
            canManage={canLedger}
            incomeCategoryTree={incomeCategoryTree}
            expenseCategoryTree={expenseCategoryTree}
            entries={myLedgerEntries}
            aiModuleActive={aiModuleActive}
            paymentMethodOptions={paymentMethodOptions}
            fundPoolOptions={fundPoolOptions}
            entityOptions={entityLedgerOptions}
            multiCurrencyOn={multiCurrencyOn}
            currencyOptions={currencyOptions}
            baseCurrency={baseCurrency}
          />
          <FinancePayablesPanel
            items={myPayables}
            total={myPayableTotal}
            canManage={canLedger}
            title="本項目應付款（未付）"
            paymentMethodOptions={paymentMethodOptions}
          />
        </>
      ) : null}

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-600">
        <h2 className="text-sm font-semibold text-zinc-900">本頁分類</h2>
        <p className="mt-2 text-xs text-zinc-500">
          概覽睇收費進程與財務報告；「後加項」只做變更單建立／確認。「應收」係付款期數。工作／日誌撳「＋」先展開新增。
        </p>
      </section>
    </div>
  )
}
