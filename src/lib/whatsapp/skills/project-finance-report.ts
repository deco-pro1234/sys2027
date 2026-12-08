import { can } from '@/lib/roles'
import { prisma } from '@/lib/prisma'
import { formatHkd } from '@/lib/money'
import { appPath } from '@/lib/app-url'
import { buildProjectFinanceReport } from '@/lib/project-finance-report'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import type { AnalyzeResult, WhatsAppSkill } from './types'

async function resolveProject(raw: string) {
  const q = raw.trim()
  if (!q) return null

  const byCode = await prisma.project.findFirst({
    where: { code: { equals: q, mode: 'insensitive' } },
    select: { id: true, code: true, title: true },
  })
  if (byCode) return byCode

  const matches = await prisma.project.findMany({
    where: {
      OR: [
        { code: { contains: q, mode: 'insensitive' } },
        { title: { contains: q, mode: 'insensitive' } },
      ],
    },
    select: { id: true, code: true, title: true },
    take: 5,
  })
  if (matches.length === 1) return matches[0]
  return matches
}

export const projectFinanceReportSkill: WhatsAppSkill = {
  intent: 'project_finance_report',
  pillar: 'pull',
  capability: 'viewFinance',
  label: '項目財務報告摘要',
  requiresConfirm: false,
  helpText: [
    '【項目財務報告】例：',
    '· 財務報告 P-2026-001',
    '· 項目盈虧 P-2026-001',
    '· 查財務報表 項目編號 XXX',
    '',
    '回覆合約／應收／收支／盈虧摘要，並附網頁 PDF 連結。',
    '需要財務員／管理員權限（與網頁項目財務報告相同）。',
  ].join('\n'),

  async prepare(actor, analysis: AnalyzeResult) {
    if (!can(actor, 'viewFinance')) {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: '你的帳號無權查閱項目財務報告（需要財務員／管理員）。',
      }
    }

    const projectKey = String(
      analysis.fields.projectCode || analysis.fields.project || analysis.fields.code || ''
    ).trim()
    if (!projectKey) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: `${projectFinanceReportSkill.helpText}\n\n（請加上項目編號或名稱）`,
      }
    }

    const resolved = await resolveProject(projectKey)
    if (!resolved) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: `找不到項目「${projectKey}」。請確認編號後再試。`,
      }
    }
    if (Array.isArray(resolved)) {
      if (!resolved.length) {
        return {
          ok: false,
          kind: 'need_info',
          replyText: `找不到項目「${projectKey}」。請確認編號後再試。`,
        }
      }
      const list = resolved.map((p) => `· ${p.code} ${p.title}`).join('\n')
      return {
        ok: false,
        kind: 'need_info',
        replyText: `找到多個項目，請用完整編號指定：\n${list}`,
      }
    }

    const project = await prisma.project.findUnique({
      where: { id: resolved.id },
      include: {
        customer: { select: { name: true, companyName: true } },
        order: {
          include: {
            quote: {
              select: {
                number: true,
                lines: { orderBy: { sortOrder: 'asc' } },
              },
            },
          },
        },
        changeOrders: {
          where: { status: 'CONFIRMED' },
          orderBy: { createdAt: 'asc' },
        },
        receivables: {
          orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
          include: {
            payments: { orderBy: { paidAt: 'asc' } },
          },
        },
        ledgerEntries: { orderBy: { date: 'asc' } },
      },
    })
    if (!project) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: `找不到項目「${projectKey}」。請確認編號後再試。`,
      }
    }

    const company = await prisma.companyProfile.findUnique({ where: { id: 'default' } })
    const data = buildProjectFinanceReport({
      project: {
        id: project.id,
        code: project.code,
        title: project.title,
        status: project.status,
      },
      customer: project.customer,
      company,
      quoteNumber: project.order?.quote?.number || null,
      quoteLines: (project.order?.quote?.lines || []).map((l) => ({
        id: l.id,
        description: l.description,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        amount: l.amount,
      })),
      changeOrders: project.changeOrders.map((c) => ({
        id: c.id,
        number: c.number,
        title: c.title,
        type: c.type,
        status: c.status,
        amountDelta: c.amountDelta,
      })),
      receivables: project.receivables.map((r) => ({
        id: r.id,
        label: r.label,
        status: r.status,
        amount: r.amount,
        paidAmount: r.paidAmount,
        dueDate: r.dueDate,
        payments: r.payments,
      })),
      ledgerEntries: project.ledgerEntries.map((e) => ({
        id: e.id,
        type: e.type,
        date: e.date,
        amount: e.amount,
        category: e.category,
        note: e.note,
        reducesReceivable: e.reducesReceivable,
        isPayable: e.isPayable,
        payablePaidAt: e.payablePaidAt,
      })),
    })

    const cust =
      data.customer?.companyName || data.customer?.name || '—'
    const openReceivables = data.receivables
      .filter((r) => r.remaining > 0.009)
      .slice(0, 6)
      .map(
        (r, i) =>
          `${i + 1}. ${r.label} · 到期 ${r.dueDateLabel} · 尚欠 ${formatHkd(r.remaining)}`
      )
    const recentExpense = data.ledger
      .filter((e) => e.type === 'EXPENSE')
      .slice(-5)
      .reverse()
      .map(
        (e, i) =>
          `${i + 1}. ${e.dateLabel} ${e.category || '支出'} · ${formatHkd(e.amount)}`
      )

    const pdfUrl = appPath(`/projects/${project.id}/finance-report/print`)
    const replyText = truncateWhatsAppText(
      [
        `【財務報告】${data.project.code} ${data.project.title}`,
        `狀態：${data.project.statusLabel} · 客戶：${cust}`,
        data.quoteNumber ? `報價：${data.quoteNumber}` : null,
        '',
        '· 合約',
        `  報價合計 ${formatHkd(data.quoteTotal)}`,
        `  已確認後加 ${formatHkd(data.changeDelta)}`,
        `  合約總額 ${formatHkd(data.contractTotal)}`,
        '',
        '· 應收',
        `  已開立 ${formatHkd(data.receivableBilled)} · 已收 ${formatHkd(data.receivableCollected)}`,
        `  尚欠 ${formatHkd(data.receivableOutstanding)}`,
        ...(openReceivables.length
          ? ['  尚欠期數：', ...openReceivables.map((l) => `  ${l}`)]
          : ['  （無尚欠期數）']),
        '',
        '· 收支／盈虧',
        `  其他收入 ${formatHkd(data.ledgerOtherIncome)} · 支出 ${formatHkd(data.ledgerExpense)}`,
        `  已認列收入 ${formatHkd(data.revenueRecognized)}`,
        `  毛利估計（合約−支出） ${formatHkd(data.grossEstimate)}`,
        `  現金盈虧（已收＋其他收入−支出） ${formatHkd(data.cashProfit)}`,
        data.openPayableTotal > 0.009
          ? `  未付應付 ${formatHkd(data.openPayableTotal)}`
          : null,
        ...(recentExpense.length
          ? ['', '· 最近支出：', ...recentExpense.map((l) => `  ${l}`)]
          : []),
        '',
        '開啟／下載完整報告：',
        pdfUrl,
      ]
        .filter((x): x is string => Boolean(x))
        .join('\n')
    )

    return { ok: true, immediate: true, replyText }
  },

  async execute() {
    return { ok: false, replyText: '財務報告查詢無需確認。' }
  },
}
