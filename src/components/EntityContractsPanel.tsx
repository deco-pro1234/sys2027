'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import {
  applyEntityContractOcr,
  createEntityContract,
  deleteEntityContract,
  deleteEntityContractAttachment,
  updateEntityContract,
} from '@/app/actions/entities'
import EntityAttachmentGallery, {
  type EntityAttachmentThumb,
} from '@/components/EntityAttachmentGallery'
import {
  runEntityDocOcr,
  uploadEntityScopedFiles,
} from '@/lib/entity-attachment-upload'

export type EntityContractAttachmentView = EntityAttachmentThumb

export type EntityContractView = {
  id: string
  title: string
  counterparty: string | null
  status: 'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED'
  startAtInput: string
  endAtInput: string
  startAtLabel: string | null
  endAtLabel: string | null
  note: string | null
  attachments: EntityContractAttachmentView[]
}

const inputClass =
  'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base sm:text-sm'

const STATUS_LABEL: Record<EntityContractView['status'], string> = {
  DRAFT: '草稿',
  ACTIVE: '生效',
  EXPIRED: '已到期',
  TERMINATED: '已終止',
}

export default function EntityContractsPanel({
  entityId,
  contracts,
  canEdit,
  aiModuleActive = false,
}: {
  entityId: string
  contracts: EntityContractView[]
  canEdit: boolean
  aiModuleActive?: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [openForm, setOpenForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [aiBusyId, setAiBusyId] = useState<string | null>(null)
  const [createDraft, setCreateDraft] = useState({
    title: '',
    counterparty: '',
    status: 'DRAFT' as EntityContractView['status'],
    startAt: '',
    endAt: '',
    note: '',
  })

  function run(fn: () => Promise<void>) {
    setError('')
    setStatus('')
    startTransition(async () => {
      try {
        await fn()
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : '操作失敗')
      }
    })
  }

  async function ocrCreateFile(file: File) {
    if (!aiModuleActive) {
      setError('「AI」板塊尚未開通，無法辨識')
      return
    }
    setAiBusyId('create')
    setError('')
    try {
      const json = await runEntityDocOcr({
        kind: 'contract',
        file,
        onStatus: setStatus,
      })
      setCreateDraft((d) => ({
        ...d,
        title: String(json.title || d.title),
        counterparty: String(json.counterparty || d.counterparty),
        startAt: String(json.startAt || d.startAt),
        endAt: String(json.endAt || d.endAt),
        note: String(json.note || d.note),
      }))
      setStatus('已套用 AI 辨識到表單（請核對後建立）')
    } catch (err) {
      setError(err instanceof Error ? err.message : '辨識失敗')
      setStatus('')
    } finally {
      setAiBusyId(null)
    }
  }

  async function ocrSavedAttachment(contractId: string, att: EntityAttachmentThumb) {
    if (!aiModuleActive) {
      setError('「AI」板塊尚未開通，無法辨識')
      return
    }
    setAiBusyId(att.id)
    setError('')
    setStatus('AI 辨識中…')
    try {
      const imgRes = await fetch(att.fileUrl || `/api/entities/attachments/${att.id}`, {
        credentials: 'same-origin',
      })
      if (!imgRes.ok) throw new Error('無法讀取附件')
      const blob = await imgRes.blob()
      const file = new File([blob], att.fileName || att.sourceName || 'contract.webp', {
        type: blob.type || 'image/webp',
      })
      const json = await runEntityDocOcr({ kind: 'contract', file, onStatus: setStatus })
      await applyEntityContractOcr(entityId, contractId, {
        title: String(json.title || '') || undefined,
        counterparty: String(json.counterparty || '') || undefined,
        startAt: String(json.startAt || '') || undefined,
        endAt: String(json.endAt || '') || undefined,
        note: String(json.note || '') || undefined,
      })
      setStatus('已套用 AI 辨識結果')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '辨識失敗')
      setStatus('')
    } finally {
      setAiBusyId(null)
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">合約</h2>
          <p className="mt-1 text-xs text-zinc-500">
            實體合約紀錄與附件（可 AI 辨識填欄）。不會自動產生 Ledger／應收。
          </p>
        </div>
        {canEdit ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => setOpenForm((v) => !v)}
            className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {openForm ? '收起' : '＋ 新增合約'}
          </button>
        ) : null}
      </div>

      {canEdit && openForm ? (
        <form
          className="mt-3 space-y-3 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/80 p-3"
          onSubmit={(e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            run(async () => {
              await createEntityContract(entityId, fd)
              e.currentTarget.reset()
              setCreateDraft({
                title: '',
                counterparty: '',
                status: 'DRAFT',
                startAt: '',
                endAt: '',
                note: '',
              })
              setOpenForm(false)
            })
          }}
        >
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex cursor-pointer items-center rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 font-semibold text-amber-900">
              {aiBusyId === 'create' ? '辨識中…' : 'AI 辨識填表（PDF／圖）'}
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/jpg,image/webp,.pdf,.png,.jpg,.jpeg,.webp"
                className="hidden"
                disabled={pending || aiBusyId === 'create' || !aiModuleActive}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void ocrCreateFile(file)
                }}
              />
            </label>
            {!aiModuleActive ? (
              <span className="text-zinc-500">AI 板塊未開通</span>
            ) : null}
          </div>
          <ContractFields
            values={createDraft}
            onChange={setCreateDraft}
          />
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {pending ? '儲存中…' : '建立'}
          </button>
        </form>
      ) : null}

      {status ? <p className="mt-2 text-xs text-amber-800">{status}</p> : null}
      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}

      {contracts.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">尚無合約</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {contracts.map((c) => (
            <li key={c.id} className="rounded-xl border border-zinc-100 p-3">
              {editingId === c.id && canEdit ? (
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const fd = new FormData(e.currentTarget)
                    run(async () => {
                      await updateEntityContract(entityId, c.id, fd)
                      setEditingId(null)
                    })
                  }}
                >
                  <ContractFields
                    defaults={{
                      title: c.title,
                      counterparty: c.counterparty || '',
                      status: c.status,
                      startAt: c.startAtInput,
                      endAt: c.endAtInput,
                      note: c.note || '',
                    }}
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={pending}
                      className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      儲存
                    </button>
                    <button
                      type="button"
                      className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-700"
                      onClick={() => setEditingId(null)}
                    >
                      取消
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-zinc-900">
                        {c.title}
                        <span className="ml-2 text-xs font-semibold text-zinc-500">
                          {STATUS_LABEL[c.status]}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-zinc-500">
                        {c.counterparty ? `對方 ${c.counterparty}` : '未填對方'}
                        {c.startAtLabel || c.endAtLabel
                          ? ` · ${c.startAtLabel || '—'} → ${c.endAtLabel || '—'}`
                          : ''}
                        {c.note ? ` · ${c.note}` : ''}
                      </div>
                    </div>
                    {canEdit ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          className="rounded-lg border border-zinc-200 px-2 py-1 text-xs font-semibold text-zinc-700"
                          onClick={() => setEditingId(c.id)}
                        >
                          編輯
                        </button>
                        <button
                          type="button"
                          disabled={pending}
                          aria-label="刪除"
                          onClick={() => {
                            if (!confirm('刪除此合約及附件？')) return
                            run(() => deleteEntityContract(entityId, c.id))
                          }}
                          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 disabled:opacity-50"
                        >
                          刪除
                        </button>
                      </div>
                    ) : null}
                  </div>

                  <EntityAttachmentGallery
                    attachments={c.attachments}
                    canManage={canEdit}
                    aiEnabled={aiModuleActive}
                    aiBusyId={aiBusyId}
                    onAi={(att) => void ocrSavedAttachment(c.id, att)}
                    onDelete={(attachmentId) =>
                      run(() =>
                        deleteEntityContractAttachment(entityId, c.id, attachmentId)
                      )
                    }
                  />

                  {canEdit ? (
                    <label className="mt-2 inline-flex cursor-pointer items-center rounded-lg border border-zinc-200 px-2 py-1 text-xs font-semibold text-zinc-700">
                      上載附件
                      <input
                        type="file"
                        accept="application/pdf,image/png,image/jpeg,image/jpg,image/webp,.pdf,.png,.jpg,.jpeg,.webp"
                        multiple
                        className="hidden"
                        disabled={pending}
                        onChange={(e) => {
                          const files = Array.from(e.target.files || [])
                          e.target.value = ''
                          if (!files.length) return
                          run(async () => {
                            await uploadEntityScopedFiles({
                              entityId,
                              entityContractId: c.id,
                              files,
                              onStatus: setStatus,
                            })
                          })
                        }}
                      />
                    </label>
                  ) : null}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ContractFields({
  defaults,
  values,
  onChange,
}: {
  defaults?: Partial<{
    title: string
    counterparty: string
    status: EntityContractView['status']
    startAt: string
    endAt: string
    note: string
  }>
  values?: {
    title: string
    counterparty: string
    status: EntityContractView['status']
    startAt: string
    endAt: string
    note: string
  }
  onChange?: (next: {
    title: string
    counterparty: string
    status: EntityContractView['status']
    startAt: string
    endAt: string
    note: string
  }) => void
}) {
  const controlled = Boolean(values && onChange)
  return (
    <div className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1 block text-xs font-medium text-zinc-500">標題</span>
        <input
          name="title"
          required
          {...(controlled
            ? {
                value: values!.title,
                onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                  onChange!({ ...values!, title: e.target.value }),
              }
            : { defaultValue: defaults?.title || '' })}
          className={inputClass}
          placeholder="例如：場地租約 2026"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">對方</span>
          <input
            name="counterparty"
            {...(controlled
              ? {
                  value: values!.counterparty,
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                    onChange!({ ...values!, counterparty: e.target.value }),
                }
              : { defaultValue: defaults?.counterparty || '' })}
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">狀態</span>
          <select
            name="status"
            {...(controlled
              ? {
                  value: values!.status,
                  onChange: (e: React.ChangeEvent<HTMLSelectElement>) =>
                    onChange!({
                      ...values!,
                      status: e.target.value as EntityContractView['status'],
                    }),
                }
              : { defaultValue: defaults?.status || 'DRAFT' })}
            className={inputClass}
          >
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">開始</span>
          <input
            type="date"
            name="startAt"
            {...(controlled
              ? {
                  value: values!.startAt,
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                    onChange!({ ...values!, startAt: e.target.value }),
                }
              : { defaultValue: defaults?.startAt || '' })}
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">結束</span>
          <input
            type="date"
            name="endAt"
            {...(controlled
              ? {
                  value: values!.endAt,
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                    onChange!({ ...values!, endAt: e.target.value }),
                }
              : { defaultValue: defaults?.endAt || '' })}
            className={inputClass}
          />
        </label>
      </div>
      <label className="block text-sm">
        <span className="mb-1 block text-xs font-medium text-zinc-500">備註</span>
        <textarea
          name="note"
          rows={2}
          {...(controlled
            ? {
                value: values!.note,
                onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  onChange!({ ...values!, note: e.target.value }),
              }
            : { defaultValue: defaults?.note || '' })}
          className={inputClass}
        />
      </label>
    </div>
  )
}
