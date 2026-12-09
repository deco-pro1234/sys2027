'use client'

import {
  ENTITY_CONTRACT_STATUS_LABEL as STATUS_LABEL,
  type EntityContractView,
} from '@/components/entity-contract-types'

const inputClass =
  'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base sm:text-sm'

export default function EntityContractFields({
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
