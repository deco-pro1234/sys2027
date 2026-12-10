import { describe, expect, it } from 'vitest'
import { normalizeSearchQuery, scoreMatch, searchPagePath } from '@/lib/global-search'

describe('global-search scoring', () => {
  it('normalizes whitespace and case', () => {
    expect(normalizeSearchQuery('  AbC  公司 ')).toBe('abc 公司')
  })

  it('ranks exact > prefix > contains', () => {
    expect(scoreMatch('abc', 'ABC')).toBeGreaterThan(scoreMatch('abc', 'ABCDEF'))
    expect(scoreMatch('abc', 'ABCDEF')).toBeGreaterThan(scoreMatch('abc', 'XXABCXX'))
    expect(scoreMatch('abc', 'zzz')).toBe(0)
  })

  it('matches phone digits', () => {
    expect(scoreMatch('9123', '電話 9123-4567')).toBeGreaterThan(0)
  })

  it('builds search page path', () => {
    expect(searchPagePath()).toBe('/search')
    expect(searchPagePath('九龍')).toBe(`/search?q=${encodeURIComponent('九龍')}`)
  })

  it('scores CJK substring in quote line-like text', () => {
    expect(
      scoreMatch(
        '地膠',
        'Q-2026-001',
        'PLUS 活動',
        '30/10 主台加長連3mm地膠 (台14米 x 4米)'
      )
    ).toBeGreaterThan(0)
    expect(scoreMatch('地膠', 'Q-2026-001', 'PLUS 活動')).toBe(0)
  })
})
