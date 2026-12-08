import type { UserRole } from '@prisma/client'
import type { SessionUser } from '@/lib/auth'
import { ROLE_LABELS, can } from '@/lib/roles'
import { getSkill, listSkillsByPillar } from '@/lib/whatsapp/skills/registry'
import type { WhatsAppIntent, WhatsAppSkill } from '@/lib/whatsapp/skills/types'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import {
  PLANNED_WHATSAPP_SKILLS,
  WHATSAPP_PILLAR_LABELS,
  WHATSAPP_PILLAR_ORDER,
  type WhatsAppPillar,
} from '@/lib/whatsapp/pillars'

/** Short examples shown under each skill in the role help card. */
const SKILL_EXAMPLES: Partial<Record<WhatsAppIntent, string[]>> = {
  create_contact: ['新建聯絡人（附公司／電話／Email）'],
  query_receivables: ['本月應收', '下月應收', '查應收 2026-04'],
  query_overdue: ['逾期未收', '查過期未付'],
  payment_notice: ['付款通知 P-2026-001'],
  remind_receivables: ['發送收款提醒', '催收提醒', '應付應收日報'],
  record_payment: ['登記收款（項目＋金額；可指定期數）'],
  add_project_update: ['項目更新 P-xxx 內容…'],
  list_projects: ['項目清單', '查項目', '進行中項目'],
  list_quotes: ['報價清單', '報價單 Q-2026-0001', '報價 PDF Q-xxx'],
  open_schedule: ['工作項目', '排程 PDF', '本月工作清單'],
  project_finance_report: ['財務報告 P-2026-001', '項目盈虧 P-xxx'],
  company_finance_report: ['綜合財務報表', '本月財務報表'],
  pull_menu: ['拉取', '報表', '拉取清單'],
}

const ROLE_BLURB: Record<UserRole, string> = {
  ADMIN: '管理員：三板塊（提醒／拉取／上傳）內已開放指令皆可用。',
  FINANCE: '財務員：回「拉取／報表」睇清單；提醒＋財務 PDF；上傳可登記收款與新建聯絡人。',
  QUOTER: '業務員：回「拉取」睇清單；報價／付款通知 PDF；上傳可新建聯絡人、項目日誌。',
  UPDATER: '成員：回「拉取」睇清單；可拉取項目／排程。財務報表請用財務員角色。',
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

function pillarSection(actor: SessionUser, pillar: WhatsAppPillar) {
  const meta = WHATSAPP_PILLAR_LABELS[pillar]
  const live = listSkillsByPillar(actor, pillar)
  const planned = PLANNED_WHATSAPP_SKILLS.filter((p) => p.pillar === pillar)
  const lines = [`—— ${meta.title} ——`, meta.blurb]
  if (live.length) {
    for (const skill of live) {
      lines.push('')
      lines.push(skillBlock(skill))
    }
  } else {
    lines.push('', '（此板塊暫無你可用的已上線指令）')
  }
  if (planned.length) {
    lines.push('', '· 規劃中：')
    for (const p of planned) {
      lines.push(`  · ${p.label}（${p.note}）`)
    }
  }
  return lines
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

  const phoneLine = opts?.phoneDigits
    ? `核對號碼：${maskPhone(opts.phoneDigits)}`
    : null

  const lines = [
    '【WhatsApp 使用說明｜三板塊】',
    `用戶：${actor.name}`,
    `角色：${ROLE_LABELS[actor.role]}（${actor.role}）`,
    phoneLine,
    '',
    ROLE_BLURB[actor.role],
    '',
  ].filter((x): x is string => Boolean(x))

  for (const pillar of WHATSAPP_PILLAR_ORDER) {
    lines.push(...pillarSection(actor, pillar))
    lines.push('')
  }

  lines.push(
    '—— 通用 ——',
    '· 傳「幫助」或「說明」可再看此頁',
    '· 上傳／提醒寫入：系統先給摘要，回「確認」才執行；回「取消」作廢',
    '· 傳「拉取」或「報表」睇拉取清單；再回指令名取得 PDF／列印頁連結',
    '· 想看單項詳情：怎樣查應收／怎樣付款通知／怎樣查報價／怎樣排程'
  )

  return truncateWhatsAppText(lines.join('\n'))
}
