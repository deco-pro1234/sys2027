import Link from 'next/link'
import type { EntityTreeNode } from '@/lib/entity-tree'
import { entityDepthLabel } from '@/lib/entity-tree'

function Node({ node }: { node: EntityTreeNode }) {
  const archived = node.status !== 'ACTIVE'
  return (
    <li>
      <Link
        href={`/entities/${node.id}`}
        className={[
          'block rounded-xl border border-zinc-200 bg-white px-3 py-3 shadow-sm active:bg-zinc-50',
          archived ? 'opacity-60' : '',
        ].join(' ')}
      >
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600">
            L{node.depth} · {entityDepthLabel(node.depth)}
          </span>
          <span className="font-semibold text-zinc-900">{node.name}</span>
          {node.code ? (
            <span className="text-xs font-medium text-zinc-500">{node.code}</span>
          ) : null}
          {archived ? (
            <span className="text-[10px] font-semibold text-amber-800">已封存</span>
          ) : null}
        </div>
        {node.note ? (
          <p className="mt-1 line-clamp-2 text-xs text-zinc-500">{node.note}</p>
        ) : null}
      </Link>
      {node.children.length > 0 ? (
        <ul className="mt-2 space-y-2 border-l-2 border-zinc-200 pl-3">
          {node.children.map((c) => (
            <Node key={c.id} node={c} />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

export default function EntityTreeList({ forest }: { forest: EntityTreeNode[] }) {
  if (!forest.length) return null
  return (
    <ul className="space-y-3">
      {forest.map((n) => (
        <Node key={n.id} node={n} />
      ))}
    </ul>
  )
}
