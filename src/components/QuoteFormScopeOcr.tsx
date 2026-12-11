'use client'

import { useState } from 'react'
import { prepareScheduleUploads } from '@/lib/media/client-webp'
import type { QuoteFormLine } from '@/components/quote-form-types'
import { buildQuoteTitle, inferProjectBrief } from '@/lib/quote-title'

type ScopeOcrResultMeta = {
  title?: string | null
  notes?: string | null
  workDate?: string | null
  location?: string | null
  projectBrief?: string | null
  contactName?: string | null
}

type Props = {
  aiModuleActive: boolean
  formPending: boolean
  /** Current title — OCR rebuilds structured title when recognition succeeds. */
  title: string
  workDate: string
  location: string
  /** Form contact name used when OCR has no contact. */
  contactName: string
  hasLineDescriptions: boolean
  onError: (message: string) => void
  onApplyMeta: (meta: ScopeOcrResultMeta) => void
  onApplyLines: (drafted: QuoteFormLine[], mode: 'append' | 'replace') => void
}

export default function QuoteFormScopeOcr({
  aiModuleActive,
  formPending,
  title,
  workDate,
  location,
  contactName,
  hasLineDescriptions,
  onError,
  onApplyMeta,
  onApplyLines,
}: Props) {
  const [ocrStatus, setOcrStatus] = useState('')
  const [ocrWarnings, setOcrWarnings] = useState<string[]>([])
  const [ocrBusy, setOcrBusy] = useState(false)
  const [ocrMode, setOcrMode] = useState<'append' | 'replace'>('append')
  const [ocrPasteText, setOcrPasteText] = useState('')
  const [ocrSuccessHint, setOcrSuccessHint] = useState('')

  async function runScopeOcr(files: File[]) {
    if (!aiModuleActive) {
      onError('「AI」板塊尚未開通，無法自動拆解工程範圍；請人手輸入明細。')
      return
    }
    const pasted = ocrPasteText.trim()
    if (!files.length && !pasted) {
      onError('請貼上 WhatsApp／清單文字，或上載截圖／PDF')
      return
    }
    setOcrBusy(true)
    onError('')
    setOcrWarnings([])
    setOcrSuccessHint('')
    setOcrStatus(files.length ? '轉檔中…' : 'AI 拆解文字…')
    try {
      let pages: Array<{ dataBase64: string; mimeType: string }> = []
      if (files.length) {
        const prepared = await prepareScheduleUploads(
          files,
          (msg) => setOcrStatus(`轉檔：${msg}`),
          {
            maxEdge: 2000,
            jpegQuality: 0.88,
            skipCompressUnderBytes: 2.5 * 1024 * 1024,
          }
        )
        pages = prepared.slice(0, 4)
        if (!pages.length && !pasted) throw new Error('轉檔失敗：沒有可辨識頁面')
      }

      setOcrStatus(
        pages.length
          ? `AI 抄錄＋拆解工程範圍（${pages.length} 頁${pasted ? '＋文字' : ''}）…`
          : 'AI 拆解貼上文字…'
      )
      const controller = new AbortController()
      const timer = window.setTimeout(() => controller.abort(), 120000)
      let res: Response
      try {
        res = await fetch('/api/quotes/scope-ocr', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: pasted || undefined,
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
        detail?: string
        title?: string | null
        notes?: string | null
        workDate?: string | null
        location?: string | null
        projectBrief?: string | null
        contactName?: string | null
        lines?: Array<{
          description?: string
          quantity?: number
          unitPrice?: number
        }>
        warnings?: string[]
        partial?: boolean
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

      const warnList = json.warnings || []
      setOcrWarnings(warnList)

      const nextWorkDate =
        /^\d{4}-\d{2}-\d{2}$/.test(String(json.workDate || '').trim())
          ? String(json.workDate).trim()
          : workDate.trim() || null
      const nextLocation = json.location?.trim() || location.trim() || null
      const nextContact =
        json.contactName?.trim() || contactName.trim() || null
      const nextBrief = inferProjectBrief({
        projectBrief: json.projectBrief,
        title: json.title,
        location: nextLocation,
        contactName: nextContact,
      })
      const composedTitle = buildQuoteTitle({
        workDate: nextWorkDate,
        location: nextLocation,
        contactName: nextContact,
        projectBrief: nextBrief,
      })

      onApplyMeta({
        title: composedTitle || json.title?.trim() || undefined,
        notes: json.notes?.trim() || undefined,
        workDate:
          /^\d{4}-\d{2}-\d{2}$/.test(String(json.workDate || '').trim()) &&
          !workDate.trim()
            ? String(json.workDate).trim()
            : undefined,
        location:
          json.location?.trim() && !location.trim()
            ? json.location.trim()
            : undefined,
        projectBrief: nextBrief || undefined,
        contactName: json.contactName?.trim() || undefined,
      })

      if (!drafted.length) {
        setOcrStatus('')
        setOcrSuccessHint(
          json.title || json.notes
            ? '已填入標題／備註；未見分項工程，請人手加明細或補貼項目清單'
            : ''
        )
        onError(
          json.title || json.notes
            ? ''
            : warnList.length
              ? '未能拆出工程明細（見下方提醒）。可再補項目清單，或人手輸入。'
              : '未能拆出工程明細，請補貼項目清單或人手輸入'
        )
        return
      }

      onApplyLines(drafted, ocrMode === 'replace' || !hasLineDescriptions ? 'replace' : 'append')

      const pendingPrice = drafted.filter((l) => !(l.unitPrice > 0)).length
      setOcrSuccessHint(
        [
          `已匯入 ${drafted.length} 行 AI 草稿`,
          pendingPrice ? `（${pendingPrice} 行價錢待填）` : '',
          warnList.length ? ` · ${warnList.length} 則提醒` : '',
        ].join('')
      )

      setOcrStatus('')
    } catch (err) {
      setOcrStatus('')
      setOcrSuccessHint('')
      if (err instanceof Error && err.name === 'AbortError') {
        onError('AI 拆解逾時，請貼文字／縮減頁數或人手輸入')
      } else {
        onError(err instanceof Error ? err.message : 'AI 拆解失敗')
      }
    } finally {
      setOcrBusy(false)
    }
  }

  return (
    <div
      className={`space-y-2 rounded-xl border border-dashed p-3 ${
        aiModuleActive
          ? 'border-amber-200 bg-amber-50/40'
          : 'border-zinc-200 bg-zinc-50'
      }`}
    >
      <div>
        <div
          className={`text-xs font-semibold ${
            aiModuleActive ? 'text-amber-900' : 'text-zinc-700'
          }`}
        >
          由文件／WhatsApp 拆解工程（AI 草稿）
          {!aiModuleActive ? ' · 未開通' : ''}
        </div>
        <p
          className={`mt-0.5 text-[11px] ${
            aiModuleActive ? 'text-amber-800/80' : 'text-zinc-500'
          }`}
        >
          {aiModuleActive
            ? '可貼文字、上載截圖／PDF（最多 4 張），或兩者一齊。辨識後標題自動組成：施工日期（如 16/12）／施工地點／聯絡人／工程簡述。單價無明示則為 0（價錢待填），儲存前請核對。'
            : '此為付費 AI 功能預覽。開通「AI」板塊後即可自動拆解工程範圍；現可人手輸入明細。'}
        </p>
      </div>
      <textarea
        value={ocrPasteText}
        onChange={(e) => setOcrPasteText(e.target.value)}
        disabled={ocrBusy || formPending || !aiModuleActive}
        rows={4}
        className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 disabled:opacity-60"
        placeholder="可貼 WhatsApp／清單文字（多則訊息可一次貼埋）…"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={
            ocrBusy || formPending || !aiModuleActive || !ocrPasteText.trim()
          }
          onClick={() => void runScopeOcr([])}
          className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          {ocrBusy ? '辨識中…' : '用文字拆解'}
        </button>
        <label
          className={`relative inline-flex cursor-pointer items-center overflow-hidden rounded-lg border border-zinc-900 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-900 ${
            ocrBusy || formPending || !aiModuleActive
              ? 'pointer-events-none opacity-50'
              : ''
          }`}
        >
          <span>{ocrBusy ? '辨識中…' : '上載截圖／PDF'}</span>
          <input
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/jpg,image/webp,.pdf,.png,.jpg,.jpeg,.webp"
            multiple
            disabled={ocrBusy || formPending || !aiModuleActive}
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
      {ocrSuccessHint ? (
        <p className="text-xs font-medium text-emerald-800">{ocrSuccessHint}</p>
      ) : null}
      {ocrWarnings.length ? (
        <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-amber-900/90">
          {ocrWarnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
