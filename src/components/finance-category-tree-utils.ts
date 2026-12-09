import type { LedgerCategoryNode } from '@/lib/ledger-categories'

export function cloneTree(nodes: LedgerCategoryNode[]): LedgerCategoryNode[] {
  return nodes.map((n) => ({
    name: n.name,
    children: cloneTree(n.children || []),
  }))
}

export function countDescendants(node: LedgerCategoryNode): number {
  const kids = node.children || []
  return kids.reduce((sum, c) => sum + 1 + countDescendants(c), 0)
}

export function moveInList<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const j = index + dir
  if (j < 0 || j >= list.length) return list
  const next = [...list]
  const tmp = next[index]
  next[index] = next[j]
  next[j] = tmp
  return next
}
