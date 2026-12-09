import { prisma } from '@/lib/prisma'

export const ENTITY_MAX_DEPTH = 3

export type EntityTreeNode = {
  id: string
  name: string
  code: string | null
  status: string
  depth: number
  parentId: string | null
  note: string | null
  children: EntityTreeNode[]
}

export function entityDepthLabel(depth: number) {
  if (depth <= 1) return '實體'
  if (depth === 2) return '分支'
  return '單元'
}

/** All descendant ids including self (BFS). */
export async function listEntitySubtreeIds(rootId: string): Promise<string[]> {
  const ids = [rootId]
  let frontier = [rootId]
  while (frontier.length) {
    const children = await prisma.entity.findMany({
      where: { parentId: { in: frontier } },
      select: { id: true },
    })
    frontier = children.map((c) => c.id).filter((id) => !ids.includes(id))
    ids.push(...frontier)
  }
  return ids
}

/** Ancestors from parent up to root (excluding self). */
export async function listEntityAncestorIds(entityId: string): Promise<string[]> {
  const out: string[] = []
  let current = await prisma.entity.findUnique({
    where: { id: entityId },
    select: { parentId: true },
  })
  let guard = 0
  while (current?.parentId && guard < ENTITY_MAX_DEPTH + 2) {
    out.push(current.parentId)
    current = await prisma.entity.findUnique({
      where: { id: current.parentId },
      select: { parentId: true },
    })
    guard += 1
  }
  return out
}

export function buildEntityForest<
  T extends {
    id: string
    name: string
    code: string | null
    status: string
    depth: number
    parentId: string | null
    note: string | null
  },
>(rows: T[]): EntityTreeNode[] {
  const map = new Map<string, EntityTreeNode>()
  for (const r of rows) {
    map.set(r.id, {
      id: r.id,
      name: r.name,
      code: r.code,
      status: r.status,
      depth: r.depth,
      parentId: r.parentId,
      note: r.note,
      children: [],
    })
  }
  const roots: EntityTreeNode[] = []
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node)
    } else {
      roots.push(node)
    }
  }
  const sortRec = (nodes: EntityTreeNode[]) => {
    nodes.sort((a, b) => a.name.localeCompare(b.name, 'zh-HK'))
    for (const n of nodes) sortRec(n.children)
  }
  sortRec(roots)
  return roots
}

/** Flat options for <select>, indented by depth. */
export function flattenEntityOptions(
  forest: EntityTreeNode[],
  opts?: { includeArchived?: boolean }
): Array<{ id: string; label: string; depth: number; disabled?: boolean }> {
  const out: Array<{ id: string; label: string; depth: number; disabled?: boolean }> = []
  const walk = (nodes: EntityTreeNode[]) => {
    for (const n of nodes) {
      if (!opts?.includeArchived && n.status !== 'ACTIVE') continue
      const pad = n.depth > 1 ? `${'—'.repeat(n.depth - 1)} ` : ''
      out.push({
        id: n.id,
        label: `${pad}${n.name}${n.code ? `（${n.code}）` : ''}`,
        depth: n.depth,
      })
      walk(n.children)
    }
  }
  walk(forest)
  return out
}

export async function loadEntityForestForUser(opts: {
  staff: boolean
  userId: string
}) {
  const rows = opts.staff
    ? await prisma.entity.findMany({
        orderBy: [{ depth: 'asc' }, { name: 'asc' }],
      })
    : await prisma.entity.findMany({
        where: { members: { some: { userId: opts.userId } } },
        orderBy: [{ depth: 'asc' }, { name: 'asc' }],
      })

  // Non-staff: also pull ancestors so the tree can render, and descendants of memberships
  if (!opts.staff && rows.length) {
    const have = new Set(rows.map((r) => r.id))
    const extra: typeof rows = []
    for (const r of rows) {
      let pid = r.parentId
      let guard = 0
      while (pid && !have.has(pid) && guard < ENTITY_MAX_DEPTH + 2) {
        const p = await prisma.entity.findUnique({ where: { id: pid } })
        if (!p) break
        extra.push(p)
        have.add(p.id)
        pid = p.parentId
        guard += 1
      }
    }
    // descendants of authorized nodes
    for (const id of [...have]) {
      const sub = await listEntitySubtreeIds(id)
      for (const sid of sub) {
        if (have.has(sid)) continue
        const child = await prisma.entity.findUnique({ where: { id: sid } })
        if (child) {
          extra.push(child)
          have.add(child.id)
        }
      }
    }
    return buildEntityForest([...rows, ...extra])
  }

  return buildEntityForest(rows)
}
