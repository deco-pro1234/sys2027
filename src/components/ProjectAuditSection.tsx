export type ProjectAuditEventView = {
  id: string
  summary: string
  createdAtLabel: string
  actorName: string | null
}

export default function ProjectAuditSection({
  events,
}: {
  events: ProjectAuditEventView[]
}) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-zinc-900">系統審計</h2>
      {events.length === 0 ? (
        <p className="mt-2 text-sm text-zinc-500">尚無紀錄</p>
      ) : (
        <ul className="mt-3 space-y-2 text-sm">
          {events.map((e) => (
            <li key={e.id} className="rounded-xl bg-zinc-50 px-3 py-2">
              <div className="font-medium text-zinc-900">{e.summary}</div>
              <div className="text-xs text-zinc-500">
                {e.createdAtLabel}
                {e.actorName ? ` · ${e.actorName}` : ''}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
