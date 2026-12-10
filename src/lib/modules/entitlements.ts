import { prisma } from '@/lib/prisma'
import {
  LEGACY_QUOTES_OPS_MODULE_ID,
  MODULE_CATALOG,
  MODULE_IDS,
  type ModuleId,
  isModuleId,
  moduleLabel,
} from '@/lib/modules/catalog'

export type EntitlementRow = {
  moduleId: ModuleId
  enabled: boolean
  startsAt: Date | null
  endsAt: Date | null
  note: string | null
  updatedAt: Date
}

type CacheState = {
  loadedAt: number
  /** null = compat mode (no rows) → all active */
  rows: Map<string, EntitlementRow> | null
  /** Legacy quotes-ops row when still present in DB */
  legacyQuotesOps: EntitlementRow | null
}

const CACHE_TTL_MS = 5_000
let cache: CacheState | null = null

export function invalidateModuleEntitlementCache() {
  cache = null
}

function rowActive(
  row: { enabled: boolean; startsAt: Date | null; endsAt: Date | null },
  now: Date
) {
  if (!row.enabled) return false
  if (row.startsAt && now < row.startsAt) return false
  if (row.endsAt && now >= row.endsAt) return false
  return true
}

async function loadRows(): Promise<CacheState> {
  try {
    const list = await prisma.moduleEntitlement.findMany()
    if (!list.length) {
      return { loadedAt: Date.now(), rows: null, legacyQuotesOps: null }
    }
    const map = new Map<string, EntitlementRow>()
    let legacyQuotesOps: EntitlementRow | null = null
    for (const row of list) {
      if (row.moduleId === LEGACY_QUOTES_OPS_MODULE_ID) {
        legacyQuotesOps = {
          moduleId: 'quotes', // placeholder type; only enabled/dates used
          enabled: row.enabled,
          startsAt: row.startsAt,
          endsAt: row.endsAt,
          note: row.note,
          updatedAt: row.updatedAt,
        }
        continue
      }
      if (!isModuleId(row.moduleId)) continue
      map.set(row.moduleId, {
        moduleId: row.moduleId,
        enabled: row.enabled,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        note: row.note,
        updatedAt: row.updatedAt,
      })
    }
    return { loadedAt: Date.now(), rows: map, legacyQuotesOps }
  } catch {
    // Table missing before migration → treat as full open.
    return { loadedAt: Date.now(), rows: null, legacyQuotesOps: null }
  }
}

async function getCache(): Promise<CacheState> {
  if (cache && Date.now() - cache.loadedAt < CACHE_TTL_MS) return cache
  cache = await loadRows()
  return cache
}

function activeFromLegacyBundle(state: CacheState, now: Date) {
  return Boolean(state.legacyQuotesOps && rowActive(state.legacyQuotesOps, now))
}

/** True when module is active for this instance. Empty table = all open (compat). */
export async function isModuleActive(moduleId: ModuleId, now = new Date()) {
  const state = await getCache()
  if (!state.rows) return true
  const row = state.rows.get(moduleId)
  if (row) return rowActive(row, now)
  // Pre-split DBs: quotes-ops alone means both quotes + projects on.
  if (
    (moduleId === 'quotes' || moduleId === 'projects') &&
    activeFromLegacyBundle(state, now)
  ) {
    return true
  }
  // Contacts split: if contacts row missing, inherit quotes entitlement until seeded.
  if (moduleId === 'contacts') {
    const quotes = state.rows.get('quotes')
    if (quotes) return rowActive(quotes, now)
    if (activeFromLegacyBundle(state, now)) return true
  }
  return false
}

export async function getActiveModuleIds(now = new Date()): Promise<Set<ModuleId>> {
  const state = await getCache()
  if (!state.rows) return new Set(MODULE_IDS)
  const active = new Set<ModuleId>()
  for (const id of MODULE_IDS) {
    if (await isModuleActive(id, now)) active.add(id)
  }
  return active
}

export async function listEntitlements(): Promise<EntitlementRow[]> {
  invalidateModuleEntitlementCache()
  const state = await getCache()
  if (!state.rows) {
    return MODULE_IDS.map((moduleId) => ({
      moduleId,
      enabled: true,
      startsAt: null,
      endsAt: null,
      note: null,
      updatedAt: new Date(0),
    }))
  }
  return MODULE_IDS.map((moduleId) => {
    const row = state.rows!.get(moduleId)
    if (row) return row
    if (
      (moduleId === 'quotes' || moduleId === 'projects') &&
      state.legacyQuotesOps
    ) {
      return {
        moduleId,
        enabled: state.legacyQuotesOps.enabled,
        startsAt: state.legacyQuotesOps.startsAt,
        endsAt: state.legacyQuotesOps.endsAt,
        note: state.legacyQuotesOps.note || '由舊 quotes-ops 繼承（尚未寫入獨立列）',
        updatedAt: state.legacyQuotesOps.updatedAt,
      }
    }
    return {
      moduleId,
      enabled: false,
      startsAt: null,
      endsAt: null,
      note: null,
      updatedAt: new Date(0),
    }
  })
}

/**
 * Insert missing catalog rows. Migrates legacy `quotes-ops` → `quotes` + `projects`.
 */
export async function ensureEntitlementRowsSeeded(actorId?: string | null) {
  const legacy = await prisma.moduleEntitlement
    .findUnique({ where: { moduleId: LEGACY_QUOTES_OPS_MODULE_ID } })
    .catch(() => null)

  for (const def of MODULE_CATALOG) {
    const existing = await prisma.moduleEntitlement.findUnique({
      where: { moduleId: def.id },
    })
    if (existing) continue

    let enabled = def.seedEnabled !== false
    let startsAt: Date | null = null
    let endsAt: Date | null = null
    let note = enabled ? '自動補齊（全開）' : '自動補齊（預設關閉）'

    if (
      legacy &&
      (def.id === 'quotes' || def.id === 'projects')
    ) {
      enabled = legacy.enabled
      startsAt = legacy.startsAt
      endsAt = legacy.endsAt
      note = `由舊 ${LEGACY_QUOTES_OPS_MODULE_ID} 遷移`
    }

    if (def.id === 'contacts') {
      const quotes = await prisma.moduleEntitlement.findUnique({
        where: { moduleId: 'quotes' },
      })
      if (quotes) {
        enabled = quotes.enabled
        startsAt = quotes.startsAt
        endsAt = quotes.endsAt
        note = '由 quotes 繼承（聯絡人分拆）'
      } else if (legacy) {
        enabled = legacy.enabled
        startsAt = legacy.startsAt
        endsAt = legacy.endsAt
        note = `由舊 ${LEGACY_QUOTES_OPS_MODULE_ID} 繼承（聯絡人分拆）`
      }
    }

    await prisma.moduleEntitlement.create({
      data: {
        moduleId: def.id,
        enabled,
        startsAt,
        endsAt,
        note,
        updatedById: actorId || null,
      },
    })
  }

  if (legacy?.enabled) {
    await prisma.moduleEntitlement.update({
      where: { moduleId: LEGACY_QUOTES_OPS_MODULE_ID },
      data: {
        enabled: false,
        note: `已遷移至 quotes＋projects（保留列作紀錄）`,
        updatedById: actorId || null,
      },
    })
  }

  invalidateModuleEntitlementCache()
}

export class ModuleDisabledError extends Error {
  moduleId: ModuleId
  constructor(moduleId: ModuleId) {
    super(`「${moduleLabel(moduleId)}」板塊尚未開通或已到期`)
    this.name = 'ModuleDisabledError'
    this.moduleId = moduleId
  }
}

export async function requireModule(moduleId: ModuleId) {
  if (!(await isModuleActive(moduleId))) {
    throw new ModuleDisabledError(moduleId)
  }
}
