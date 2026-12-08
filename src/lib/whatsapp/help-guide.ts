import type { UserRole } from '@prisma/client'
import type { SessionUser } from '@/lib/auth'
import { ROLE_LABELS, can } from '@/lib/roles'
import { getSkill, listSkillsForActor } from '@/lib/whatsapp/skills/registry'
import type { WhatsAppIntent, WhatsAppSkill } from '@/lib/whatsapp/skills/types'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'

/** Short examples shown under each skill in the role help card. */
const SKILL_EXAMPLES: Partial<Record<WhatsAppIntent, string[]>> = {
  create_contact: ['新建聯絡人（附公司／電話／Email）'],
  query_receivables: ['本月應收', '下月應收', '查應收 2026-04'],
  query_overdue: ['逾期未收', '查過期未付'],
  payment_notice: ['付款通知 P-2026-001'],
  remind_receivables: ['發送收款提醒', '催收提醒'],
  record_payment: ['登記收款（項目＋金額；可指定期數）'],
  add_project_update: ['項目更新 P-xxx 內容…'],
}

const ROLE_BLURB: Record<UserRole, string> = {
  ADMIN: '管理員：可用系統內全部已開放的 WhatsApp 指令（含財務查詢、催收、登記收款與項目日誌）。',
  FINANCE: '財務：可查應收／逾期、付款通知、發送催收提醒、登記收款；可新建聯絡人。不可管理用戶／公司／WhatsApp 設定（請用網頁管理員）。',
  QUOTER: '出報價：可新建聯絡人、寫入項目日誌。不可查財務應收或發送催收／登記收款。',
  UPDATER: '項目日誌：可為項目代輸入更新。不可查財務或管理聯絡人。',
}

function maskPhone(digits: string) {
  const d = digits.replace(/\D/g, '')
  if (d.length < 6) return d || '—'
  return `${d.slice(0, 3)}****${d.slice(-4)}`
}

function skillBlock(skill: WhatsAppSkill) {
  const examples = SKILL_EXAMPLES[skill.intent] || []
  const lines = [`▸ ${skill.label}`]
  if (examples.length) {
    lines.push(...examples.map((e) => `  例：${e}`))
  }
  return lines.join('\n')
}

/**
 * Role-scoped WhatsApp usage guide.
 * Phone → whitelist → linked User.role already resolved into `actor`.
 */
export function buildHelpReply(
  actor: SessionUser,
  focus?: WhatsAppIntent,
  opts?: { phoneDigits?: string | null }
) {
  return buildRoleHelpGuide(actor, { phoneDigits: opts?.phoneDigits, focus })
}

export function buildRoleHelpGuide(
  actor: SessionUser,
  opts?: { phoneDigits?: string | null; focus?: WhatsAppIntent }
) {
  const focus = opts?.focus
  if (focus && focus !== 'help' && focus !== 'unknown') {
    const skill = getSkill(focus)
    if (!skill) {
      return buildRoleHelpGuide(actor, { phoneDigits: opts?.phoneDigits })
    }
    if (skill.capability && !can(actor, skill.capability)) {
      return truncateWhatsAppText(
        [
          `你好 ${actor.name}。`,
          `角色：${ROLE_LABELS[actor.role]}（${actor.role}）`,
          '',
          `你的帳號無權使用「${skill.label}」。`,
          '',
          '回「幫助」查看你可用的全部說明。',
        ].join('\n')
      )
    }
    return truncateWhatsAppText(
      [
        `【${skill.label}｜${ROLE_LABELS[actor.role]}】`,
        skill.helpText,
        '',
        '回「幫助」查看你角色可用的全部說明。',
      ].join('\n')
    )
  }

  const available = listSkillsForActor(actor)
  const phoneLine = opts?.phoneDigits
    ? `核對號碼：${maskPhone(opts.phoneDigits)}`
    : null

  const lines = [
    '【WhatsApp 使用說明】',
    `用戶：${actor.name}`,
    `角色：${ROLE_LABELS[actor.role]}（${actor.role}）`,
    phoneLine,
    '',
    ROLE_BLURB[actor.role],
    '',
    '—— 你可用的指令 ——',
  ].filter((x): x is string => Boolean(x))

  if (!available.length) {
    lines.push('（目前沒有已開放指令；請聯絡管理員檢查白名單與角色。）')
  } else {
    for (const skill of available) {
      lines.push('')
      lines.push(skillBlock(skill))
    }
  }

  lines.push(
    '',
    '—— 通用 ——',
    '· 傳「幫助」或「說明」可再看此頁',
    '· 寫入／發送提醒：系統先給摘要，回「確認」才執行；回「取消」作廢',
    '· 查詢類（應收／逾期／付款通知）即時回覆，無需確認',
    '· 想看單項詳情：怎樣查應收／怎樣付款通知／怎樣新建聯絡人'
  )

  return truncateWhatsAppText(lines.join('\n'))
}
