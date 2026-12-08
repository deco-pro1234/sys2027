import type { SessionUser } from '@/lib/auth'
import { ROLE_LABELS, can } from '@/lib/roles'
import { listSkillsByPillar } from '@/lib/whatsapp/skills/registry'
import type { WhatsAppIntent, WhatsAppSkill } from '@/lib/whatsapp/skills/types'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import { PLANNED_WHATSAPP_SKILLS, WHATSAPP_PILLAR_LABELS } from '@/lib/whatsapp/pillars'

const MENU_EXAMPLES: Partial<Record<WhatsAppIntent, string[]>> = {
  company_finance_report: ['綜合財務報表', '本月財務報表'],
  project_finance_report: ['財務報告 P-2026-001'],
  list_quotes: ['報價單 Q-2026-0001', '報價清單'],
  payment_notice: ['付款通知 P-2026-001'],
  open_schedule: ['工作項目', '排程 PDF'],
  query_receivables: ['本月應收', '查應收 2026-04'],
  query_overdue: ['逾期未收'],
  list_projects: ['項目清單'],
}

function actorCanUsePullSkill(actor: SessionUser, skill: WhatsAppSkill) {
  if (skill.intent === 'pull_menu') return false
  if (skill.capability) return can(actor, skill.capability)
  return true
}

/** Reply when user sends bare「拉取」／「報表」— list commands they can type next. */
export function buildPullMenuReply(actor: SessionUser) {
  const meta = WHATSAPP_PILLAR_LABELS.pull
  const skills = listSkillsByPillar(actor, 'pull').filter((s) =>
    actorCanUsePullSkill(actor, s)
  )
  const planned = PLANNED_WHATSAPP_SKILLS.filter((p) => p.pillar === 'pull')

  const lines = [
    '【拉取清單】',
    `用戶：${actor.name}`,
    `角色：${ROLE_LABELS[actor.role]}（${actor.role}）`,
    '',
    meta.blurb,
    '',
    '請回下列指令名稱（多數會直接給 PDF／列印頁連結）：',
  ]

  if (!skills.length) {
    lines.push('', '（暫無你可用的拉取指令）')
  } else {
    for (const skill of skills) {
      lines.push('')
      lines.push(`▸ ${skill.label}`)
      const examples = MENU_EXAMPLES[skill.intent] || []
      for (const e of examples) lines.push(`  例：${e}`)
      lines.push('  → 回覆網頁／PDF 連結（最快下載）')
    }
  }

  if (planned.length) {
    lines.push('', '· 規劃中：')
    for (const p of planned) {
      lines.push(`  · ${p.label}`)
    }
  }

  lines.push('', '回「幫助」查看提醒／拉取／上傳完整說明。')

  return truncateWhatsAppText(lines.join('\n'))
}
