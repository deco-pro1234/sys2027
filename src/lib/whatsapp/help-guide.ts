import type { SessionUser } from '@/lib/auth'
import { getActiveModuleIds, isModuleActive } from '@/lib/modules'
import { ROLE_LABELS, can, canUsePersonalWorkspace } from '@/lib/roles'
import { getSkill } from '@/lib/whatsapp/skills/registry'
import type { WhatsAppIntent } from '@/lib/whatsapp/skills/types'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'

function maskPhone(digits: string) {
  const d = digits.replace(/\D/g, '')
  if (d.length < 6) return d || '—'
  return `${d.slice(0, 3)}****${d.slice(-4)}`
}

/**
 * Top-level help = short outline only.
 * Drill down: P / U / M（and skill helpText when focus is set）.
 */
export async function buildHelpReply(
  actor: SessionUser,
  focus?: WhatsAppIntent,
  opts?: { phoneDigits?: string | null }
) {
  return buildRoleHelpGuide(actor, { phoneDigits: opts?.phoneDigits, focus })
}

export async function buildRoleHelpGuide(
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
          `角色：${ROLE_LABELS[actor.role]}`,
          '',
          `你的帳號無權使用「${skill.label}」。`,
          '',
          '回「H」看大綱，或「P」／「U」／「M」縮窄範圍。',
        ].join('\n')
      )
    }
    if (skill.moduleId && !(await isModuleActive(skill.moduleId))) {
      return truncateWhatsAppText(
        [
          `你好 ${actor.name}。`,
          '',
          `「${skill.label}」所屬板塊尚未開通或已到期。`,
          '',
          '回「H」看目前可用大類。',
        ].join('\n')
      )
    }

    if (focus === 'pull_menu') {
      return truncateWhatsAppText(
        [
          `你好 ${actor.name}。`,
          '',
          '拉取（公事查詢）→ 請直接回「P」。',
          '系統會列出 P1、P2… 再選一項。',
        ].join('\n')
      )
    }
    if (focus === 'upload_menu') {
      return truncateWhatsAppText(
        [
          `你好 ${actor.name}。`,
          '',
          '上傳（公事寫入）→ 請直接回「U」。',
          '系統會列出 U1、U2… 再選一項。',
        ].join('\n')
      )
    }
    if (focus === 'personal_menu') {
      return truncateWhatsAppText(
        [
          `你好 ${actor.name}。`,
          '',
          '個人域（記事／私帳）→ 請直接回「M」。',
          '系統會列出 M1–M4 再選一項。',
        ].join('\n')
      )
    }

    const code = skill.shortCodes?.[0]
    return truncateWhatsAppText(
      [
        code ? `【${code} ${skill.label}】` : `【${skill.label}】`,
        skill.helpText,
        '',
        '回「H」看大綱；「P」／「U」／「M」睇該類清單。',
      ].join('\n')
    )
  }

  const phoneLine = opts?.phoneDigits
    ? `核對號碼：${maskPhone(opts.phoneDigits)}`
    : null

  const activeModules = await getActiveModuleIds()
  const personalOn = activeModules.has('personal')
  const showPersonal = personalOn && canUsePersonalWorkspace(actor)

  const lines = [
    `你好 ${actor.name}`,
    `角色：${ROLE_LABELS[actor.role]}`,
    phoneLine,
    '',
    '【幫助大綱】回代號縮窄範圍（自然句／粵語亦可）：',
    '· P　拉取 — 報表／PDF／通訊錄／搜尋',
    '· U　上傳 — 公司入帳／聯絡人／日誌',
    showPersonal
      ? '· M　個人 — 記事／私帳（不入公司帳）'
      : personalOn
        ? '· M　個人 — 需管理員勾選你的座位後可用'
        : null,
    '· PW　重設密碼',
    '',
    '例：想睇上傳全部功能 → 回「U」',
    '不列齊全部短代號；逐層選擇即可。回「H」重看大綱。',
  ]

  return truncateWhatsAppText(lines.filter((x): x is string => Boolean(x)).join('\n'))
}
