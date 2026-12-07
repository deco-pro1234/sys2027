'use client'

export default function PrintButton({
  label = '列印／儲存為 PDF Print / Save PDF',
}: {
  label?: string
}) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white"
    >
      {label}
    </button>
  )
}
