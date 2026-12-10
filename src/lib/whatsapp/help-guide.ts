import type { SessionUser } from '@/lib/auth'
import { getActiveModuleIds, isModuleActive } from '@/lib/modules'
import { ROLE_LABELS, can } from '@/lib/roles'
import { getSkill } from '@/lib/whatsapp/skills/registry'
import type { WhatsAppIntent } from '@/lib/whatsapp/skills/types'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'
import {
  buildHelpCategories,
  drillDownHint,
  listUsableSkills,
} from '@/lib/whatsapp/help-outline'

function maskPhone(digits: string) {
  const d = digits.replace(/\D/g, '')
  if (d.length < 6) return d || '—'
  return `${d.slice(0, 3)}****${d.slice(-4)}`
}

/**
 * Top-level help = short outline of categories this role may use.
 * Drill down: P / U / M（filtered lists）or skill helpText when focus is set.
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
  const activeModules = await getActiveModuleIds()
  const hint = drillDownHint(actor, activeModules)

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
          hint + '。',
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
          '回「H」看你目前可用的大類。',
        ].join('\n')
      )
    }

    if (focus === 'pull_menu') {
      const n = listUsableSkills(actor, 'pull', activeModules).length
      if (!n) {
        return truncateWhatsAppText(
          [
            `你好 ${actor.name}。`,
            `角色：${ROLE_LABELS[actor.role]}`,
            '',
            '你的角色暫無可用的拉取（查詢）指令。',
            '',
            hint + '。',
          ].join('\n')
        )
      }
      return truncateWhatsAppText(
        [
          `你好 ${actor.name}。`,
          '',
          '拉取（查詢）→ 請直接回「P」。',
          '只會列出你有權限的短代號，再選一項。',
        ].join('\n')
      )
    }
    if (focus === 'upload_menu') {
      const n = listUsableSkills(actor, 'upload', activeModules).length
      if (!n) {
        return truncateWhatsAppText(
          [
            `你好 ${actor.name}。`,
            `角色：${ROLE_LABELS[actor.role]}`,
            '',
            '你的角色暫無可用的上傳（寫入）指令。',
            '',
            hint + '。',
          ].join('\n')
        )
      }
      return truncateWhatsAppText(
        [
          `你好 ${actor.name}。`,
          '',
          '上傳（寫入）→ 請直接回「U」。',
          '只會列出你有權限的短代號，再選一項。',
        ].join('\n')
      )
    }
    if (focus === 'personal_menu') {
      const n = listUsableSkills(actor, 'personal', activeModules).length
      if (!n) {
        return truncateWhatsAppText(
          [
            `你好 ${actor.name}。`,
            `角色：${ROLE_LABELS[actor.role]}`,
            '',
            '個人域未開放（需公司開通板塊並勾選你的座位）。',
            '',
            hint + '。',
          ].join('\n')
        )
      }
      return truncateWhatsAppText(
        [
          `你好 ${actor.name}。`,
          '',
          '個人域 → 請直接回「M」。',
          '只會列出你的記事／私帳短代號。',
        ].join('\n')
      )
    }

    const code = skill.shortCodes?.[0]
    return truncateWhatsAppText(
      [code ? `【${code} ${skill.label}】` : `【${skill.label}】`, skill.helpText, '', hint + '。'].join(
        '\n'
      )
    )
  }

  const phoneLine = opts?.phoneDigits
    ? `核對號碼：${maskPhone(opts.phoneDigits)}`
    : null

  const cats = buildHelpCategories(actor, activeModules)
  const firstDrill = cats.find((c) => c.code === 'U' || c.code === 'P' || c.code === 'M')

  const lines = [
    `你好 ${actor.name}`,
    `角色：${ROLE_LABELS[actor.role]}`,
    phoneLine,
    '',
    '【幫助大綱 · 依你的權限】',
    '回代號縮窄範圍（自然句／粵語亦可）：',
    ...cats.map((c) => `· ${c.code}　${c.aliases} — ${c.blurb}`),
    '',
    firstDrill
      ? `例：想睇「${firstDrill.aliases}」全部功能 → 回「${firstDrill.code}」`
      : null,
    '不列齊短代號；只顯示你可用的大類。回「H」重看大綱。',
  ]

  return truncateWhatsAppText(lines.filter((x): x is string => Boolean(x)).join('\n'))
}
