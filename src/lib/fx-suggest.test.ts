import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearFxSuggestCache, formatFxSuggestNote, suggestFxRate } from './fx-suggest'

afterEach(() => {
  clearFxSuggestCache()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('fx-suggest', () => {
  it('returns 1 when from === to', async () => {
    const r = await suggestFxRate('HKD', 'HKD')
    expect(r?.rate).toBe(1)
  })

  it('uses Frankfurter when available', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ date: '2026-12-11', rates: { HKD: 7.8328 } }),
      }))
    )
    const r = await suggestFxRate('USD', 'HKD')
    expect(r?.source).toBe('frankfurter')
    expect(r?.rate).toBe(7.8328)
    expect(r?.asOf).toBe('2026-12-11')
    expect(formatFxSuggestNote(r!)).toMatch(/參考匯率/)
  })

  it('falls back to er-api when Frankfurter fails', async () => {
    let calls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        calls += 1
        if (String(url).includes('frankfurter')) {
          return { ok: false, json: async () => ({}) }
        }
        return {
          ok: true,
          json: async () => ({
            result: 'success',
            time_last_update_utc: '2026-12-11T00:00:00Z',
            rates: { HKD: 7.8 },
          }),
        }
      })
    )
    const r = await suggestFxRate('USD', 'HKD')
    expect(calls).toBeGreaterThanOrEqual(2)
    expect(r?.source).toBe('er-api')
    expect(r?.rate).toBe(7.8)
  })

  it('returns null when both sources fail', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, json: async () => ({}) }))
    )
    expect(await suggestFxRate('USD', 'HKD')).toBeNull()
  })
})
