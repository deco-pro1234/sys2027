import FinancePayablesPanel from '@/components/FinancePayablesPanel'
import ProjectLedgerSection, {
  type ProjectLedgerRow,
} from '@/components/ProjectLedgerSection'
import ProjectReceivablesSection, {
  type ReceivablePaymentRow,
} from '@/components/ProjectReceivablesSection'
import type { LedgerEntityOption } from '@/components/LedgerEntryForm'
import type { OpenPayableRow } from '@/lib/accounts-payable'
import type { LedgerCategoryNode } from '@/lib/ledger-categories'

export type ProjectReceivableItemView = {
  id: string
  label: string
  status: string
  amount: number
  paidAmount: number
  dueDate: string | null
}

export default function ProjectReceivablesTab({
  projectId,
  canSeePnl,
  canLedger,
  projectCode,
  projectTitle,
  incomeCategoryTree,
  expenseCategoryTree,
  ledgerEntries,
  projectPayables,
  projectPayableTotal,
  aiModuleActive,
  paymentMethodOptions,
  fundPoolOptions = [],
  entityLedgerOptions,
  multiCurrencyOn = false,
  currencyOptions = ['HKD'],
  baseCurrency = 'HKD',
  canManageFinance,
  receivables,
  payments = [],
}: {
  projectId: string
  canSeePnl: boolean
  canLedger: boolean
  projectCode: string
  projectTitle: string
  incomeCategoryTree: LedgerCategoryNode[]
  expenseCategoryTree: LedgerCategoryNode[]
  ledgerEntries: ProjectLedgerRow[]
  projectPayables: OpenPayableRow[]
  projectPayableTotal: number
  aiModuleActive: boolean
  paymentMethodOptions: string[]
  fundPoolOptions?: string[]
  entityLedgerOptions: LedgerEntityOption[]
  multiCurrencyOn?: boolean
  currencyOptions?: string[]
  baseCurrency?: string
  canManageFinance: boolean
  receivables: ProjectReceivableItemView[]
  payments?: ReceivablePaymentRow[]
}) {
  return (
    <div className="space-y-4">
      {canSeePnl ? (
        <>
          <ProjectLedgerSection
            projectId={projectId}
            projectCode={projectCode}
            projectTitle={projectTitle}
            canManage={canLedger}
            incomeCategoryTree={incomeCategoryTree}
            expenseCategoryTree={expenseCategoryTree}
            entries={ledgerEntries}
            aiModuleActive={aiModuleActive}
            paymentMethodOptions={paymentMethodOptions}
            fundPoolOptions={fundPoolOptions}
            entityOptions={entityLedgerOptions}
            multiCurrencyOn={multiCurrencyOn}
            currencyOptions={currencyOptions}
            baseCurrency={baseCurrency}
          />
          <FinancePayablesPanel
            items={projectPayables}
            total={projectPayableTotal}
            canManage={canLedger}
            title="本項目應付款（未付）"
            paymentMethodOptions={paymentMethodOptions}
          />
        </>
      ) : null}
      <ProjectReceivablesSection
        projectId={projectId}
        canManage={canManageFinance}
        payments={payments}
        paymentMethodOptions={paymentMethodOptions}
        fundPoolOptions={fundPoolOptions}
        multiCurrencyOn={multiCurrencyOn}
        currencyOptions={currencyOptions}
        baseCurrency={baseCurrency}
        showFinanceReport={canSeePnl}
        items={receivables}
      />
    </div>
  )
}
