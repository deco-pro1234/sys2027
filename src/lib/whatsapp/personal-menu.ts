import type { SessionUser } from '@/lib/auth'
import { getActiveModuleIds } from '@/lib/modules'
import { ROLE_LABELS, canUsePersonalWorkspace } from '@/lib/roles'
import { listSkillsByPillar } from '@/lib/whatsapp/skills/registry'
import type { WhatsAppIntent } from '@/lib/whatsapp/skills/types'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import { WHATSAPP_PILLAR_LABELS } from '@/lib/whatsapp/pillars'
import { requirePersonalWhatsAppAccess } from '@/lib/whatsapp/personal-access'
import { appPath } from '@/lib/app-url'

const MENU_EXAMPLES: Partial<Record<WhatsAppIntent, string[]>> = {
  personal_note: ['M1 明天交租', '記事 買禮物'],
  list_personal_notes: ['M2', '記事清單'],
  personal_ledger: ['M3 支出 88 午餐', '私帳 收入 5000'],
  list_personal_ledger: ['M4', '私帳清單'],
}

/** Reply when user sends「M」／「個人」— personal domain only (not company P/U). */
export async function buildPersonalMenuReply(actor: SessionUser) {
  const access = await requirePersonalWhatsAppAccess(actor)
  if (!access.ok) {
    return truncateWhatsAppText(
      [
        '【個人域】',
        `用戶：${actor.name}`,
        `角色：${ROLE_LABELS[actor.role]}`,
        '',
        access.replyText,
        '',
        '公事請回「P」（拉取）或「U」（上傳）。',
      ].join('\n')
    )
  }

  const meta = WHATSAPP_PILLAR_LABELS.personal
  const activeModules = await getActiveModuleIds()
  const skills = listSkillsByPillar(actor, 'personal', activeModules).filter(
    (s) => s.intent !== 'personal_menu'
  )

  const lines = [
    '【個人域 · 記事／私帳】',
    `用戶：${actor.name}`,
    `角色：${ROLE_LABELS[actor.role]}`,
    canUsePersonalWorkspace(actor) ? '座位：已開通' : null,
    '',
    meta.blurb,
    '',
    '與公事分開：P／U＝公司；M＝個人。請回短代號：',
  ]

  for (const skill of skills) {
    const code = skill.shortCodes?.[0]
    lines.push('')
    lines.push(code ? `▸ ${code}　${skill.label}` : `▸ ${skill.label}`)
    const examples = MENU_EXAMPLES[skill.intent] || []
    for (const e of examples) lines.push(`  例：${e}`)
  }

  lines.push('', `網頁：${appPath('/personal')}`, '回「H」看大綱；「P」／「U」公事。')

  return truncateWhatsAppText(lines.filter(Boolean).join('\n'))
}
