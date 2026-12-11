import { normalizeCurrencyCode, DEFAULT_BASE_CURRENCY } from '@/lib/currency'
import { roundMoney } from '@/lib/money'

export type FxSuggestResult = {
  /** 1 unit of `from` = `rate` units of `to` (通常 to＝本位). */
  rate: number
  asOf: string
  source: 'frankfurter' | 'er-api'
  from: string
  to: string
}

type CacheEntry = { at: number; value: FxSuggestResult }

const CACHE_TTL_MS = 60 * 60 * 1000
const cache = new Map<string, CacheEntry>()

function cacheKey(from: string, to: string) {
  return `${from}->${to}`
}

function roundFx(n: number) {
  // Keep enough precision for JPY-scale rates while staying readable in WA.
  if (n >= 100) return roundMoney(n)
  return Math.round((n + Number.EPSILON) * 10000) / 10000
}

async function fetchFrankfurter(from: string, to: string): Promise<FxSuggestResult | null> {
  const url = `https://api.frankfurter.app/latest?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  const res = await fetch(url, {
    signal: AbortSignal.timeout(4500),
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) return null
  const data = (await res.json()) as {
    date?: string
    rates?: Record<string, number>
  }
  const raw = data.rates?.[to]
  if (!(typeof raw === 'number' && raw > 0)) return null
  return {
    rate: roundFx(raw),
    asOf: String(data.date || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
    source: 'frankfurter',
    from,
    to,
  }
}

async function fetchErApi(from: string, to: string): Promise<FxSuggestResult | null> {
  const url = `https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`
  const res = await fetch(url, {
    signal: AbortSignal.timeout(4500),
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) return null
  const data = (await res.json()) as {
    result?: string
    time_last_update_utc?: string
    rates?: Record<string, number>
  }
  if (data.result !== 'success') return null
  const raw = data.rates?.[to]
  if (!(typeof raw === 'number' && raw > 0)) return null
  const asOf =
    String(data.time_last_update_utc || '')
      .slice(0, 10)
      .replace(/\s.*/, '') || new Date().toISOString().slice(0, 10)
  return {
    rate: roundFx(raw),
    asOf,
    source: 'er-api',
    from,
    to,
  }
}

/**
 * Suggest mid-market FX: 1 `from` = rate `to`.
 * Uses Frankfurter (ECB) first, then open.er-api.com. No API key.
 */
export async function suggestFxRate(
  rawFrom: string,
  rawTo: string = DEFAULT_BASE_CURRENCY
): Promise<FxSuggestResult | null> {
  const from = normalizeCurrencyCode(rawFrom)
  const to = normalizeCurrencyCode(rawTo)
  if (from === to) {
    return { rate: 1, asOf: new Date().toISOString().slice(0, 10), source: 'frankfurter', from, to }
  }

  const key = cacheKey(from, to)
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value

  let value: FxSuggestResult | null = null
  try {
    value = await fetchFrankfurter(from, to)
  } catch {
    value = null
  }
  if (!value) {
    try {
      value = await fetchErApi(from, to)
    } catch {
      value = null
    }
  }
  if (!value) return null
  cache.set(key, { at: Date.now(), value })
  return value
}

/** Clear in-memory cache (tests). */
export function clearFxSuggestCache() {
  cache.clear()
}

export function formatFxSuggestNote(s: FxSuggestResult): string {
  const src = s.source === 'frankfurter' ? 'ECB／Frankfurter' : 'open.er-api'
  return `參考匯率 1 ${s.from} = ${s.rate} ${s.to}（${src} · ${s.asOf}）`
}
