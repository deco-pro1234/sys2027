import { can } from '@/lib/roles'
import { formatHkd } from '@/lib/money'
import {
  previewFinanceArApDigestPass,
  runFinanceArApDigestPass,
} from '@/lib/reminders/finance-ar-ap-digest'
import type { WhatsAppSkill } from './types'

export const remindReceivablesSkill: WhatsAppSkill = {
  intent: 'remind_receivables',
  pillar: 'remind',
  capability: 'manageFinance',
  label: '發送應付應收日報',
  shortCodes: ['R1'],
  requiresConfirm: true,
  helpText: [
    '【應付應收日報】短代號 R1。例：',
    '· R1',
    '· 發送收款提醒',
    '· 催收提醒',
    '',
    '會向財務員／管理員白名單發送：應收／應付即將到期（7 日內）＋逾期摘要。',
    '系統會先給摘要，回「確認」才發送。',
  ].join('\n'),

  async prepare(actor) {
    if (!can(actor, 'manageFinance')) {
      return {
        ok: false,
        kind: 'forbidden',
        replyText: '你的帳號無權發送財務提醒（需要財務員／管理員）。',
      }
    }

    const preview = await previewFinanceArApDigestPass()
    if (preview.targetCount === 0) {
      return {
        ok: false,
        kind: 'need_info',
        replyText:
          '沒有可接收提醒的財務員／管理員 WhatsApp 白名單。請到設定加入並綁定用戶。',
      }
    }
    if (preview.empty) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: '目前沒有應收／應付即將到期或逾期項目，無需發送日報。',
      }
    }

    return {
      ok: true,
      intent: 'remind_receivables',
      payload: { requestedBy: actor.userId },
      previewText: [
        '將發送應付應收日報：',
        `· 應收即將到期（7 日）：${preview.arDueSoonCount} 筆`,
        `· 應收逾期：${preview.arOverdueCount} 筆（合計 ${formatHkd(preview.arOverdueTotal)}）`,
        `· 應付即將到期（7 日）：${preview.apDueSoonCount} 筆`,
        `· 應付逾期：${preview.apOverdueCount} 筆（合計 ${formatHkd(preview.apOverdueTotal)}）`,
        `· 應付未付合計：${preview.apOpenCount} 筆`,
        `· 收件白名單：${preview.targetCount} 人（財務員／管理員）`,
        '',
        '回「確認」發送，回「取消」作廢。',
      ].join('\n'),
    }
  },

  async execute() {
    const forceKey = `manual-${Date.now()}`
    const result = await runFinanceArApDigestPass({ forceDigestKey: forceKey })
    const sent = result.results.filter((r) => r.status === 'sent').length
    const failed = result.results.filter((r) => r.status === 'failed').length
    const skipped = result.results.filter((r) => r.status === 'skipped').length
    const already = result.results.filter((r) => r.status === 'already').length

    return {
      ok: true,
      replyText: [
        '已觸發應付應收日報。',
        `應收即將／逾期：${result.counts.arDueSoon}/${result.counts.arOverdue}；應付即將／逾期：${result.counts.apDueSoon}/${result.counts.apOverdue}`,
        `發送：${sent} · 略過／已送：${already + skipped} · 失敗：${failed}`,
      ].join('\n'),
    }
  },
}
