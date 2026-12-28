'use client'

/** Soft-dependency picker: only render when entities module supplies options. */
export default function EntitySelect({
  name = 'entityId',
  options,
  defaultValue = '',
  label = '關聯實體',
  hint,
  required = false,
  onValueChange,
}: {
  name?: string
  options: Array<{ id: string; label: string; depth: number }>
  defaultValue?: string
  label?: string
  hint?: string
  required?: boolean
  onValueChange?: (id: string) => void
}) {
  if (!options.length) return null

  return (
    <label className="block">
      <span className="mb-1 block text-xs text-zinc-500">{label}</span>
      <select
        name={name}
        defaultValue={defaultValue}
        required={required}
        onChange={(e) => onValueChange?.(e.target.value)}
        className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm"
      >
        <option value="">{required ? '選擇實體' : '（不關聯）'}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
      {hint ? <span className="mt-1 block text-[11px] text-zinc-400">{hint}</span> : null}
    </label>
  )
}
