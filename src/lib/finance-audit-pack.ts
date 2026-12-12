import JSZip from 'jszip'
import { prisma } from '@/lib/prisma'
import { formatHkd, formatMoney, roundMoney } from '@/lib/money'
import { ledgerBaseAmount } from '@/lib/currency'
import { formatHkDate } from '@/lib/working-days'
import { listEntitySubtreeIds } from '@/lib/entity-tree'
import { getEntityOrThrow, ledgerWhereForL1Names } from '@/lib/entities'
import type { CompanyFinancePeriod } from '@/lib/company-finance-report'
import type { Prisma } from '@prisma/client'
import { resolveAttachmentBytes } from '@/lib/attachment-bytes'
import { buildXlsxBuffer } from '@/lib/xlsx-minimal'

export type AuditPackScope = 'company' | 'entity' | 'project' | 'my'

export type AuditPackAttachmentMeta = {
  id: string
  exportName: string
  sourceName: string | null
  fileName: string | null
  mimeType: string | null
  /** Absolute path inside the ZIP once packed. */
  zipPath: string
  /** Raw storage URL used only while packing; omitted from CSV/HTML. */
  fileUrl?: string
  included: boolean
  skipReason?: string
}

export type AuditPackLine = {
  lineNo: number
  lineKey: string
  id: string
  dateLabel: string
  type: 'INCOME' | 'EXPENSE'
  typeLabel: string
  amount: number
  amountBase: number
  currency: string
  fxRate: number | null
  fundPool: string
  category: string
  content: string
  note: string
  paymentMethod: string
  projectCode: string
  projectTitle: string
  entityName: string
  entityCode: string
  reducesReceivable: boolean
  isPayable: boolean
  payableOpen: boolean
  createdByName: string
  attachmentCount: number
  folderName: string
  attachments: AuditPackAttachmentMeta[]
}

export type AuditPackPayload = {
  scope: AuditPackScope
  scopeLabel: string
  companyName: string
  periodLabel: string
  periodFromLabel: string
  periodToLabel: string
  issuedAtLabel: string
  incomeTotal: number
  expenseTotal: number
  balance: number
  lineCount: number
  categories: Array<{ category: string; income: number; expense: number }>
  lines: AuditPackLine[]
  zipFileName: string
  attachmentsNote: string
}

const LEDGER_INCLUDE = {
  project: { select: { code: true, title: true } },
  entity: { select: { name: true, code: true } },
  createdBy: { select: { name: true } },
  attachments: {
    select: {
      id: true,
      fileUrl: true,
      fileName: true,
      sourceName: true,
      mimeType: true,
    },
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.LedgerEntryInclude

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function csvCell(v: string | number | boolean | null | undefined) {
  const s = v === null || v === undefined ? '' : String(v)
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function csvRow(cells: Array<string | number | boolean | null | undefined>) {
  return cells.map(csvCell).join(',')
}

/** Zip / HTTP filename segment — ASCII only (CJK breaks Content-Disposition ByteString). */
function safeFilePart(raw: string) {
  return (
    raw
      .replace(/[^\w.\-]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 48) || 'report'
  )
}

function ymdCompact(d: Date) {
  return formatHkDate(d).replace(/-/g, '')
}

function extFromMeta(att: {
  fileName?: string | null
  sourceName?: string | null
  mimeType?: string | null
}) {
  const fromName = (att.fileName || att.sourceName || '').split('.').pop()
  if (fromName && fromName.length <= 8 && /^[a-z0-9]+$/i.test(fromName)) {
    return fromName.toLowerCase()
  }
  const mime = (att.mimeType || '').toLowerCase()
  if (mime.includes('pdf')) return 'pdf'
  if (mime.includes('png')) return 'png'
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg'
  if (mime.includes('webp')) return 'webp'
  return 'bin'
}

function buildFolderName(lineNo: number, date: Date, id: string) {
  const key = String(lineNo).padStart(4, '0')
  const short = id.replace(/-/g, '').slice(0, 8)
  return `${key}_${formatHkDate(date)}_${short}`
}

function mapLines(
  entries: Array<{
    id: string
    type: 'INCOME' | 'EXPENSE'
    date: Date
    amount: number
    amountBase?: number | null
    currency?: string | null
    fxRate?: number | null
    fundPool?: string | null
    category: string | null
    content: string | null
    note: string | null
    paymentMethod: string | null
    reducesReceivable: boolean
    isPayable: boolean
    payablePaidAt: Date | null
    project: { code: string; title: string } | null
    entity: { name: string; code: string | null } | null
    createdBy: { name: string } | null
    attachments: Array<{
      id: string
      fileUrl: string
      fileName: string | null
      sourceName: string | null
      mimeType: string | null
    }>
  }>
): AuditPackLine[] {
  return entries.map((e, idx) => {
    const lineNo = idx + 1
    const lineKey = String(lineNo).padStart(4, '0')
    const folderName = buildFolderName(lineNo, e.date, e.id)
    const attachments: AuditPackAttachmentMeta[] = e.attachments.map((a, i) => {
      const seq = String(i + 1).padStart(2, '0')
      const ext = extFromMeta(a)
      const base =
        (a.sourceName || a.fileName || `file`)
          .replace(/\.[^.]+$/, '')
          .replace(/[^\w\u4e00-\u9fff\-]+/g, '_')
          .slice(0, 40) || 'file'
      const exportName = `${seq}_${base}.${ext}`
      return {
        id: a.id,
        exportName,
        sourceName: a.sourceName,
        fileName: a.fileName,
        mimeType: a.mimeType,
        zipPath: `attachments/${folderName}/${exportName}`,
        fileUrl: a.fileUrl,
        included: false,
      }
    })
    return {
      lineNo,
      lineKey,
      id: e.id,
      dateLabel: formatHkDate(e.date),
      type: e.type,
      typeLabel: e.type === 'INCOME' ? '收入' : '支出',
      amount: e.amount,
      amountBase: ledgerBaseAmount(e),
      currency: e.currency || 'HKD',
      fxRate: e.fxRate ?? null,
      fundPool: e.fundPool || '',
      category: e.category || '未分類',
      content: e.content || '',
      note: e.note || '',
      paymentMethod: e.paymentMethod || '',
      projectCode: e.project?.code || '',
      projectTitle: e.project?.title || '',
      entityName: e.entity?.name || '',
      entityCode: e.entity?.code || '',
      reducesReceivable: e.reducesReceivable,
      isPayable: e.isPayable,
      payableOpen: Boolean(e.isPayable && !e.payablePaidAt),
      createdByName: e.createdBy?.name || '',
      attachmentCount: attachments.length,
      folderName,
      attachments,
    }
  })
}

function summarize(lines: AuditPackLine[]) {
  let incomeTotal = 0
  let expenseTotal = 0
  const byCategory = new Map<string, { income: number; expense: number }>()
  for (const e of lines) {
    const base = e.amountBase
    const bucket = byCategory.get(e.category) || { income: 0, expense: 0 }
    if (e.type === 'INCOME') {
      incomeTotal += base
      bucket.income = roundMoney(bucket.income + base)
    } else {
      expenseTotal += base
      bucket.expense = roundMoney(bucket.expense + base)
    }
    byCategory.set(e.category, bucket)
  }
  return {
    incomeTotal: roundMoney(incomeTotal),
    expenseTotal: roundMoney(expenseTotal),
    balance: roundMoney(incomeTotal - expenseTotal),
    categories: [...byCategory.entries()]
      .map(([category, v]) => ({ category, income: v.income, expense: v.expense }))
      .sort((a, b) => a.category.localeCompare(b.category, 'zh-HK')),
  }
}

async function loadEntries(where: Prisma.LedgerEntryWhereInput, take = 5000) {
  return prisma.ledgerEntry.findMany({
    where: { voidedAt: null, ...where },
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    take,
    include: LEDGER_INCLUDE,
  })
}

export async function buildAuditPackPayload(opts: {
  scope: AuditPackScope
  period: CompanyFinancePeriod
  entityId?: string
  projectId?: string
  userId?: string
}): Promise<AuditPackPayload> {
  const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
  const companyName = company?.companyName || '本公司'
  let scopeLabel = '公司'
  let where: Prisma.LedgerEntryWhereInput = {
    date: { gte: opts.period.from, lte: opts.period.to },
  }

  if (opts.scope === 'entity') {
    if (!opts.entityId) throw new Error('缺少實體')
    const entity = await getEntityOrThrow(opts.entityId)
    const subtreeIds = await listEntitySubtreeIds(entity.id)
    const l1ByType = {
      INCOME: entity.bindings.filter((b) => b.ledgerType === 'INCOME').map((b) => b.l1Name),
      EXPENSE: entity.bindings.filter((b) => b.ledgerType === 'EXPENSE').map((b) => b.l1Name),
    }
    const legacyFilters: Prisma.LedgerEntryWhereInput[] = []
    if (l1ByType.INCOME.length) {
      legacyFilters.push({
        type: 'INCOME',
        entityId: null,
        AND: [ledgerWhereForL1Names(l1ByType.INCOME)],
      })
    }
    if (l1ByType.EXPENSE.length) {
      legacyFilters.push({
        type: 'EXPENSE',
        entityId: null,
        AND: [ledgerWhereForL1Names(l1ByType.EXPENSE)],
      })
    }
    where = {
      date: { gte: opts.period.from, lte: opts.period.to },
      OR: [{ entityId: { in: subtreeIds } }, ...legacyFilters],
    }
    scopeLabel = entity.code ? `${entity.name}（${entity.code}）` : entity.name
  } else if (opts.scope === 'project') {
    if (!opts.projectId) throw new Error('缺少項目')
    const project = await prisma.project.findUnique({
      where: { id: opts.projectId },
      select: { code: true, title: true },
    })
    if (!project) throw new Error('項目不存在')
    where = {
      projectId: opts.projectId,
      date: { gte: opts.period.from, lte: opts.period.to },
    }
    scopeLabel = `${project.code} ${project.title}`
  } else if (opts.scope === 'my') {
    if (!opts.userId) throw new Error('缺少用戶')
    where = {
      createdById: opts.userId,
      date: { gte: opts.period.from, lte: opts.period.to },
    }
    scopeLabel = '我的帳目'
  }

  const entries = await loadEntries(where)
  const lines = mapLines(entries)
  const totals = summarize(lines)
  const fromYmd = ymdCompact(opts.period.from)
  const toYmd = ymdCompact(opts.period.to)
  const zipFileName = `audit_${opts.scope}_${safeFilePart(scopeLabel)}_${fromYmd}-${toYmd}.zip`

  return {
    scope: opts.scope,
    scopeLabel,
    companyName,
    periodLabel: opts.period.label,
    periodFromLabel: formatHkDate(opts.period.from),
    periodToLabel: formatHkDate(opts.period.to),
    issuedAtLabel: formatHkDate(new Date()),
    ...totals,
    lineCount: lines.length,
    lines,
    zipFileName,
    attachmentsNote:
      'ZIP 含摘要／明細（HTML＋CSV＋Excel）／MANIFEST，以及 attachments/ 內按「行號_日期_短ID」對照之完整附件本體。明細「#」欄＝資料夾前綴，便於用帳單編號找回附件。',
  }
}

function buildSummaryHtml(p: AuditPackPayload) {
  const cats = p.categories
    .map(
      (c) =>
        `<tr><td>${escapeHtml(c.category)}</td><td class="r">${escapeHtml(formatHkd(c.income))}</td><td class="r">${escapeHtml(formatHkd(c.expense))}</td></tr>`
    )
    .join('')
  return `<!DOCTYPE html>
<html lang="zh-HK">
<head>
<meta charset="utf-8"/>
<title>財務總結 · ${escapeHtml(p.scopeLabel)} · ${escapeHtml(p.periodLabel)}</title>
<style>
  body{font-family:"PingFang HK","Noto Sans TC",sans-serif;color:#18181b;margin:24px;font-size:13px}
  h1{font-size:20px;margin:0}
  .meta{color:#52525b;margin-top:6px}
  .cards{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}
  .card{border:1px solid #e4e4e7;border-radius:12px;padding:12px 14px;min-width:140px}
  .card .l{font-size:11px;color:#71717a}
  .card .v{font-size:16px;font-weight:700;margin-top:4px}
  table{width:100%;border-collapse:collapse;margin-top:8px}
  th,td{border-bottom:1px solid #e4e4e7;padding:6px 8px;text-align:left}
  th{font-size:11px;color:#71717a}
  .r{text-align:right}
  .note{margin-top:18px;font-size:11px;color:#71717a}
  @media print{body{margin:12mm}}
</style>
</head>
<body>
  <h1>財務總結（審計用）</h1>
  <div class="meta">${escapeHtml(p.companyName)} · ${escapeHtml(p.scopeLabel)} · ${escapeHtml(p.periodLabel)}</div>
  <div class="meta">期間：${escapeHtml(p.periodFromLabel)} ～ ${escapeHtml(p.periodToLabel)} · 匯出：${escapeHtml(p.issuedAtLabel)} · 筆數：${p.lineCount}</div>
  <div class="cards">
    <div class="card"><div class="l">收入</div><div class="v">${escapeHtml(formatHkd(p.incomeTotal))}</div></div>
    <div class="card"><div class="l">支出</div><div class="v">${escapeHtml(formatHkd(p.expenseTotal))}</div></div>
    <div class="card"><div class="l">結餘</div><div class="v">${escapeHtml(formatHkd(p.balance))}</div></div>
  </div>
  <h2>分類彙總</h2>
  <table>
    <thead><tr><th>分類</th><th class="r">收入</th><th class="r">支出</th></tr></thead>
    <tbody>${cats || '<tr><td colspan="3">無資料</td></tr>'}</tbody>
  </table>
  <p class="note">請用瀏覽器「列印 → 另存為 PDF」產出正式 PDF。明細見 01_ledger_detail.html／.csv／.xlsx；附件見 attachments/ 與 MANIFEST.csv。</p>
</body>
</html>`
}

function buildLedgerHtml(p: AuditPackPayload) {
  const rows = p.lines
    .map((e) => {
      const proj = [e.projectCode, e.projectTitle].filter(Boolean).join(' ')
      const ent = e.entityCode ? `${e.entityName}（${e.entityCode}）` : e.entityName
      return `<tr>
        <td>${e.lineKey}</td>
        <td>${escapeHtml(e.dateLabel)}</td>
        <td>${escapeHtml(e.typeLabel)}</td>
        <td>${escapeHtml(e.category)}</td>
        <td>${escapeHtml(e.content || e.note || '—')}</td>
        <td>${escapeHtml(e.currency)}</td>
        <td class="r">${escapeHtml(formatMoney(e.amount, e.currency))}</td>
        <td class="r">${escapeHtml(formatHkd(e.amountBase))}</td>
        <td>${escapeHtml(e.fundPool || '—')}</td>
        <td>${escapeHtml(proj || '—')}</td>
        <td>${escapeHtml(ent || '—')}</td>
        <td class="r">${e.attachmentCount}</td>
        <td><code>${escapeHtml(e.id)}</code></td>
      </tr>`
    })
    .join('\n')
  return `<!DOCTYPE html>
<html lang="zh-HK">
<head>
<meta charset="utf-8"/>
<title>帳目明細 · ${escapeHtml(p.scopeLabel)} · ${escapeHtml(p.periodLabel)}</title>
<style>
  body{font-family:"PingFang HK","Noto Sans TC",sans-serif;color:#18181b;margin:16px;font-size:11px}
  h1{font-size:18px;margin:0}
  .meta{color:#52525b;margin:6px 0 12px}
  table{width:100%;border-collapse:collapse}
  th,td{border:1px solid #e4e4e7;padding:4px 6px;vertical-align:top}
  th{background:#fafafa;font-size:10px;color:#71717a}
  .r{text-align:right}
  code{font-size:9px}
  @media print{body{margin:8mm} thead{display:table-header-group}}
</style>
</head>
<body>
  <h1>帳目明細（審計用）</h1>
  <div class="meta">${escapeHtml(p.companyName)} · ${escapeHtml(p.scopeLabel)} · ${escapeHtml(p.periodLabel)} · ${p.lineCount} 筆 · 合計為本位金額</div>
  <table>
    <thead>
      <tr>
        <th>#</th><th>日期</th><th>收/支</th><th>分類</th><th>內容</th><th>幣種</th>
        <th class="r">原幣金額</th><th class="r">本位金額</th><th>資金池</th>
        <th>關聯項目</th><th>關聯實體</th><th class="r">附件</th><th>LedgerEntryId</th>
      </tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="13">無資料</td></tr>'}</tbody>
  </table>
</body>
</html>`
}

function ledgerDetailHeader() {
  return [
    '#',
    '日期',
    '收/支',
    '分類',
    '內容',
    '備註',
    '付款方式',
    '幣種',
    '匯率',
    '原幣金額',
    '本位金額',
    '資金池',
    '關聯項目代碼',
    '關聯項目名稱',
    '關聯實體',
    '實體代碼',
    '沖減應收',
    '應付款',
    '應付未付',
    '建立人',
    '附件數',
    '附件夾',
    '附件檔名',
    'LedgerEntryId',
  ]
}

function ledgerDetailCells(e: AuditPackLine) {
  const attachmentNames = e.attachments.map((a) => a.exportName).join('; ')
  return [
    e.lineKey,
    e.dateLabel,
    e.typeLabel,
    e.category,
    e.content,
    e.note,
    e.paymentMethod,
    e.currency,
    e.fxRate ?? '',
    e.amount,
    e.amountBase,
    e.fundPool,
    e.projectCode,
    e.projectTitle,
    e.entityName,
    e.entityCode,
    e.reducesReceivable ? 'Y' : '',
    e.isPayable ? 'Y' : '',
    e.payableOpen ? 'Y' : '',
    e.createdByName,
    e.attachmentCount,
    e.folderName,
    attachmentNames,
    e.id,
  ]
}

export function buildLedgerCsv(p: AuditPackPayload) {
  const header = csvRow(ledgerDetailHeader())
  const body = p.lines.map((e) => csvRow(ledgerDetailCells(e)))
  // UTF-8 BOM so Excel opens Chinese correctly
  return `\uFEFF${[header, ...body].join('\n')}\n`
}

export async function buildLedgerXlsx(p: AuditPackPayload): Promise<Buffer> {
  const detailRows = [ledgerDetailHeader(), ...p.lines.map((e) => ledgerDetailCells(e))]
  const manifestRows: Array<Array<string | number | boolean | null | undefined>> = [
    [
      'lineKey',
      'ledgerEntryId',
      'date',
      'amount',
      'folder',
      'attachmentExportName',
      'attachmentId',
      'includedInZip',
      'zipPath',
    ],
  ]
  for (const e of p.lines) {
    if (!e.attachments.length) {
      manifestRows.push([
        e.lineKey,
        e.id,
        e.dateLabel,
        e.amount,
        `attachments/${e.folderName}/`,
        '',
        '',
        '',
        '',
      ])
      continue
    }
    for (const a of e.attachments) {
      manifestRows.push([
        e.lineKey,
        e.id,
        e.dateLabel,
        e.amount,
        `attachments/${e.folderName}/`,
        a.exportName,
        a.id,
        a.included ? 'Y' : 'N',
        a.zipPath,
      ])
    }
  }
  const summaryRows: Array<Array<string | number | boolean | null | undefined>> = [
    ['範圍', p.scopeLabel],
    ['期間', p.periodLabel],
    ['由', p.periodFromLabel],
    ['至', p.periodToLabel],
    ['匯出日', p.issuedAtLabel],
    ['筆數', p.lineCount],
    ['收入', p.incomeTotal],
    ['支出', p.expenseTotal],
    ['結餘', p.balance],
    [],
    ['分類', '收入', '支出'],
    ...p.categories.map((c) => [c.category, c.income, c.expense]),
  ]
  return buildXlsxBuffer([
    { name: '明細', rows: detailRows },
    { name: '附件對照', rows: manifestRows },
    { name: '摘要', rows: summaryRows },
  ])
}

function buildManifestCsv(p: AuditPackPayload) {
  const header = csvRow([
    'lineKey',
    'ledgerEntryId',
    'date',
    'amount',
    'folder',
    'attachmentExportName',
    'attachmentId',
    'includedInZip',
    'zipPath',
    'skipReason',
  ])
  const rows: string[] = []
  for (const e of p.lines) {
    if (!e.attachments.length) {
      rows.push(
        csvRow([
          e.lineKey,
          e.id,
          e.dateLabel,
          e.amount,
          `attachments/${e.folderName}/`,
          '',
          '',
          '',
          '',
          '',
        ])
      )
      continue
    }
    for (const a of e.attachments) {
      rows.push(
        csvRow([
          e.lineKey,
          e.id,
          e.dateLabel,
          e.amount,
          `attachments/${e.folderName}/`,
          a.exportName,
          a.id,
          a.included ? 'Y' : 'N',
          a.zipPath,
          a.skipReason || '',
        ])
      )
    }
  }
  return `\uFEFF${[header, ...rows].join('\n')}\n`
}

function buildReadme(p: AuditPackPayload) {
  const includedCount = p.lines.reduce(
    (n, line) => n + line.attachments.filter((a) => a.included).length,
    0
  )
  const missingCount = p.lines.reduce(
    (n, line) => n + line.attachments.filter((a) => !a.included).length,
    0
  )
  return [
    '審計完整記錄包',
    '==============',
    '',
    `範圍：${p.scopeLabel}（${p.scope}）`,
    `期間：${p.periodLabel}（${p.periodFromLabel} ～ ${p.periodToLabel}）`,
    `匯出：${p.issuedAtLabel}`,
    `筆數：${p.lineCount}`,
    `附件已打包：${includedCount}；未能打包：${missingCount}`,
    '',
    '檔案說明',
    '--------',
    '00_summary.html          財務總結（瀏覽器開啟 → 列印 → 另存為 PDF）',
    '01_ledger_detail.html    逐筆明細（同上可另存 PDF）',
    '01_ledger_detail.csv     Excel 可開啟（UTF-8 BOM）',
    '01_ledger_detail.xlsx    Excel 工作簿（明細／附件對照／摘要）',
    'MANIFEST.csv             行號 ↔ LedgerEntryId ↔ 附件路徑（includedInZip）',
    'attachments/             完整附件本體（按帳單行號／短 ID 分夾）',
    '',
    '如何用帳單編號找回附件',
    '----------------------',
    '1. 打開 01_ledger_detail.csv 或 .xlsx「明細」工作表，看「#」欄（例如 0042）與 LedgerEntryId。',
    '2. 附件夾名：attachments/{行號4位}_{YYYY-MM-DD}_{id前8位}/',
    '   例：attachments/0042_2026-03-15_a1b2c3d4/01_receipt.webp',
    '3. MANIFEST.csv 的 zipPath 欄可直接對照 ZIP 內路徑。',
    '',
    p.attachmentsNote,
    '',
  ].join('\n')
}

/** Resolve attachment bytes into the ZIP; mutates `included` / `skipReason` on each meta. */
export async function packAuditAttachments(payload: AuditPackPayload, zip: JSZip) {
  const root = zip.folder('attachments')
  if (!root) return

  let packed = 0
  for (const line of payload.lines) {
    if (!line.attachments.length) continue
    const folder = root.folder(line.folderName)
    for (const att of line.attachments) {
      const resolved = await resolveAttachmentBytes(att.fileUrl)
      if (!resolved.ok) {
        att.included = false
        att.skipReason = resolved.reason
        continue
      }
      let exportName = att.exportName
      if (resolved.extHint && !/\.[a-z0-9]+$/i.test(exportName)) {
        exportName = `${exportName}.${resolved.extHint}`
        att.exportName = exportName
        att.zipPath = `attachments/${line.folderName}/${exportName}`
      }
      folder?.file(exportName, resolved.bytes)
      att.included = true
      att.skipReason = undefined
      packed += 1
    }
  }

  if (packed === 0) {
    root.file(
      'README.txt',
      '此期間沒有可打包的附件，或附件無法解碼。請對照 MANIFEST.csv 的 skipReason。\n'
    )
  }
}

/** Build audit ZIP (summary + ledger HTML/CSV/XLSX + MANIFEST + attachment bodies). */
export async function buildAuditPackZip(payload: AuditPackPayload): Promise<Buffer> {
  const zip = new JSZip()
  await packAuditAttachments(payload, zip)
  // Strip fileUrl before serializing text artifacts (avoid leaking data URLs into CSV/HTML).
  for (const line of payload.lines) {
    for (const att of line.attachments) {
      delete att.fileUrl
    }
  }
  zip.file('README.txt', buildReadme(payload))
  zip.file('00_summary.html', buildSummaryHtml(payload))
  zip.file('01_ledger_detail.html', buildLedgerHtml(payload))
  zip.file('01_ledger_detail.csv', buildLedgerCsv(payload))
  zip.file('01_ledger_detail.xlsx', await buildLedgerXlsx(payload))
  zip.file('MANIFEST.csv', buildManifestCsv(payload))
  const buf = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })
  return Buffer.from(buf)
}

export type AuditExportFormat = 'zip' | 'csv' | 'xlsx'

export async function buildAuditExportBytes(
  payload: AuditPackPayload,
  format: AuditExportFormat
): Promise<{ bytes: Buffer; contentType: string; fileName: string }> {
  const base = payload.zipFileName.replace(/\.zip$/i, '')
  if (format === 'csv') {
    return {
      bytes: Buffer.from(buildLedgerCsv(payload), 'utf8'),
      contentType: 'text/csv; charset=utf-8',
      fileName: `${base}.csv`,
    }
  }
  if (format === 'xlsx') {
    // Still pack attachment status into xlsx manifest sheet (included=N until zip packs).
    return {
      bytes: await buildLedgerXlsx(payload),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileName: `${base}.xlsx`,
    }
  }
  return {
    bytes: await buildAuditPackZip(payload),
    contentType: 'application/zip',
    fileName: payload.zipFileName,
  }
}
