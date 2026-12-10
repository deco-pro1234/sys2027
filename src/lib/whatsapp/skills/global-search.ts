import { appPath } from '@/lib/app-url'
import { runGlobalSearch, searchPagePath } from '@/lib/global-search'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import type { AnalyzeResult, WhatsAppSkill } from './types'
import { fieldsFor } from './intent-fields'

function queryFromFields(fields: { query?: string; q?: string; keyword?: string }) {
  return String(fields.query || fields.q || fields.keyword || '').trim()
}

export const globalSearchSkill: WhatsAppSkill = {
  intent: 'global_search',
  pillar: 'pull',
  capability: null,
  label: '全局搜尋',
  shortCodes: ['P11', '搜尋', '搜索'],
  requiresConfirm: false,
  helpText: [
    '【全局搜尋】短代號 P11。例：',
    '· P11 ABC',
    '· 搜尋 P-2026-001',
    '· 幫我搵吓九龍嗰個項目',
    '· 唔該揾下 ABC 公司',
    '',
    '可用短代號或口語；AI／規則會抽關鍵字。依權限搜系統紀錄（報價／訂單明細、項目、實體事項／合約、應收、Ledger、附件等）；已開通個人座位者亦含個人記事／私人帳。回頂部結果＋直達連結，並附上網頁搜尋頁。',
  ].join('\n'),

  async prepare(actor, analysis: AnalyzeResult) {
    const fields = fieldsFor(analysis, 'global_search')
    const query = queryFromFields(fields)
    const pageUrl = appPath(searchPagePath(query || undefined))

    if (!query) {
      return {
        ok: true,
        immediate: true,
        replyText: [
          '【全局搜尋】',
          '請回關鍵字，例如：',
          '· P11 ABC公司',
          '· 搜尋 P-2026-001',
          '',
          `或直接開網頁搜尋頁：${appPath('/search')}`,
        ].join('\n'),
      }
    }

    const hits = await runGlobalSearch(actor, query, { take: 8, perKind: 4 })
    if (!hits.length) {
      return {
        ok: true,
        immediate: true,
        replyText: truncateWhatsAppText(
          [
            `【全局搜尋】「${query}」`,
            '找不到結果（或你無權限查看）。',
            '',
            `網頁搜尋：${pageUrl}`,
          ].join('\n')
        ),
      }
    }

    const lines = [
      `【全局搜尋】「${query}」· 頂部 ${hits.length} 筆`,
      '',
      ...hits.map((h, i) => {
        const url = appPath(h.href)
        return `${i + 1}. [${h.kindLabel}] ${h.title}\n   ${url}`
      }),
      '',
      `更多／精準篩選：${pageUrl}`,
    ]

    return {
      ok: true,
      immediate: true,
      replyText: truncateWhatsAppText(lines.join('\n')),
    }
  },

  async execute() {
    return { ok: false, replyText: '搜尋無需確認。' }
  },
}
