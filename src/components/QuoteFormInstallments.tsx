'use client'

import { formatHkd } from '@/lib/money'
import {
  addInstallmentBeforeFinal,
  removeInstallment,
  setInstallmentAmount,
  setInstallmentLabel,
  setInstallmentPercent,
  type InstallmentRow,
} from '@/lib/installments'
import { displayNumber, parseNumberInput } from '@/components/quote-form-numbers'

type Props = {
  installments: InstallmentRow[]
  total: number
  percentSum: number
  percentOk: boolean
  remainderOk: boolean
  inputClass: string
  onChange: (next: InstallmentRow[]) => void
}

export default function QuoteFormInstallments({
  installments,
  total,
  percentSum,
  percentOk,
  remainderOk,
  inputClass,
  onChange,
}: Props) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          付款期數 Payment Schedule
        </label>
        <button
          type="button"
          onClick={() => onChange(addInstallmentBeforeFinal(installments, total))}
          className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-700"
        >
          加一期
        </button>
      </div>
      <p className="mb-3 text-xs text-zinc-500">
        可填百分比或金額，另一欄會自動計算；最後一期（尾期）自動顯示餘額，通常只需改名稱。
      </p>
      <div className="space-y-3">
        {installments.map((item, index) => {
          const isFinal = index === installments.length - 1
          return (
            <div
              key={index}
              className={`space-y-2 rounded-xl border p-3 ${
                isFinal
                  ? 'border-emerald-200 bg-emerald-50/60'
                  : 'border-zinc-100 bg-zinc-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <input
                  value={item.label}
                  onChange={(e) =>
                    onChange(setInstallmentLabel(installments, index, e.target.value))
                  }
                  className={inputClass}
                  placeholder={
                    isFinal ? '尾期名稱（如：完工／尾數）' : '期數名稱（如：訂金）'
                  }
                />
                {!isFinal ? (
                  <button
                    type="button"
                    onClick={() =>
                      onChange(removeInstallment(installments, index, total))
                    }
                    className="shrink-0 px-2 text-sm font-semibold text-red-600"
                    disabled={installments.length <= 1}
                  >
                    刪
                  </button>
                ) : (
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-1 text-[11px] font-semibold text-emerald-800">
                    尾期／餘額
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={displayNumber(item.percent)}
                    onChange={(e) =>
                      onChange(
                        setInstallmentPercent(
                          installments,
                          index,
                          parseNumberInput(e.target.value),
                          total
                        )
                      )
                    }
                    onFocus={(e) => e.currentTarget.select()}
                    className={inputClass}
                    placeholder="%"
                    readOnly={isFinal}
                    disabled={isFinal}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-zinc-400">
                    %
                  </span>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={displayNumber(item.amount)}
                    onChange={(e) =>
                      onChange(
                        setInstallmentAmount(
                          installments,
                          index,
                          parseNumberInput(e.target.value),
                          total
                        )
                      )
                    }
                    onFocus={(e) => e.currentTarget.select()}
                    className={inputClass}
                    placeholder="金額"
                    readOnly={isFinal}
                    disabled={isFinal}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                    HKD
                  </span>
                </div>
              </div>
              {isFinal ? (
                <p className="text-xs text-emerald-800">
                  自動餘額 {formatHkd(item.amount)}（{item.percent}%）
                </p>
              ) : null}
            </div>
          )
        })}
      </div>
      <div
        className={`mt-3 text-sm font-semibold ${
          percentOk && remainderOk ? 'text-emerald-700' : 'text-amber-700'
        }`}
      >
        份額合計 {percentSum}%{' '}
        {percentOk && remainderOk ? '✓ 完整' : '（尾期須為非負，合計 100%）'}
      </div>
    </div>
  )
}
