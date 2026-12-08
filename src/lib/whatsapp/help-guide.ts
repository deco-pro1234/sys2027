import type { SessionUser } from '@/lib/auth'
import { ROLE_LABELS, can } from '@/lib/roles'
import { getSkill } from '@/lib/whatsapp/skills/registry'
import type { WhatsAppIntent } from '@/lib/whatsapp/skills/types'
import { truncateWhatsAppText } from '@/lib/whatsapp/format-receivables-text'

function maskPhone(digits: string) {
  const d = digits.replace(/\D/g, '')
  if (d.length < 6) return d || '—'
  return `${d.slice(0, 3)}****${d.slice(-4)}`
}

/**
 * Role-scoped WhatsApp usage guide — keep short.
 * Detail lives in「拉取」／「上傳」menus, not in this card.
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
          `角色：${ROLE_LABELS[actor.role]}`,
          '',
          `你的帳號無權使用「${skill.label}」。`,
          '',
          '回「拉取」或「上傳」查看操作清單。',
        ].join('\n')
      )
    }

    if (focus === 'pull_menu') {
      return truncateWhatsAppText(
        [
          `你好 ${actor.name}。`,
          '',
          '請直接回「拉取」或「報表」，系統會列出操作提示。',
        ].join('\n')
      )
    }
    if (focus === 'upload_menu') {
      return truncateWhatsAppText(
        [
          `你好 ${actor.name}。`,
          '',
          '請直接回「上傳」，系統會列出操作提示。',
        ].join('\n')
      )
    }

    return truncateWhatsAppText(
      [
        `【${skill.label}】`,
        skill.helpText,
        '',
        '或回「拉取」／「上傳」查看操作清單。',
      ].join('\n')
    )
  }

  const phoneLine = opts?.phoneDigits
    ? `核對號碼：${maskPhone(opts.phoneDigits)}`
    : null

  return truncateWhatsAppText(
    [
      `你好 ${actor.name}`,
      `角色：${ROLE_LABELS[actor.role]}`,
      phoneLine,
      '',
      '發送關鍵字即可取得操作提示：',
      '· 拉取（或「報表」）→ 報表／報價／付款通知／排程等清單',
      '· 上傳 → 入帳／聯絡人／日誌等清單',
      '',
      '回「幫助」可再看此提示。',
    ]
      .filter((x): x is string => Boolean(x))
      .join('\n')
  )
}
