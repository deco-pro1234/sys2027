'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { createLedgerEntry } from '@/app/actions/finance'
import {
  LedgerPendingAttachments,
  uploadLedgerAttachments,
} from '@/components/LedgerAttachmentFields'
import LedgerCategoryPathSelect, {
  isCategoryPathAtLeaf,
} from '@/components/LedgerCategoryPathSelect'
import EntitySelect from '@/components/EntitySelect'
import { todayHkInput } from '@/components/finance-recurring-dates'
import {
  RECEIVABLE_INCOME_CATEGORY,
  categoryImpliesReducesReceivable,
  joinCategoryPath,
  type LedgerCategoryNode,
} from '@/lib/ledger-categories'
import { runLedgerReceiptOcr } from '@/lib/finance/ledger-receipt-ocr'
import FxRateField from '@/components/FxRateField'

export type LedgerProjectOption = { id: string; code: string; title: string }
export type LedgerEntityOption = { id: string; label: string; depth: number }

function fieldClass(ai?: boolean) {
  return [
    'w-full rounded-xl border px-3 py-2.5',
    ai ? 'border-amber-300 bg-amber-50' : 'border-zinc-200 bg-white',
  ].join(' ')
}

export default function LedgerEntryForm({
  projects,
  incomeCategoryTree,
  expenseCategoryTree,
  defaultProjectId = '',
  lockProject = false,
  defaultType = 'EXPENSE',
  lockType = false,
  aiModuleActive = true,
  entityOptions = [],
  defaultEntityId = '',
  fundPoolOptions = [],
  multiCurrencyOn = false,
  currencyOptions = ['HKD'],
  baseCurrency = 'HKD',
  defaultCurrency = 'HKD',
  onCreated,
}: {
  projects: LedgerProjectOption[]
  incomeCategoryTree: LedgerCategoryNode[]
  expenseCategoryTree: LedgerCategoryNode[]
  /** Pre-select project when opened from a project page. */
  defaultProjectId?: string
  /** When true, always link this project (no company toggle). */
  lockProject?: boolean
  defaultType?: 'INCOME' | 'EXPENSE'
  /** Lock type selector (e.g. finance income/expense tabs). */
  lockType?: boolean
  /** Company AI entitlement — show OCR affordance but block calls when false. */
  aiModuleActive?: boolean
  /** Soft gate: empty = entities module off or no entities; picker hidden. */
  entityOptions?: LedgerEntityOption[]
  defaultEntityId?: string
  fundPoolOptions?: string[]
  multiCurrencyOn?: boolean
  currencyOptions?: string[]
  baseCurrency?: string
  defaultCurrency?: string
  onCreated?: () => void
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>(defaultType)
  /** Selected names at each level (index 0 = L1). */
  const [pathParts, setPathParts] = useState<string[]>([])
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayHkInput())
  const [content, setContent] = useState('')
  const [note, setNote] = useState('')
  const [aiFilled, setAiFilled] = useState<{
    amount?: boolean
    date?: boolean
    content?: boolean
    note?: boolean
  }>({})
  const [aiBusyKey, setAiBusyKey] = useState<string | null>(null)
  const [linkProject, setLinkProject] = useState(Boolean(defaultProjectId) || lockProject)
  const [reducesReceivable, setReducesReceivable] = useState(false)
  const [isPayable, setIsPayable] = useState(false)
  const [reducesPayable, setReducesPayable] = useState(false)
  const [entityId, setEntityId] = useState(defaultEntityId || '')
  const [currency, setCurrency] = useState(defaultCurrency || baseCurrency || 'HKD')
  const [fundPool, setFundPool] = useState('')
  const [attachments, setAttachments] = useState<
    Array<{ key: string; file: File; displayName: string }>
  >([])

  const tree = useMemo(
    () => (type === 'INCOME' ? incomeCategoryTree : expenseCategoryTree),
    [type, incomeCategoryTree, expenseCategoryTree]
  )

  const category = joinCategoryPath(pathParts)
  const atLeaf = isCategoryPathAtLeaf(tree, pathParts)

  const projectLinked = lockProject || linkProject
  const showReduce = type === 'INCOME' && (projectLinked || Boolean(entityId))
  const showPayable = type === 'EXPENSE'
  const showReducePayable = type === 'EXPENSE' && Boolean(entityId) && !isPayable

  useEffect(() => {
    if (type === 'INCOME' && categoryImpliesReducesReceivable(category)) {
      setReducesReceivable(true)
    }
  }, [type, category])

  function onTypeChange(next: 'INCOME' | 'EXPENSE') {
    setType(next)
    setPathParts([])
    setReducesReceivable(false)
    setIsPayable(false)
  }

  async function runOcrOnFile(file: File, key: string) {
    if (!aiModuleActive) {
      setError('「AI」板塊尚未開通，無法辨識收據；請人手填寫。')
      setStatus('')
      return
    }

    setAiBusyKey(key)
    setStatus('AI 辨識收據中…')
    setError('')
    try {
      const json = await runLedgerReceiptOcr(file, {
        hintType: type,
        onProgress: setStatus,
      })

      const nextAi = { ...aiFilled }
      if (json.amount && json.amount > 0) {
        setAmount(String(json.amount))
        nextAi.amount = true
      }
      if (json.date && /^\d{4}-\d{2}-\d{2}$/.test(json.date)) {
        setDate(json.date)
        nextAi.date = true
      }
      if (json.content?.trim()) {
        setContent(json.content.trim().slice(0, 40))
        nextAi.content = true
      }
      if (json.note?.trim()) {
        setNote((prev) => {
          const summary = json.note!.trim()
          if (!prev.trim()) return summary
          if (prev.includes(summary)) return prev
          return `${prev.trim()}；${summary}`.slice(0, 280)
        })
        nextAi.note = true
      }
      setAiFilled(nextAi)
      setStatus('已用 AI 填入可識別欄位（琥珀色），請核對後儲存')
    } catch (err) {
      setStatus('')
      setError(err instanceof Error ? err.message : 'AI 辨識失敗')
    } finally {
      setAiBusyKey(null)
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setPending(true)
    setError('')
    setStatus('')
    try {
      const fd = new FormData(form)
      fd.set('type', type)
      if (!atLeaf) throw new Error('請選至末端分類（或新增子分類後再入帳）')
      fd.set('category', category)
      fd.set('amount', amount)
      fd.set('date', date)
      fd.set('content', content)
      fd.set('note', note)
      fd.set('fundPool', fundPool)
      fd.set('currency', multiCurrencyOn ? currency : baseCurrency || 'HKD')
      fd.set('linkProject', linkProject || lockProject ? '1' : '0')
      fd.set('reducesReceivable', showReduce && reducesReceivable ? '1' : '0')
      fd.set('isPayable', showPayable && isPayable ? '1' : '0')
      fd.set('reducesPayable', showReducePayable && reducesPayable ? '1' : '0')
      setStatus('儲存入帳…')
      const entryId = await createLedgerEntry(fd)
      if (attachments.length > 0) {
        await uploadLedgerAttachments(entryId, attachments, setStatus)
      }
      form.reset()
      setType(defaultType)
      setPathParts([])
      setAmount('')
      setDate(todayHkInput())
      setContent('')
      setNote('')
      setFundPool('')
      setCurrency(defaultCurrency || baseCurrency || 'HKD')
      setAiFilled({})
      setLinkProject(Boolean(defaultProjectId) || lockProject)
      setReducesReceivable(false)
      setIsPayable(false)
      setAttachments([])
      setStatus('')
      router.refresh()
      onCreated?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗')
      setStatus('')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-3 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">類型</span>
          {lockType ? (
            <>
              <input type="hidden" name="type" value={type} />
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 font-medium text-zinc-800">
                {type === 'INCOME' ? '收入' : '支出'}
              </div>
            </>
          ) : (
            <select
              name="type"
              required
              value={type}
              onChange={(e) => onTypeChange(e.target.value as 'INCOME' | 'EXPENSE')}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
            >
              <option value="EXPENSE">支出</option>
              <option value="INCOME">收入</option>
            </select>
          )}
        </label>
        <LedgerCategoryPathSelect
          tree={tree}
          pathParts={pathParts}
          onChange={setPathParts}
          label={`分類（必填 · ${type === 'INCOME' ? '收入' : '支出'}）`}
        />
        {multiCurrencyOn ? (
          <label className="block">
            <span className="mb-1 block text-xs text-zinc-500">幣種</span>
            <select
              name="currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
            >
              {currencyOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                  {c === baseCurrency ? '（本位）' : ''}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <input type="hidden" name="currency" value={baseCurrency || 'HKD'} />
        )}
        {multiCurrencyOn && currency !== baseCurrency ? (
          <FxRateField
            currency={currency}
            baseCurrency={baseCurrency}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
            labelClassName="block"
          />
        ) : null}
        <label className="block">
          <span className="mb-1 flex items-center gap-2 text-xs text-zinc-500">
            金額{multiCurrencyOn ? `（${currency}）` : '（HKD）'}
            {aiFilled.amount ? (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                AI
              </span>
            ) : null}
          </span>
          <input
            name="amount"
            type="number"
            min="0.01"
            step="0.01"
            required
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value)
              setAiFilled((s) => ({ ...s, amount: false }))
            }}
            className={fieldClass(aiFilled.amount)}
          />
        </label>
        <label className="block">
          <span className="mb-1 flex items-center gap-2 text-xs text-zinc-500">
            日期
            {aiFilled.date ? (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                AI
              </span>
            ) : null}
          </span>
          <input
            name="date"
            type="date"
            required
            value={date}
            onChange={(e) => {
              setDate(e.target.value)
              setAiFilled((s) => ({ ...s, date: false }))
            }}
            className={fieldClass(aiFilled.date)}
          />
        </label>
      </div>

      <label className="block">
        <span className="mb-1 flex items-center gap-2 text-xs text-zinc-500">
          內容（簡述來歷）
          {aiFilled.content ? (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
              AI
            </span>
          ) : null}
        </span>
        <input
          name="content"
          value={content}
          maxLength={40}
          onChange={(e) => {
            setContent(e.target.value)
            setAiFilled((s) => ({ ...s, content: false }))
          }}
          className={fieldClass(aiFilled.content)}
          placeholder="例如：訂金收款、租吊車、運輸費（約 15 字）"
        />
      </label>

      <EntitySelect
        options={entityOptions}
        defaultValue={defaultEntityId}
        onValueChange={setEntityId}
        hint="選填。關聯後會出現在該實體報表（上層會向上彙總）。收入可沖減該實體通訊錄底下項目應收；支出可沖減該實體未付應付。"
      />

      {!lockProject ? (
        <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={linkProject}
              onChange={(e) => setLinkProject(e.target.checked)}
            />
            <span>關聯項目（勾選後納入該項目結算；不勾＝公司恆常）</span>
          </label>
          {linkProject ? (
            <label className="block">
              <span className="mb-1 block text-xs text-zinc-500">項目</span>
              <select
                name="projectId"
                required={linkProject}
                defaultValue={defaultProjectId}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
              >
                <option value="">選擇項目</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.title}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      ) : (
        <input type="hidden" name="projectId" value={defaultProjectId} />
      )}

      {showReduce ? (
        <label className="flex items-start gap-2 rounded-xl border border-zinc-200 bg-white p-3 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={reducesReceivable}
            onChange={(e) => setReducesReceivable(e.target.checked)}
          />
          <span>
            {projectLinked ? '沖減項目應收（先進先出）' : '沖減實體應收（先進先出）'}
            <span className="mt-0.5 block text-xs text-zinc-500">
              由最早到期期數起自動計入已收；會計仍記一筆完整收入。
              {projectLinked
                ? '只沖本項目。'
                : '沖該實體通訊錄聯絡人底下各項目應收。'}
              分類「{RECEIVABLE_INCOME_CATEGORY}」會自動勾選。勿與同一筆「登記收款」重複。
            </span>
          </span>
        </label>
      ) : null}

      {showReducePayable ? (
        <label className="flex items-start gap-2 rounded-xl border border-zinc-200 bg-white p-3 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={reducesPayable}
            onChange={(e) => setReducesPayable(e.target.checked)}
          />
          <span>
            沖減實體應付（先進先出）
            <span className="mt-0.5 block text-xs text-zinc-500">
              按最早到期攤還該實體未付應付款（可部分付款）。不會另建新支出，避免盈虧雙計。
            </span>
          </span>
        </label>
      ) : null}

      {showPayable ? (
        <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={isPayable}
              onChange={(e) => setIsPayable(e.target.checked)}
            />
            <span>
              標記為應付款
              <span className="mt-0.5 block text-xs text-zinc-500">
                仍計入項目／公司盈虧；會列入應付清單，付清後上傳憑證並標為已付才移除。
              </span>
            </span>
          </label>
          {isPayable ? (
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-zinc-500">應付到期日（可選）</span>
              <input
                name="payableDueDate"
                type="date"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
              />
            </label>
          ) : null}
        </div>
      ) : null}

      {fundPoolOptions.length > 0 ? (
        <label className="block">
          <span className="mb-1 block text-xs text-zinc-500">
            資金池（收付來源／去向；與付款方式不同）
          </span>
          <select
            name="fundPool"
            value={fundPool}
            onChange={(e) => setFundPool(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
          >
            <option value="">（可選）</option>
            {fundPoolOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <label className="block">
        <span className="mb-1 flex items-center gap-2 text-xs text-zinc-500">
          備註
          {aiFilled.note ? (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
              AI 摘要
            </span>
          ) : null}
        </span>
        <input
          name="note"
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            setAiFilled((s) => ({ ...s, note: false }))
          }}
          className={fieldClass(aiFilled.note)}
          placeholder="較詳說明、發票號等（可與內容欄互補）"
        />
      </label>

      <LedgerPendingAttachments
        pending={attachments}
        onChange={setAttachments}
        disabled={pending}
        aiModuleActive={aiModuleActive}
        aiBusyKey={aiBusyKey}
        onAiRecognize={(file, key) => void runOcrOnFile(file, key)}
      />

      <p className="text-xs text-zinc-500">
        {lockProject
          ? '已關聯本項目。客戶款可選收入＋「沖減項目應收」，或用「登記收款」指定某一期。'
          : '勾選關聯項目＝納入該項目結算；沖減應收會按到期日由早到晚扣期數，收入帳仍記一整筆。'}{' '}
        附件同工作施工圖（PDF／圖→WebP）
        {aiModuleActive
          ? '；儲存前按「AI 辨識」可填欄（琥珀色為建議值）。入帳後只能檢視／補傳附件，金額與日期不可改。'
          : '。「AI」板塊未開通時請人手填寫。'}
      </p>

      {status ? <p className="text-xs text-amber-800">{status}</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '處理中…' : '儲存入帳'}
      </button>
    </form>
  )
}
