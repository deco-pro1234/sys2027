/** Shared project／entity labels for WhatsApp digests & event notify. */

export type ProjectRef = { code: string; title?: string | null } | null | undefined
export type EntityRef = { name: string; code?: string | null } | null | undefined

export function formatEntityLabel(entity: EntityRef): string | null {
  if (!entity?.name) return null
  return entity.code ? `${entity.name}（${entity.code}）` : entity.name
}

export function formatProjectLabel(project: ProjectRef): string | null {
  if (!project?.code) return null
  const title = project.title?.trim()
  return title ? `${project.code} ${title}` : project.code
}

/** Compact inline: `P-012 某某 · 甲公司（A）` — omit missing parts. */
export function formatRelationInline(opts: {
  project?: ProjectRef
  entity?: EntityRef
}): string {
  const parts: string[] = []
  const proj = formatProjectLabel(opts.project)
  const ent = formatEntityLabel(opts.entity)
  if (proj) parts.push(proj)
  if (ent) parts.push(ent)
  return parts.join(' · ')
}

/** Explicit lines: `關聯項目：…` / `關聯實體：…` — omit missing. */
export function formatRelationLines(opts: {
  project?: ProjectRef
  entity?: EntityRef
}): string[] {
  const lines: string[] = []
  const proj = formatProjectLabel(opts.project)
  const ent = formatEntityLabel(opts.entity)
  if (proj) lines.push(`關聯項目：${proj}`)
  if (ent) lines.push(`關聯實體：${ent}`)
  return lines
}

/**
 * Ensure project provenance appears as its own line (for multi-project admins).
 * Skips when `關聯項目：` is already present; does not rely on headline alone.
 */
export function withProjectProvenance(
  lines: string[] | undefined,
  project: ProjectRef
): string[] {
  const existing = lines?.filter(Boolean) ?? []
  if (existing.some((line) => line.includes('關聯項目：'))) return existing
  const proj = formatProjectLabel(project)
  if (!proj) return existing
  return [`關聯項目：${proj}`, ...existing]
}
