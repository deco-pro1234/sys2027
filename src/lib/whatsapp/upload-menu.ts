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
  open_ledger_entry: ['U1'],
  create_contact: ['U2', 'U2＋公司／聯絡人／電話'],
  record_payment: ['U3', 'U3＋項目／金額'],
  add_project_update: ['U4 P-xxx 內容…'],
}

/** Reply when user sends bare「上傳」／U — only skills this role may use. */
export async function buildUploadMenuReply(actor: SessionUser) {
  const activeModules = await getActiveModuleIds()
  const skills = listUsableSkills(actor, 'upload', activeModules)
  const planned = PLANNED_WHATSAPP_SKILLS.filter((p) => p.pillar === 'upload')
  const blurb = blurbForSkills('upload', skills)

  const lines = [
    '【上傳清單】',
    `用戶：${actor.name}`,
    `角色：${ROLE_LABELS[actor.role]}（${actor.role}）`,
    '',
    blurb || '依你的權限列出可寫入指令。',
    '',
    '請回短代號：',
  ]

  if (!skills.length) {
    lines.push('', '（暫無你可用的上傳指令）')
  } else {
    for (const skill of skills) {
      const code = skill.shortCodes?.[0]
      lines.push('')
      lines.push(code ? `▸ ${code}　${skill.label}` : `▸ ${skill.label}`)
      const examples = MENU_EXAMPLES[skill.intent] || []
      for (const e of examples) lines.push(`  例：${e}`)
      if (skill.intent === 'open_ledger_entry') {
        lines.push('  → 回覆網頁入帳連結（不在對話輸入金額）')
      } else if (skill.requiresConfirm !== false) {
        lines.push('  → WhatsApp 摘要後回「確認」才寫入')
      }
    }
  }

  if (planned.length) {
    lines.push('', '· 規劃中（稍後同樣以清單／連結方式）：')
    for (const p of planned) {
      lines.push(`  · ${p.label}`)
    }
  }

  lines.push('', drillDownHint(actor, activeModules, 'U') + '。')

  return truncateWhatsAppText(lines.join('\n'))
}
