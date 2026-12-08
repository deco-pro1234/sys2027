'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { isRedirectError } from 'next/dist/client/components/redirect-error'
import { formatHkd, roundMoney } from '@/lib/money'
import { prepareScheduleUploads } from '@/lib/media/client-webp'
import {
  DEFAULT_INSTALLMENTS,
  addInstallmentBeforeFinal,
  applyRemainder,
  installmentPercentTotal,
  removeInstallment,
  resyncAmountsFromPercents,
  setInstallmentAmount,
  setInstallmentLabel,
  setInstallmentPercent,
  type InstallmentRow,
} from '@/lib/installments'

export type QuoteFormLine = {
  description: string
  quantity: number
  unitPrice: number
  /** Amber highlight: drafted from scope OCR (cleared on edit). */
  fromAi?: boolean
}

export type QuoteFormInstallment = {
  label: string
  percent: number
  amount?: number
}

/** Avoid sticky leading 0 in controlled numeric fields (e.g. 024000). */
function displayNumber(value: number, emptyWhenZero = true) {
  if (!Number.isFinite(value)) return ''
  if (emptyWhenZero && value === 0) return ''
  return String(value)
}

function parseNumberInput(raw: string) {
  const cleaned = raw.replace(/[^\d.]/g, '')
  if (!cleaned || cleaned === '.') return 0
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : 0
}

type CustomerOption = {
  id: string
  name: string
  phone: string | null
  companyName?: string | null
}

type StaffOption = {
  id: string
  name: string
  email: string
  phoneDigits: string | null
  role: string
}

type Props = {
  action: (formData: FormData) => Promise<void>
  submitLabel: string
  initial?: {
    title?: string
    notes?: string | null
    terms?: string | null
    paymentMethod?: string | null
    customerId?: string | null
    customerName?: string
    customerPhone?: string
    customerCompany?: string
    ownerId?: string | null
    lines?: QuoteFormLine[]
    installments?: QuoteFormInstallment[]
  }
  customers?: CustomerOption[]
  staff?: StaffOption[]
  defaultOwnerId?: string
  defaultTerms?: string | null
  defaultPaymentMethod?: string | null
}

export default function QuoteForm({
  action,
  submitLabel,
  initial,
  customers = [],
  staff = [],
  defaultOwnerId,
  defaultTerms,
  defaultPaymentMethod,
}: Props) {
  const [title, setTitle] = useState(initial?.title || '')
  const [notes, setNotes] = useState(initial?.notes || '')
  const [terms, setTerms] = useState(initial?.terms || defaultTerms || '')
  const [paymentMethod, setPaymentMethod] = useState(
    initial?.paymentMethod || defaultPaymentMethod || ''
  )
  const [ownerId, setOwnerId] = useState(
    initial?.ownerId || defaultOwnerId || staff[0]?.id || ''
  )
  const [customerId, setCustomerId] = useState(initial?.customerId || '')
  const [customerName, setCustomerName] = useState(initial?.customerName || '')
  const [customerPhone, setCustomerPhone] = useState(initial?.customerPhone || '')
  const [customerCompany, setCustomerCompany] = useState(initial?.customerCompany || '')
  const selectedOwner = staff.find((s) => s.id === ownerId)
  const [lines, setLines] = useState<QuoteFormLine[]>(
    initial?.lines?.length ? initial.lines : [{ description: '', quantity: 1, unitPrice: 0 }]
  )
  const [installments, setInstallments] = useState<InstallmentRow[]>(() =>
    applyRemainder(
      initial?.installments?.length
        ? initial.installments.map((item) => ({
            label: item.label,
            percent: item.percent,
            amount: item.amount ?? 0,
          }))
        : DEFAULT_INSTALLMENTS,
      0
    )
  )
  const [error, setError] = useState('')
  const [ocrStatus, setOcrStatus] = useState('')
  const [ocrWarnings, setOcrWarnings] = useState<string[]>([])
  const [ocrBusy, setOcrBusy] = useState(false)
  const [ocrMode, setOcrMode] = useState<'append' | 'replace'>('append')
  const [pending, startTransition] = useTransition()

  const total = useMemo(
    () =>
      roundMoney(
        lines.reduce(
          (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0),
          0
        )
      ),
    [lines]
  )

  useEffect(() => {
    // Quote total changed: keep head percentages, refresh amounts + remainder.
    setInstallments((prev) => resyncAmountsFromPercents(prev, total))
  }, [total])

  const percentSum = useMemo(() => installmentPercentTotal(installments), [installments])
  const percentOk = Math.abs(percentSum - 100) <= 0.05
  const remainderOk = installments.length > 0 && (installments[installments.length - 1]?.amount ?? 0) >= -0.01

  function updateLine(index: number, patch: Partial<QuoteFormLine>) {
    setLines((prev) =>
      prev.map((line, i) =>
        i === index ? { ...line, ...patch, fromAi: patch.fromAi ?? false } : line
      )
    )
  }

  async function runScopeOcr(files: File[]) {
    if (!files.length) return
    setOcrBusy(true)
    setError('')
    setOcrWarnings([])
    setOcrStatus('轉檔中…')
    try {
      const prepared = await prepareScheduleUploads(files, (msg) => setOcrStatus(`轉檔：${msg}`))
      const pages = prepared.slice(0, 4)
      if (!pages.length) throw new Error('轉檔失敗：沒有可辨識頁面')

      setOcrStatus(`AI 拆解工程範圍（${pages.length} 頁）…`)
      const controller = new AbortController()
      const timer = window.setTimeout(() => controller.abort(), 60000)
      let res: Response
      try {
        res = await fetch('/api/quotes/scope-ocr', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: pages.map((p) => ({
              dataBase64: p.dataBase64,
              mimeType: p.mimeType,
            })),
          }),
          signal: controller.signal,
        })
      } finally {
        window.clearTimeout(timer)
      }

      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        title?: string | null
        notes?: string | null
        lines?: Array<{ description?: string; quantity?: number; unitPrice?: number }>
        warnings?: string[]
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'AI 拆解失敗')
      }

      const drafted: QuoteFormLine[] = (json.lines || [])
        .map((row) => ({
          description: String(row.description || '').trim(),
          quantity: Number(row.quantity) > 0 ? Number(row.quantity) : 1,
          unitPrice: Number(row.unitPrice) > 0 ? Number(row.unitPrice) : 0,
          fromAi: true,
        }))
        .filter((row) => row.description)

      if (!drafted.length) {
        setOcrWarnings(json.warnings || ['未能拆出明細'])
        setOcrStatus('')
        setError('未能拆出工程明細，請換更清晰文件或人手輸入')
        return
      }

      setLines((prev) => {
        const hasReal = prev.some((l) => l.description.trim())
        if (ocrMode === 'replace' || !hasReal) return drafted
        const cleaned = prev.filter((l) => l.description.trim())
        return [...cleaned, ...drafted]
      })

      if (json.title?.trim() && !title.trim()) {
        setTitle(json.title.trim())
      }
      if (json.notes?.trim()) {
        setNotes((prev) => {
          const add = json.notes!.trim()
          if (!prev.trim()) return add
          if (prev.includes(add)) return prev
          return `${prev.trim()}\n${add}`.slice(0, 800)
        })
      }

      setOcrWarnings(json.warnings || [])
      setOcrStatus(
        `已填入 ${drafted.length} 行草稿（琥珀色；單價多為 0，請核對後儲存）`
      )
    } catch (err) {
      setOcrStatus('')
      if (err instanceof Error && err.name === 'AbortError') {
        setError('AI 拆解逾時，請人手輸入或縮減頁數')
      } else {
        setError(err instanceof Error ? err.message : 'AI 拆解失敗')
      }
    } finally {
      setOcrBusy(false)
    }
  }

  function onCustomerPick(id: string) {
    setCustomerId(id)
    const found = customers.find((c) => c.id === id)
    if (found) {
      setCustomerName(found.name)
      setCustomerPhone(found.phone || '')
      setCustomerCompany(found.companyName || '')
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    if (!percentOk || !remainderOk) {
      setError(
        !remainderOk
          ? '前幾期合計已超過報價總額，請調低百分比或金額'
          : `付款期數百分比合計須為 100%（目前 ${percentSum}%）`
      )
      return
    }
    const formData = new FormData(e.currentTarget)
    formData.set('linesJson', JSON.stringify(lines))
    formData.set('installmentsJson', JSON.stringify(applyRemainder(installments, total)))
    startTransition(async () => {
      try {
        await action(formData)
      } catch (err) {
        if (isRedirectError(err)) throw err
        setError(err instanceof Error ? err.message : '儲存失敗')
      }
    })
  }

  const inputClass =
    'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base outline-none focus:border-zinc-900 sm:text-sm'

  return (
    <form onSubmit={onSubmit} className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="grid gap-4">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            報價標題
          </label>
          <input
            name="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={inputClass}
            required
            placeholder="地點+內容簡述（如 中環海濱-舞台搭建）"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            本公司負責人
          </label>
          <select
            name="ownerId"
            value={ownerId}
            onChange={(e) => setOwnerId(e.target.value)}
            className={inputClass}
            required
          >
            {staff.length === 0 ? <option value="">（尚無用戶）</option> : null}
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.role}
                {s.phoneDigits ? ` · ${s.phoneDigits}` : ''}
              </option>
            ))}
          </select>
          {selectedOwner ? (
            <p className="mt-1 text-xs text-zinc-500">
              文件顯示：{selectedOwner.name}
              {selectedOwner.phoneDigits ? `／${selectedOwner.phoneDigits}` : ''}
              ／{selectedOwner.email}
            </p>
          ) : null}
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            客戶聯絡人（可選）
          </label>
          <select value={customerId} onChange={(e) => onCustomerPick(e.target.value)} className={inputClass}>
            <option value="">新聯絡人／手填</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyName ? `${c.companyName} · ${c.name}` : c.name}
              </option>
            ))}
          </select>
          <input type="hidden" name="customerId" value={customerId} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
              聯絡人姓名
            </label>
            <input
              name="customerName"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className={inputClass}
              placeholder="姓名"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
              電話
            </label>
            <input
              name="customerPhone"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className={inputClass}
              placeholder="8529xxxxxxx"
              inputMode="tel"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            公司名稱
          </label>
          <input
            name="customerCompany"
            value={customerCompany}
            onChange={(e) => setCustomerCompany(e.target.value)}
            className={inputClass}
            placeholder="客戶公司"
          />
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-dashed border-amber-200 bg-amber-50/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-amber-900">由文件拆解工程（AI 草稿）</div>
            <p className="mt-0.5 text-[11px] text-amber-800/80">
              客戶清單／規格／截圖／PDF → 拆成明細草稿。單價預設 0（文件無明確價錢唔亂填），儲存前請核對。
            </p>
          </div>
          <label
            className={`relative inline-flex cursor-pointer items-center overflow-hidden rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white ${
              ocrBusy || pending ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            <span>{ocrBusy ? '辨識中…' : '上載 PDF／圖'}</span>
            <input
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/jpg,image/webp,.pdf,.png,.jpg,.jpeg,.webp"
              multiple
              disabled={ocrBusy || pending}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              onChange={(e) => {
                const picked = Array.from(e.target.files || [])
                e.target.value = ''
                if (!picked.length) return
                void runScopeOcr(picked)
              }}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] text-zinc-600">
          <label className="inline-flex items-center gap-1.5">
            <input
              type="radio"
              name="ocrMode"
              checked={ocrMode === 'append'}
              onChange={() => setOcrMode('append')}
              disabled={ocrBusy}
            />
            附加到現有明細
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="radio"
              name="ocrMode"
              checked={ocrMode === 'replace'}
              onChange={() => setOcrMode('replace')}
              disabled={ocrBusy}
            />
            取代全部明細
          </label>
        </div>
        {ocrStatus ? <p className="text-xs text-amber-900">{ocrStatus}</p> : null}
        {ocrWarnings.length ? (
          <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-amber-900/90">
            {ocrWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">明細行</label>
          <button
            type="button"
            onClick={() =>
              setLines((prev) => [...prev, { description: '', quantity: 1, unitPrice: 0 }])
            }
            className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-700"
          >
            加一行
          </button>
        </div>
        <div className="space-y-3">
          {lines.map((line, index) => (
            <div
              key={index}
              className={`space-y-2 rounded-xl border p-3 ${
                line.fromAi
                  ? 'border-amber-300 bg-amber-50'
                  : 'border-zinc-100 bg-zinc-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                {line.fromAi ? (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    AI 草稿
                  </span>
                ) : (
                  <span className="text-[10px] text-zinc-400"> </span>
                )}
              </div>
              <input
                value={line.description}
                onChange={(e) => updateLine(index, { description: e.target.value })}
                className={inputClass}
                placeholder="工作項目說明"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={displayNumber(line.quantity, false)}
                  onChange={(e) =>
                    updateLine(index, { quantity: parseNumberInput(e.target.value) })
                  }
                  onFocus={(e) => e.currentTarget.select()}
                  className={inputClass}
                  placeholder="數量"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={displayNumber(line.unitPrice)}
                  onChange={(e) =>
                    updateLine(index, { unitPrice: parseNumberInput(e.target.value) })
                  }
                  onFocus={(e) => e.currentTarget.select()}
                  className={inputClass}
                  placeholder="單價"
                />
                <button
                  type="button"
                  onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                  className="rounded-xl text-sm font-semibold text-red-600"
                  disabled={lines.length <= 1}
                >
                  刪除
                </button>
              </div>
              <div className="text-right text-xs text-zinc-500">
                小計 {formatHkd((Number(line.quantity) || 0) * (Number(line.unitPrice) || 0))}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 text-right text-sm font-semibold text-zinc-900">合計 {formatHkd(total)}</div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          備註／項目詳情 Remarks / Project Details
        </label>
        <textarea
          name="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className={`${inputClass} bg-zinc-50`}
          placeholder="顯示於報價單付款期數上方（項目詳情、現場安排等）"
        />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            付款期數 Payment Schedule
          </label>
          <button
            type="button"
            onClick={() => setInstallments((prev) => addInstallmentBeforeFinal(prev, total))}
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
                  isFinal ? 'border-emerald-200 bg-emerald-50/60' : 'border-zinc-100 bg-zinc-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    value={item.label}
                    onChange={(e) =>
                      setInstallments((prev) => setInstallmentLabel(prev, index, e.target.value))
                    }
                    className={inputClass}
                    placeholder={isFinal ? '尾期名稱（如：完工／尾數）' : '期數名稱（如：訂金）'}
                  />
                  {!isFinal ? (
                    <button
                      type="button"
                      onClick={() =>
                        setInstallments((prev) => removeInstallment(prev, index, total))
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
                        setInstallments((prev) =>
                          setInstallmentPercent(prev, index, parseNumberInput(e.target.value), total)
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
                        setInstallments((prev) =>
                          setInstallmentAmount(prev, index, parseNumberInput(e.target.value), total)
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

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          條款及細則 Terms &amp; Conditions
        </label>
        <textarea
          name="terms"
          value={terms}
          onChange={(e) => setTerms(e.target.value)}
          rows={4}
          className={`${inputClass} text-[13px] leading-5`}
          placeholder="工程範圍、保固、工期、責任條款等（文件上以較細字顯示）"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          付款方法
        </label>
        <textarea
          name="paymentMethod"
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value)}
          rows={3}
          className={inputClass}
          placeholder="銀行轉帳資料、支票抬頭等"
        />
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <button
        type="submit"
        disabled={pending || !percentOk || !remainderOk}
        className="w-full rounded-xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
      >
        {pending ? '儲存中…' : submitLabel}
      </button>
    </form>
  )
}
