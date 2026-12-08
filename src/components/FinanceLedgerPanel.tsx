'use client'

import Link from 'next/link'
import CollapsibleCreatePanel from '@/components/CollapsibleCreatePanel'
import LedgerEntryForm, { type LedgerProjectOption } from '@/components/LedgerEntryForm'
import {
  LedgerAttachmentPanel,
  type LedgerAttachmentView,
} from '@/components/LedgerAttachmentFields'
import { formatHkd } from '@/lib/money'

export type FinanceLedgerRow = {
  id: string
  type: 'INCOME' | 'EXPENSE'
  dateLabel: string
  amount: number
  category: string | null
  note: string | null
  project: { id: string; code: string; title: string } | null
  attachments: LedgerAttachmentView[]
}

export default function FinanceLedgerPanel({
  canManage,
  projects,
  incomeCategories,
  expenseCategories,
  entries,
  projectIncome,
  projectExpense,
  companyIncome,
  companyExpense,
  showSummaryCards = true,
}: {
  canManage: boolean
  projects: LedgerProjectOption[]
  incomeCategories: string[]
  expenseCategories: string[]
  entries: FinanceLedgerRow[]
  projectIncome: number
  projectExpense: number
  companyIncome: number
  companyExpense: number
  /** 公司／項目 Ledger 結餘卡；非財務入帳者應關閉 */
  showSummaryCards?: boolean
}) {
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
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">收支入帳</h2>
            <p className="mt-1 text-xs text-zinc-500">
              勾選關聯項目＝納入該項目結算；亦可到項目內直接入帳（效果相同）。客戶期數請用「登記收款」。
            </p>
          </div>
        </div>

        {canManage ? (
          <div className="mt-3">
            <CollapsibleCreatePanel buttonLabel="＋ 新增收支">
              <LedgerEntryForm
                projects={projects}
                incomeCategories={incomeCategories}
                expenseCategories={expenseCategories}
              />
            </CollapsibleCreatePanel>
          </div>
        ) : null}

        {entries.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">尚無 Ledger 紀錄</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100 text-sm">
            {entries.map((e) => (
              <li key={e.id} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-zinc-900">
                      {e.type === 'INCOME' ? '收入' : '支出'} · {e.category || '—'}
                    </div>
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
                      {e.note ? ` · ${e.note}` : ''}
                    </div>
                  </div>
                  <div className="font-semibold text-zinc-900">{formatHkd(e.amount)}</div>
                </div>
                <LedgerAttachmentPanel
                  ledgerEntryId={e.id}
                  attachments={e.attachments}
                  canManage={canManage}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
