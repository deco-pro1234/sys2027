'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import {
  createEntityContract,
  deleteEntityContract,
  deleteEntityContractAttachment,
  updateEntityContract,
} from '@/app/actions/entities'
import IconTrash from '@/components/IconTrash'
import { prepareScheduleUploads } from '@/lib/media/client-webp'

export type EntityContractAttachmentView = {
  id: string
  fileUrl: string
  fileName: string | null
  sourceName: string | null
}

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

async function uploadContractFiles(entityId: string, contractId: string, files: File[]) {
  if (!files.length) return
  const prepared = await prepareScheduleUploads(files)
  if (!prepared.length) throw new Error('轉檔失敗')
  const res = await fetch('/api/entities/attachments', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      entityId,
      entityContractId: contractId,
      files: prepared.map((p) => ({
        ...p,
        displayName: p.sourceName.replace(/\.[^.]+$/, ''),
      })),
    }),
  })
  const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null
  if (!res.ok || json?.ok === false) throw new Error(json?.error || `上傳失敗 HTTP ${res.status}`)
}

export default function EntityContractsPanel({
  entityId,
  contracts,
  canEdit,
}: {
  entityId: string
  contracts: EntityContractView[]
  canEdit: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [openForm, setOpenForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  function run(fn: () => Promise<void>) {
    setError('')
    startTransition(async () => {
      try {
        await fn()
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : '操作失敗')
      }
    })
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">合約</h2>
          <p className="mt-1 text-xs text-zinc-500">
            實體合約紀錄與附件。不會自動產生 Ledger／應收。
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
              setOpenForm(false)
            })
          }}
        >
          <ContractFields />
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {pending ? '儲存中…' : '建立'}
          </button>
        </form>
      ) : null}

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
                          <IconTrash className="h-4 w-4" />
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {c.attachments.length > 0 ? (
                    <ul className="mt-2 space-y-1 text-xs">
                      {c.attachments.map((a) => (
                        <li key={a.id} className="flex items-center justify-between gap-2">
                          <a
                            href={a.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="underline text-zinc-800"
                          >
                            {a.sourceName || a.fileName || a.id}
                          </a>
                          {canEdit ? (
                            <button
                              type="button"
                              disabled={pending}
                              className="text-red-700"
                              onClick={() =>
                                run(() => deleteEntityContractAttachment(entityId, c.id, a.id))
                              }
                            >
                              刪除
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}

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
                            await uploadContractFiles(entityId, c.id, files)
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
}: {
  defaults?: Partial<{
    title: string
    counterparty: string
    status: EntityContractView['status']
    startAt: string
    endAt: string
    note: string
  }>
}) {
  return (
    <div className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1 block text-xs font-medium text-zinc-500">標題</span>
        <input
          name="title"
          required
          defaultValue={defaults?.title || ''}
          className={inputClass}
          placeholder="例如：場地租約 2026"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">對方</span>
          <input
            name="counterparty"
            defaultValue={defaults?.counterparty || ''}
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">狀態</span>
          <select name="status" defaultValue={defaults?.status || 'DRAFT'} className={inputClass}>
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
            defaultValue={defaults?.startAt || ''}
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">結束</span>
          <input
            type="date"
            name="endAt"
            defaultValue={defaults?.endAt || ''}
            className={inputClass}
          />
        </label>
      </div>
      <label className="block text-sm">
        <span className="mb-1 block text-xs font-medium text-zinc-500">備註</span>
        <textarea name="note" rows={2} defaultValue={defaults?.note || ''} className={inputClass} />
      </label>
    </div>
  )
}
