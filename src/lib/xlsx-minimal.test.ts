import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import { buildXlsxBuffer } from '@/lib/xlsx-minimal'

describe('buildXlsxBuffer', () => {
  it('builds a readable OOXML workbook', async () => {
    const buf = await buildXlsxBuffer([
      {
        name: '明細',
        rows: [
          ['#', '金額'],
          ['0001', 12.5],
        ],
      },
    ])
    expect(buf.length).toBeGreaterThan(100)
    const zip = await JSZip.loadAsync(buf)
    expect(zip.file('xl/workbook.xml')).toBeTruthy()
    expect(zip.file('xl/worksheets/sheet1.xml')).toBeTruthy()
    const sheet = await zip.file('xl/worksheets/sheet1.xml')!.async('string')
    expect(sheet).toContain('0001')
    expect(sheet).toContain('12.5')
  })
})
