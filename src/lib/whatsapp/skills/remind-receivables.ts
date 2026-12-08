import { can } from '@/lib/roles'
import { formatHkd } from '@/lib/money'
import {
  previewReceivableReminderPass,
  runReceivableReminderPass,
} from '@/lib/reminders/receivable-reminders'
import type { WhatsAppSkill } from './types'

export const remindReceivablesSkill: WhatsAppSkill = {
  intent: 'remind_receivables',
  pillar: 'remind',
  capability: 'manageFinance',
  label: '發送應收／逾期提醒',
  requiresConfirm: true,
  helpText: [
    '【應收提醒】例：',
    '· 發送收款提醒',
    '· 催收提醒',
    '· 自動提醒應收',
    '',
    '會向財務員／管理員白名單發送：即將到期（24 小時內）＋當日逾期摘要。',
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

    const preview = await previewReceivableReminderPass()
    if (preview.targetCount === 0) {
      return {
        ok: false,
        kind: 'need_info',
        replyText:
          '沒有可接收提醒的財務員／管理員 WhatsApp 白名單。請到設定加入並綁定用戶。',
      }
    }
    if (preview.dueSoonCount === 0 && preview.overdueCount === 0) {
      return {
        ok: false,
        kind: 'need_info',
        replyText: '目前沒有即將到期或逾期未收項目，無需發送提醒。',
      }
    }

    return {
      ok: true,
      intent: 'remind_receivables',
      payload: { requestedBy: actor.userId },
      previewText: [
        '將發送應收提醒：',
        `· 即將到期（24h）：${preview.dueSoonCount} 筆`,
        `· 逾期未收：${preview.overdueCount} 筆（合計 ${formatHkd(preview.overdueTotal)}）`,
        `· 收件白名單：${preview.targetCount} 人（財務員／管理員）`,
        '',
        '回「確認」發送，回「取消」作廢。',
      ].join('\n'),
    }
  },

  async execute() {
    const forceKey = `manual-${Date.now()}`
    const result = await runReceivableReminderPass({ forceDigestKey: forceKey })
    const sent = result.results.filter((r) => r.status === 'sent').length
    const failed = result.results.filter((r) => r.status === 'failed').length
    const skipped = result.results.filter((r) => r.status === 'skipped').length
    const already = result.results.filter((r) => r.status === 'already').length

    return {
      ok: true,
      replyText: [
        '已觸發應收提醒。',
        `即將到期筆數：${result.dueSoonCount}；逾期筆數：${result.overdueCount}`,
        `發送：${sent} · 略過／已送：${already + skipped} · 失敗：${failed}`,
      ].join('\n'),
    }
  },
}
