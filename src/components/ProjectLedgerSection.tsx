'use client'

import CollapsibleCreatePanel from '@/components/CollapsibleCreatePanel'
import LedgerEntryForm, {
  type LedgerEntityOption,
  type LedgerProjectOption,
} from '@/components/LedgerEntryForm'
import {
  LedgerAttachmentPanel,
  type LedgerAttachmentView,
} from '@/components/LedgerAttachmentFields'
import LedgerEntryUpdatesPanel, {
  type LedgerEntryUpdateView,
} from '@/components/LedgerEntryUpdatesPanel'
import LedgerPaymentMethodField from '@/components/LedgerPaymentMethodField'
import LedgerCurrencyMetaField from '@/components/LedgerCurrencyMetaField'
import LedgerVoidButton from '@/components/LedgerVoidButton'
import { applyLedgerOcrFields } from '@/app/actions/finance'
import type { LedgerCategoryNode } from '@/lib/ledger-categories'
import { formatMoney } from '@/lib/money'

export type ProjectLedgerRow = {
  id: string
  type: 'INCOME' | 'EXPENSE'
  dateLabel: string
  amount: number
  currency?: string | null
  fxRate?: number | null
  category: string | null
  content: string | null
  note: string | null
  paymentMethod: string | null
  fundPool?: string | null
  isPayable?: boolean
  payablePaidAtLabel?: string | null
  voidedAtLabel?: string | null
  voidReason?: string | null
  attachments: LedgerAttachmentView[]
  updates: LedgerEntryUpdateView[]
}

export default function ProjectLedgerSection({
  projectId,
  projectCode,
  projectTitle,
  canManage,
  incomeCategoryTree,
  expenseCategoryTree,
  entries,
  aiModuleActive = true,
  paymentMethodOptions = [],
  fundPoolOptions = [],
  entityOptions = [],
  multiCurrencyOn = false,
  currencyOptions = ['HKD'],
  baseCurrency = 'HKD',
}: {
  projectId: string
  projectCode: string
  projectTitle: string
  canManage: boolean
  incomeCategoryTree: LedgerCategoryNode[]
  expenseCategoryTree: LedgerCategoryNode[]
  entries: ProjectLedgerRow[]
  aiModuleActive?: boolean
  paymentMethodOptions?: string[]
  fundPoolOptions?: string[]
  entityOptions?: LedgerEntityOption[]
  multiCurrencyOn?: boolean
  currencyOptions?: string[]
  baseCurrency?: string
}) {
  const projects: LedgerProjectOption[] = [
    { id: projectId, code: projectCode, title: projectTitle },
  ]

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">項目收支（Ledger）</h2>
          <p className="mt-1 text-xs text-zinc-500">
            在此入帳無需勾選關聯，會直接計入本項目結算（與財務頁勾選本項目相同）。客戶期數請用「登記收款」。
          </p>
        </div>
      </div>

      {canManage ? (
        <div className="mt-3">
          <CollapsibleCreatePanel buttonLabel="＋ 入帳">
            <LedgerEntryForm
              projects={projects}
              incomeCategoryTree={incomeCategoryTree}
              expenseCategoryTree={expenseCategoryTree}
              defaultProjectId={projectId}
              lockProject
              aiModuleActive={aiModuleActive}
              entityOptions={entityOptions}
              fundPoolOptions={fundPoolOptions}
              multiCurrencyOn={multiCurrencyOn}
              currencyOptions={currencyOptions}
              baseCurrency={baseCurrency}
              defaultCurrency={baseCurrency}
            />
          </CollapsibleCreatePanel>
        </div>
      ) : null}

      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">尚無掛本項目的 Ledger</p>
      ) : (
        <ul className="mt-3 divide-y divide-zinc-100 text-sm">
          {entries.map((e) => {
            const voided = Boolean(e.voidedAtLabel)
            return (
            <li key={e.id} className={`py-3 ${voided ? 'opacity-60' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className={`font-medium text-zinc-900 ${voided ? 'line-through' : ''}`}>
                    {e.type === 'INCOME' ? '收入' : '支出'} · {e.category || '—'}
                    {e.currency ? (
                      <span className="ml-1 text-xs font-semibold text-zinc-500">
                        · {e.currency}
                      </span>
                    ) : null}
                    {e.isPayable && !e.payablePaidAtLabel && !voided ? (
                      <span className="ml-2 text-xs font-semibold text-amber-800">應付款</span>
                    ) : null}
                    {e.isPayable && e.payablePaidAtLabel && !voided ? (
                      <span className="ml-2 text-xs font-semibold text-zinc-500">
                        已付 {e.payablePaidAtLabel}
                      </span>
                    ) : null}
                    {voided ? (
                      <span className="ml-2 text-xs font-semibold text-zinc-500 no-underline">
                        已撤銷 {e.voidedAtLabel}
                      </span>
                    ) : null}
                  </div>
                  {e.content ? (
                    <div className={`mt-0.5 text-sm text-zinc-800 ${voided ? 'line-through' : ''}`}>
                      {e.content}
                    </div>
                  ) : null}
                  <div className="mt-0.5 text-xs text-zinc-500">
                    {e.dateLabel}
                    {e.fundPool ? ` · 資金池 ${e.fundPool}` : ''}
                    {e.note ? ` · ${e.note}` : ''}
                    {e.voidReason ? ` · 原因：${e.voidReason}` : ''}
                  </div>
                  <LedgerPaymentMethodField
                    ledgerEntryId={e.id}
                    value={e.paymentMethod}
                    options={paymentMethodOptions}
                    canManage={canManage && !voided}
                  />
                  <LedgerCurrencyMetaField
                    ledgerEntryId={e.id}
                    currency={e.currency}
                    fxRate={e.fxRate}
                    fundPool={e.fundPool}
                    currencyOptions={currencyOptions}
                    fundPoolOptions={fundPoolOptions}
                    baseCurrency={baseCurrency}
                    canManage={canManage && !voided}
                    multiCurrencyOn={multiCurrencyOn}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className={`font-semibold text-zinc-900 ${voided ? 'line-through' : ''}`}>
                    {formatMoney(e.amount, e.currency || 'HKD')}
                  </div>
                  {canManage && !voided ? (
                    <LedgerVoidButton ledgerEntryId={e.id} compact />
                  ) : null}
                </div>
              </div>
              <LedgerAttachmentPanel
                ledgerEntryId={e.id}
                attachments={e.attachments}
                canManage={canManage && !voided}
                aiModuleActive={aiModuleActive}
                onAiFill={
                  canManage && !voided
                    ? async (result) => {
                        await applyLedgerOcrFields(e.id, {
                          content: result.content,
                          note: result.note,
                        })
                      }
                    : undefined
                }
              />
              {!voided || e.updates.length > 0 ? (
                <LedgerEntryUpdatesPanel
                  ledgerEntryId={e.id}
                  updates={e.updates}
                  canManage={canManage && !voided}
                />
              ) : null}
            </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
