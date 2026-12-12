/** Shared submit buttons: print report + audit ZIP (form must be method=get). */
export default function AuditExportFormButtons({
  printLabel = '產生報表',
  auditLabel = '匯出完整記錄',
  scope,
  entityId,
  projectId,
}: {
  printLabel?: string
  auditLabel?: string
  scope: 'company' | 'entity' | 'project' | 'my'
  entityId?: string
  projectId?: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <button
        type="submit"
        className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
      >
        {printLabel}
      </button>
      <button
        type="submit"
        formAction="/api/finance/audit-export"
        name="scope"
        value={scope}
        className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900"
      >
        {auditLabel}
      </button>
      {entityId ? <input type="hidden" name="entityId" value={entityId} /> : null}
      {projectId ? <input type="hidden" name="projectId" value={projectId} /> : null}
      <p className="text-[11px] leading-snug text-zinc-500">
        完整記錄＝期間 ZIP（總結／明細 HTML＋CSV＋Excel＋MANIFEST＋attachments/
        完整附件）。明細「#」與資料夾前綴對應，可按帳單編號找回憑證。HTML
        可用瀏覽器另存為 PDF。
      </p>
    </div>
  )
}
