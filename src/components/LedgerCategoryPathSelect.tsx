'use client'

import {
  CATEGORY_PATH_SEP,
  MAX_CATEGORY_DEPTH,
  childrenAtPath,
  joinCategoryPath,
  type LedgerCategoryNode,
} from '@/lib/ledger-categories'

type Props = {
  tree: LedgerCategoryNode[]
  pathParts: string[]
  onChange: (next: string[]) => void
  /** Hidden input name when at a leaf; omit to skip hidden field. */
  hiddenName?: string
  label?: string
  selectKeyPrefix?: string
}

export default function LedgerCategoryPathSelect({
  tree,
  pathParts,
  onChange,
  hiddenName = 'category',
  label,
  selectKeyPrefix = 'cat',
}: Props) {
  const category = joinCategoryPath(pathParts)
  const selectedNodeChildren = childrenAtPath(tree, pathParts)
  const atLeaf =
    pathParts.length > 0 &&
    (selectedNodeChildren.length === 0 || pathParts.length >= MAX_CATEGORY_DEPTH)

  function levelOptions(levelIndex: number): LedgerCategoryNode[] {
    if (levelIndex === 0) return tree
    return childrenAtPath(tree, pathParts.slice(0, levelIndex))
  }

  function onLevelChange(levelIndex: number, value: string) {
    const next = pathParts.slice(0, levelIndex)
    if (value) next.push(value)
    onChange(next)
  }

  return (
    <div className="block sm:col-span-1">
      {label ? (
        <span className="mb-1 block text-xs text-zinc-500">{label}</span>
      ) : null}
      {hiddenName ? (
        <input type="hidden" name={hiddenName} value={atLeaf ? category : ''} />
      ) : null}
      <div className="space-y-2">
        {Array.from({ length: MAX_CATEGORY_DEPTH }).map((_, levelIndex) => {
          const options = levelOptions(levelIndex)
          const show =
            levelIndex === 0 ||
            (pathParts.length >= levelIndex &&
              childrenAtPath(tree, pathParts.slice(0, levelIndex)).length > 0)
          if (!show || options.length === 0) return null
          const value = pathParts[levelIndex] || ''
          return (
            <select
              key={`${selectKeyPrefix}-l${levelIndex}`}
              value={value}
              onChange={(e) => onLevelChange(levelIndex, e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2.5"
              required={levelIndex === 0}
            >
              <option value="">{`選擇第 ${levelIndex + 1} 層`}</option>
              {options.map((opt) => (
                <option key={opt.name} value={opt.name}>
                  {opt.name}
                  {(opt.children || []).length > 0 ? ' ›' : ''}
                </option>
              ))}
            </select>
          )
        })}
      </div>
      {pathParts.length > 0 ? (
        <p className="mt-1 text-[11px] text-zinc-500">
          已選：{pathParts.join(CATEGORY_PATH_SEP)}
          {!atLeaf ? '（請繼續選至末端）' : ''}
        </p>
      ) : null}
    </div>
  )
}

export function isCategoryPathAtLeaf(
  tree: LedgerCategoryNode[],
  pathParts: string[]
): boolean {
  if (pathParts.length === 0) return false
  const kids = childrenAtPath(tree, pathParts)
  return kids.length === 0 || pathParts.length >= MAX_CATEGORY_DEPTH
}
