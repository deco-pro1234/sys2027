import { describe, expect, it } from 'vitest'
import {
  isNonLineQuoteMeta,
  normalizeWorkDate,
  parseFormalQuoteTableLines,
} from './quote-scope-ocr'

const SAMPLE_TABLE = `
項目名稱:YOASOBI（日本雙人組合）香港站 2027 –報價
客戶聯絡人:迪哥 (IVAN Keung)
制作日期:2027/01/05
出貨日期:2027/01/18
演出日期:2027/01/21-22
演出地點:亞洲國際博覽館 AsiaWorld-Arena（1號館）
1 主舞台+layher臺腳 主舞臺範圍 約470 平方 HKD:80.00 HKD:37,600.00 租賃
2 控制臺+layher臺腳 控制臺範圍 約80 平方 HKD:80.00 HKD:6,400.00 租賃
3 主舞臺上落樓梯+扶手 4'Wx7'Hx9'D 4 件 HKD:800.00 HKD:3,200.00 租賃+翻新
15 運輸+報關【雙程】東莞-香港 來回 2 車 HKD:16,500.00 HKD:33,000.00
小寫HKD:142,700.00
`

describe('quote-scope-ocr formal table', () => {
  it('parses YYYY/MM/DD and date ranges', () => {
    expect(normalizeWorkDate('2027/01/05')).toBe('2027-01-05')
    expect(normalizeWorkDate('2027/01/21-22')).toBe('2027-01-21')
    expect(normalizeWorkDate('演出日期:2027/01/21-22')).toBe('2027-01-21')
    expect(normalizeWorkDate('21/01/2027')).toBe('2027-01-21')
  })

  it('treats header dates and totals as non-lines', () => {
    expect(isNonLineQuoteMeta('制作日期:2027/01/05')).toBe(true)
    expect(isNonLineQuoteMeta('演出日期 2027/01/21-22')).toBe(true)
    expect(isNonLineQuoteMeta('小寫HKD:142,700.00')).toBe(true)
    expect(isNonLineQuoteMeta('主舞台+layher臺腳')).toBe(false)
  })

  it('splits formal quotation table rows into priced lines', () => {
    const lines = parseFormalQuoteTableLines(SAMPLE_TABLE)
    expect(lines.length).toBe(4)
    expect(lines[0].description).toContain('主舞台')
    expect(lines[0].quantity).toBe(470)
    expect(lines[0].unitPrice).toBe(80)
    expect(lines[1].quantity).toBe(80)
    expect(lines[1].unitPrice).toBe(80)
    expect(lines[2].quantity).toBe(4)
    expect(lines[2].unitPrice).toBe(800)
    expect(lines[3].quantity).toBe(2)
    expect(lines[3].unitPrice).toBe(16500)
    expect(lines.some((l) => /制作日期|演出日期|小寫/.test(l.description))).toBe(false)
  })
})
