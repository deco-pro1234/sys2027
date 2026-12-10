import type { SessionUser } from '@/lib/auth'
import { getActiveModuleIds } from '@/lib/modules'
import { ROLE_LABELS } from '@/lib/roles'
import type { WhatsAppIntent } from '@/lib/whatsapp/skills/types'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import { PLANNED_WHATSAPP_SKILLS } from '@/lib/whatsapp/pillars'
import {
  blurbForSkills,
  drillDownHint,
  listUsableSkills,
} from '@/lib/whatsapp/help-outline'

const MENU_EXAMPLES: Partial<Record<WhatsAppIntent, string[]>> = {
  company_finance_report: ['P1', 'P1 本月'],
  project_finance_report: ['P2 P-2026-001'],
  list_quotes: ['P3', 'P3 Q-2026-0001'],
  payment_notice: ['P4 P-2026-001'],
  open_schedule: ['P5', 'P5 本月'],
  query_receivables: ['P6', 'P6 下月'],
  query_overdue: ['P7'],
  list_projects: ['P8'],
  entity_finance_report: ['P9 ABC公司 十二月', '我想要ABC公司十二月份的財務報表'],
  list_entity_contacts: ['P10 ABC公司', '查ABC公司聯絡人'],
  global_search: ['P11 ABC', '搜尋 九龍'],
}

/** Reply when user sends bare「拉取」／「報表」／P — only skills this role may use. */
export async function buildPullMenuReply(actor: SessionUser) {
  const activeModules = await getActiveModuleIds()
  const skills = listUsableSkills(actor, 'pull', activeModules)
  const planned = PLANNED_WHATSAPP_SKILLS.filter((p) => p.pillar === 'pull')
  const blurb = blurbForSkills('pull', skills)

  const lines = [
    '【拉取清單】',
    `用戶：${actor.name}`,
    `角色：${ROLE_LABELS[actor.role]}（${actor.role}）`,
    '',
    blurb || '依你的權限列出可查詢指令。',
    '',
    '請回短代號（可加參數）：',
  ]

  if (!skills.length) {
    lines.push('', '（暫無你可用的拉取指令）')
  } else {
    for (const skill of skills) {
      const code = skill.shortCodes?.[0]
      lines.push('')
      lines.push(code ? `▸ ${code}　${skill.label}` : `▸ ${skill.label}`)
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

  lines.push('', drillDownHint(actor, activeModules, 'P') + '。')

  return truncateWhatsAppText(lines.join('\n'))
}
