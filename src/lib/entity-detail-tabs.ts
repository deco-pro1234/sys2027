export const ENTITY_DETAIL_TABS = [
  'overview',
  'tree',
  'members',
  'contacts',
  'documents',
  'tasks',
  'contracts',
  'ledger',
  'settle',
] as const

export type EntityDetailTab = (typeof ENTITY_DETAIL_TABS)[number]

export const ENTITY_DETAIL_TAB_LABELS: Record<EntityDetailTab, string> = {
  overview: '概覽',
  tree: '下層',
  members: '成員',
  contacts: '通訊錄',
  documents: '文件',
  tasks: '事項',
  contracts: '合約',
  ledger: '帳目',
  settle: '結算',
}

export function parseEntityDetailTab(
  raw: string | null | undefined,
  allowed: EntityDetailTab[]
): EntityDetailTab {
  const value = String(raw || '').trim() as EntityDetailTab
  if (allowed.includes(value)) return value
  return allowed[0] || 'overview'
}

export function buildEntityDetailTabHref(entityId: string, tab: EntityDetailTab) {
  return `/entities/${entityId}?tab=${tab}`
}
