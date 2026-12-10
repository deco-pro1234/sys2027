import { describe, expect, it } from 'vitest'
import {
  formatProjectLabel,
  formatRelationLines,
  withProjectProvenance,
} from './relation-labels'

describe('withProjectProvenance', () => {
  it('prepends 關聯項目 when missing', () => {
    expect(
      withProjectProvenance(['更新：現場丈量'], { code: 'P-012', title: '沙田店' })
    ).toEqual(['關聯項目：P-012 沙田店', '更新：現場丈量'])
  })

  it('keeps existing 關聯項目 line', () => {
    expect(
      withProjectProvenance(['關聯項目：P-012 沙田店', '更新：現場丈量'], {
        code: 'P-099',
        title: '其他',
      })
    ).toEqual(['關聯項目：P-012 沙田店', '更新：現場丈量'])
  })

  it('returns empty when project missing', () => {
    expect(withProjectProvenance(['僅內容'], null)).toEqual(['僅內容'])
    expect(withProjectProvenance(undefined, { code: '', title: 'x' })).toEqual([])
  })
})

describe('formatProjectLabel / formatRelationLines', () => {
  it('formats code and title', () => {
    expect(formatProjectLabel({ code: 'P-1', title: '甲' })).toBe('P-1 甲')
    expect(formatRelationLines({ project: { code: 'P-1', title: '甲' } })).toEqual([
      '關聯項目：P-1 甲',
    ])
  })
})
