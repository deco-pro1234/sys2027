import JSZip from 'jszip'
import { prisma } from '@/lib/prisma'
import { roundMoney } from '@/lib/money'
import { formatHkDate } from '@/lib/working-days'
import { toCsvWithBom } from '@/lib/csv'
import { buildXlsxBuffer } from '@/lib/xlsx-minimal'
import type { CompanyFinancePeriod } from '@/lib/company-finance-report'

export type PersonalLedgerExportLine = {
  lineKey: string
  id: string
  dateLabel: string
  typeLabel: string
  amount: number
  category: string
  note: string
}

export type PersonalLedgerExportPayload = {
  userName: string
  periodLabel: string
  periodFromLabel: string
  periodToLabel: string
  issuedAtLabel: string
  incomeTotal: number
  expenseTotal: number
  balance: number
  lineCount: number
  lines: PersonalLedgerExportLine[]
  baseFileName: string
}

function safeFilePart(raw: string) {
  return (
    raw
      .replace(/[^\w.\-]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 48) || 'personal'
  )
}

function ymdCompact(d: Date) {
  return formatHkDate(d).replace(/-/g, '')
}

export async function buildPersonalLedgerExportPayload(opts: {
  userId: string
  userName: string
  period: CompanyFinancePeriod
}): Promise<PersonalLedgerExportPayload> {
  const entries = await prisma.personalLedgerEntry.findMany({
    where: {
      userId: opts.userId,
      date: { gte: opts.period.from, lte: opts.period.to },
    },
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    take: 5000,
  })

  let incomeTotal = 0
  let expenseTotal = 0
  const lines: PersonalLedgerExportLine[] = entries.map((e, idx) => {
    if (e.type === 'INCOME') incomeTotal += e.amount
    else expenseTotal += e.amount
    return {
      lineKey: String(idx + 1).padStart(4, '0'),
      id: e.id,
      dateLabel: formatHkDate(e.date),
      typeLabel: e.type === 'INCOME' ? '收入' : '支出',
      amount: e.amount,
      category: e.category || '',
      note: e.note || '',
    }
  })

  const fromYmd = ymdCompact(opts.period.from)
  const toYmd = ymdCompact(opts.period.to)
  return {
    userName: opts.userName,
    periodLabel: opts.period.label,
    periodFromLabel: formatHkDate(opts.period.from),
    periodToLabel: formatHkDate(opts.period.to),
    issuedAtLabel: formatHkDate(new Date()),
    incomeTotal: roundMoney(incomeTotal),
    expenseTotal: roundMoney(expenseTotal),
    balance: roundMoney(incomeTotal - expenseTotal),
    lineCount: lines.length,
    lines,
    baseFileName: `personal_ledger_${safeFilePart(opts.userName)}_${fromYmd}-${toYmd}`,
  }
}

function detailHeader() {
  return ['#', '日期', '收/支', '分類', '備註', '金額', 'PersonalLedgerEntryId']
}

function detailCells(e: PersonalLedgerExportLine) {
  return [e.lineKey, e.dateLabel, e.typeLabel, e.category, e.note, e.amount, e.id]
}

export function buildPersonalLedgerCsv(p: PersonalLedgerExportPayload) {
  return toCsvWithBom(
    detailHeader(),
    p.lines.map((e) => detailCells(e))
  )
}

export async function buildPersonalLedgerXlsx(p: PersonalLedgerExportPayload): Promise<Buffer> {
  return buildXlsxBuffer([
    {
      name: '私帳明細',
      rows: [detailHeader(), ...p.lines.map((e) => detailCells(e))],
    },
    {
      name: '摘要',
      rows: [
        ['用戶', p.userName],
        ['期間', p.periodLabel],
        ['由', p.periodFromLabel],
        ['至', p.periodToLabel],
        ['匯出日', p.issuedAtLabel],
        ['筆數', p.lineCount],
        ['收入', p.incomeTotal],
        ['支出', p.expenseTotal],
        ['結餘', p.balance],
        [],
        ['說明', '私帳不入公司財務；目前私帳模型無附件欄，故不含 attachments/。'],
      ],
    },
  ])
}

export async function buildPersonalLedgerZip(p: PersonalLedgerExportPayload): Promise<Buffer> {
  const zip = new JSZip()
  zip.file(
    'README.txt',
    [
      '私帳匯出包',
      '==========',
      '',
      `用戶：${p.userName}`,
      `期間：${p.periodLabel}（${p.periodFromLabel} ～ ${p.periodToLabel}）`,
      `匯出：${p.issuedAtLabel}`,
      `筆數：${p.lineCount}`,
      '',
      '檔案：',
      '- 01_personal_ledger.csv   Excel 可開（UTF-8 BOM）',
      '- 01_personal_ledger.xlsx  Excel 工作簿',
      '',
      '說明：私帳與公司公帳分離；現行私帳沒有附件欄位，故本包不含 attachments/。',
      '若需帶憑證的公司帳匯出，請用財務報表「匯出完整記錄」。',
      '',
    ].join('\n')
  )
  zip.file('01_personal_ledger.csv', buildPersonalLedgerCsv(p))
  zip.file('01_personal_ledger.xlsx', await buildPersonalLedgerXlsx(p))
  const buf = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })
  return Buffer.from(buf)
}

export type PersonalExportFormat = 'zip' | 'csv' | 'xlsx'

export async function buildPersonalLedgerExportBytes(
  payload: PersonalLedgerExportPayload,
  format: PersonalExportFormat
): Promise<{ bytes: Buffer; contentType: string; fileName: string }> {
  if (format === 'csv') {
    return {
      bytes: Buffer.from(buildPersonalLedgerCsv(payload), 'utf8'),
      contentType: 'text/csv; charset=utf-8',
      fileName: `${payload.baseFileName}.csv`,
    }
  }
  if (format === 'xlsx') {
    return {
      bytes: await buildPersonalLedgerXlsx(payload),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileName: `${payload.baseFileName}.xlsx`,
    }
  }
  return {
    bytes: await buildPersonalLedgerZip(payload),
    contentType: 'application/zip',
    fileName: `${payload.baseFileName}.zip`,
  }
}
