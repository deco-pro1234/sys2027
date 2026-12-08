import { can } from '@/lib/roles'
import type { SessionUser } from '@/lib/auth'
import { createContactSkill } from './create-contact'
import { queryReceivablesSkill } from './query-receivables'
import { queryOverdueSkill } from './query-overdue'
import { paymentNoticeSkill } from './payment-notice'
import { remindReceivablesSkill } from './remind-receivables'
import type { WhatsAppIntent, WhatsAppSkill } from './types'

const STUB_HELP = {
  record_payment: [
    '【入帳】此技能即將開放。',
    '上線後可用 WhatsApp 代錄收款／支出；權限與財務模組相同。',
  ].join('\n'),
  add_project_update: [
    '【項目更新】此技能即將開放。',
    '上線後可指定項目並代輸入日誌更新；權限與「使用者」角色相同。',
  ].join('\n'),
}

function stubSkill(
  intent: Extract<WhatsAppIntent, 'record_payment' | 'add_project_update'>,
  capability: WhatsAppSkill['capability'],
  label: string
): WhatsAppSkill {
  return {
    intent,
    capability,
    label,
    helpText: STUB_HELP[intent],
    async prepare(actor) {
      if (capability && !can(actor, capability)) {
        return {
          ok: false,
          kind: 'forbidden',
          replyText: `你的帳號無權使用「${label}」。`,
        }
      }
      return { ok: false, kind: 'unsupported', replyText: STUB_HELP[intent] }
    },
    async execute() {
      return { ok: false, replyText: STUB_HELP[intent] }
    },
  }
}

const skills: WhatsAppSkill[] = [
  createContactSkill,
  queryReceivablesSkill,
  queryOverdueSkill,
  paymentNoticeSkill,
  remindReceivablesSkill,
  stubSkill('record_payment', 'manageFinance', '入帳'),
  stubSkill('add_project_update', 'updateProjectLog', '項目更新'),
]

export function getSkill(intent: WhatsAppIntent): WhatsAppSkill | null {
  return skills.find((s) => s.intent === intent) ?? null
}

export function listSkillsForActor(actor: SessionUser) {
  return skills.filter((s) => !s.capability || can(actor, s.capability))
}

export function buildHelpReply(actor: SessionUser, focus?: WhatsAppIntent) {
  if (focus && focus !== 'help' && focus !== 'unknown') {
    const skill = getSkill(focus)
    if (skill) {
      if (skill.capability && !can(actor, skill.capability)) {
        return `你的帳號無權使用「${skill.label}」。`
      }
      return skill.helpText
    }
  }

  const available = listSkillsForActor(actor)
  const lines = [
    `你好 ${actor.name}（${actor.role}）。可用 WhatsApp 指令：`,
    ...available.map((s) => `· ${s.label}`),
    '',
    '直接用自然語言說明要做什麼。',
    '查詢類即時回覆；寫入／發送提醒會先給摘要，回「確認」才執行。',
    '想看某項說明，可傳「怎樣查應收」「怎樣付款通知」等。',
  ]
  return lines.join('\n')
}
