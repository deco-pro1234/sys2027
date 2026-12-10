'use client'

/** Finance+ only UI: opt-in to stamp company signature template onto PDF. */
export default function IncludeCompanySignatureToggle({
  checked,
  onChange,
  disabled,
  hasTemplate,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  hasTemplate: boolean
}) {
  return (
    <label className="no-print flex cursor-pointer items-start gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-800">
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 rounded border-zinc-300"
        checked={checked}
        disabled={disabled || !hasTemplate}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="font-semibold">加入公司簽名／蓋印</span>
        <span className="mt-0.5 block text-xs font-normal text-zinc-500">
          {hasTemplate
            ? '勾選後會將「公司資料 → 簽名範本」套入本文件我方簽名位置（僅財務員／管理員可見此選項）。'
            : '尚未上載公司簽名範本。請到「設定 → 本公司資料」上載後再使用。'}
        </span>
      </span>
    </label>
  )
}
