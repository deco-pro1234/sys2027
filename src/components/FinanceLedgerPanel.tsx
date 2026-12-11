'use client'

import Link from 'next/link'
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
import { applyLedgerOcrFields, importCompanyLedgerCsv } from '@/app/actions/finance'
import LedgerCsvImportForm from '@/components/LedgerCsvImportForm'
import type { LedgerCategoryNode } from '@/lib/ledger-categories'
import { formatHkd, formatMoney } from '@/lib/money'

export type FinanceLedgerRow = {
  id: string
  type: 'INCOME' | 'EXPENSE'
  dateLabel: string
  amount: number
  category: string | null
  content: string | null
  note: string | null
  paymentMethod: string | null
  fundPool?: string | null
  currency?: string | null
  fxRate?: number | null
  project: { id: string; code: string; title: string } | null
  attachments: LedgerAttachmentView[]
  updates: LedgerEntryUpdateView[]
  voidedAtLabel?: string | null
  voidReason?: string | null
}

export default function FinanceLedgerPanel({
  canManage,
  projects,
  incomeCategoryTree,
  expenseCategoryTree,
  entries,
  projectIncome,
  projectExpense,
  companyIncome,
  companyExpense,
  showSummaryCards = true,
  entryType = 'ALL',
  title,
  description,
  createLabel,
  aiModuleActive = true,
  paymentMethodOptions = [],
  fundPoolOptions = [],
  entityOptions = [],
  multiCurrencyOn = false,
  currencyOptions = ['HKD'],
  baseCurrency = 'HKD',
  defaultCurrency = 'HKD',
  queryAllHref,
}: {
  canManage: boolean
  projects: LedgerProjectOption[]
  incomeCategoryTree: LedgerCategoryNode[]
  expenseCategoryTree: LedgerCategoryNode[]
  entries: FinanceLedgerRow[]
  projectIncome: number
  projectExpense: number
  companyIncome: number
  companyExpense: number
  /** 公司／項目 Ledger 結餘卡；非財務入帳者應關閉 */
  showSummaryCards?: boolean
  /** Filter list + lock create form type */
  entryType?: 'ALL' | 'INCOME' | 'EXPENSE'
  title?: string
  description?: string
  createLabel?: string
  aiModuleActive?: boolean
  paymentMethodOptions?: string[]
  fundPoolOptions?: string[]
  entityOptions?: LedgerEntityOption[]
  multiCurrencyOn?: boolean
  currencyOptions?: string[]
  baseCurrency?: string
  defaultCurrency?: string
  /** Link to full history (帳目篩選查詢／我的帳目). */
  queryAllHref?: string
}) {
  const filtered =
    entryType === 'ALL' ? entries : entries.filter((e) => e.type === entryType)
  const lockedType = entryType === 'INCOME' || entryType === 'EXPENSE' ? entryType : null
  const heading =
    title ||
    (entryType === 'INCOME' ? '收入入帳' : entryType === 'EXPENSE' ? '支出入帳' : '收支入帳')
  const blurb =
    description ||
    (entryType === 'INCOME'
      ? '客戶收款請用「應收收款」或項目登記收款（會同步入帳為一整筆）。其他收入亦可在此入帳。'
      : entryType === 'EXPENSE'
        ? '可勾選「應付款」列入應付清單；付清後再標已付並上傳憑證。'
        : '所有實收／實支以 Ledger 為準。一筆客款只記一筆收入；期數沖減只影響應收對帳。')
  const buttonLabel =
    createLabel ||
    (entryType === 'INCOME' ? '＋ 新增收入' : entryType === 'EXPENSE' ? '＋ 新增支出' : '＋ 新增收支')

  return (
    <section className="space-y-4">
      {showSummaryCards ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              項目相關 Ledger
            </div>
            <div className="mt-2 text-sm text-zinc-600">
              收入 {formatHkd(projectIncome)} · 支出 {formatHkd(projectExpense)}
            </div>
            <div className="mt-1 text-lg font-semibold text-zinc-900">
              結餘 {formatHkd(projectIncome - projectExpense)}
            </div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              公司恆常 Ledger
            </div>
            <div className="mt-2 text-sm text-zinc-600">
              收入 {formatHkd(companyIncome)} · 支出 {formatHkd(companyExpense)}
            </div>
            <div className="mt-1 text-lg font-semibold text-zinc-900">
              結餘 {formatHkd(companyIncome - companyExpense)}
            </div>
          </div>
        </div>
      ) : null}

      <div className="rounded-2xl border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-zinc-900">{heading}</h2>
            <p className="mt-1 text-xs text-zinc-500">{blurb}</p>
          </div>
          {queryAllHref ? (
            <Link
              href={queryAllHref}
              className="shrink-0 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800"
            >
              檢視全部／篩選
            </Link>
          ) : null}
        </div>

        {canManage ? (
          <div className="mt-3 space-y-3">
            <LedgerCsvImportForm kind="company" action={importCompanyLedgerCsv} />
            <CollapsibleCreatePanel buttonLabel={buttonLabel}>
              <LedgerEntryForm
                projects={projects}
                incomeCategoryTree={incomeCategoryTree}
                expenseCategoryTree={expenseCategoryTree}
                defaultType={lockedType || 'EXPENSE'}
                lockType={Boolean(lockedType)}
                aiModuleActive={aiModuleActive}
                entityOptions={entityOptions}
                fundPoolOptions={fundPoolOptions}
                multiCurrencyOn={multiCurrencyOn}
                currencyOptions={currencyOptions}
                baseCurrency={baseCurrency}
                defaultCurrency={defaultCurrency}
              />
            </CollapsibleCreatePanel>
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">
            {title?.includes('撤銷') ? '尚無已撤銷紀錄' : '尚無紀錄'}
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100 text-sm">
            {filtered.map((e) => {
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
                      {e.project ? (
                        <>
                          {' · '}
                          <Link href={`/projects/${e.project.id}`} className="underline">
                            {e.project.code}
                          </Link>
                        </>
                      ) : (
                        ' · 公司恆常'
                      )}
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
                {!voided ? (
                  <LedgerEntryUpdatesPanel
                    ledgerEntryId={e.id}
                    updates={e.updates}
                    canManage={canManage}
                  />
                ) : e.updates.length > 0 ? (
                  <LedgerEntryUpdatesPanel
                    ledgerEntryId={e.id}
                    updates={e.updates}
                    canManage={false}
                  />
                ) : null}
              </li>
              )
            })}
          </ul>
        )}
        {filtered.length > 0 ? (
          <p className="mt-3 text-xs text-zinc-500">
            只顯示最近 {filtered.length} 筆輸入
            {queryAllHref ? (
              <>
                。要查全部請用
                <Link href={queryAllHref} className="mx-1 font-semibold underline">
                  帳目篩選查詢
                </Link>
              </>
            ) : (
              '。'
            )}
          </p>
        ) : null}
      </div>
    </section>
  )
}
