'use client'

import { SCHEDULE_KINDS } from '@/lib/schedule'

const inputClass =
  'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base sm:text-sm'

export default function ProjectScheduleFields({
  defaults,
}: {
  defaults?: Partial<{
    kind: string
    title: string
    location: string
    notes: string
    startsAt: string
    endsAt: string
  }>
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">類型</span>
          <select name="kind" defaultValue={defaults?.kind || 'SET'} className={inputClass} required>
            {SCHEDULE_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">工作名稱</span>
          <input
            name="title"
            required
            defaultValue={defaults?.title || ''}
            placeholder="例如：主舞台 Set／拆場"
            className={inputClass}
          />
        </label>
      </div>
      <label className="block text-sm">
        <span className="mb-1 block text-xs font-medium text-zinc-500">地點</span>
        <input
          name="location"
          defaultValue={defaults?.location || ''}
          placeholder="場館／廳號／裝台位置"
          className={inputClass}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">開始（香港時間）</span>
          <input
            type="datetime-local"
            name="startsAt"
            required
            defaultValue={defaults?.startsAt || ''}
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-zinc-500">結束（可留空）</span>
          <input
            type="datetime-local"
            name="endsAt"
            defaultValue={defaults?.endsAt || ''}
            className={inputClass}
          />
        </label>
      </div>
      <p className="text-[11px] text-zinc-500">規則：開始時間不能晚於結束時間（結束可留空）。</p>
      <label className="block text-sm">
        <span className="mb-1 block text-xs font-medium text-zinc-500">詳情／內容</span>
        <textarea
          name="notes"
          rows={3}
          defaultValue={defaults?.notes || ''}
          placeholder="人手、物料、注意事項…"
          className={inputClass}
        />
      </label>
    </div>
  )
}

