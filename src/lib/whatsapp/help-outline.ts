import type { SessionUser } from '@/lib/auth'
import type { ModuleId } from '@/lib/modules/catalog'
import { can, canCreateLedger, canUsePersonalWorkspace } from '@/lib/roles'
import type { WhatsAppPillar } from '@/lib/whatsapp/pillars'
import { listSkillsByPillar } from '@/lib/whatsapp/skills/registry'
import type { WhatsAppSkill } from '@/lib/whatsapp/skills/types'

const MENU_INTENTS = new Set([
  'pull_menu',
  'upload_menu',
  'personal_menu',
  'reset_password',
])

/** Whether this actor may run the skill (role + ledger toggle + personal seat). */
export function actorCanUseSkill(actor: SessionUser, skill: WhatsAppSkill): boolean {
  if (MENU_INTENTS.has(skill.intent)) return false
  if (skill.intent === 'open_ledger_entry') return canCreateLedger(actor)
  if (skill.pillar === 'personal') return canUsePersonalWorkspace(actor)
  if (skill.capability) return can(actor, skill.capability)
  return true
}

export function listUsableSkills(
  actor: SessionUser,
  pillar: WhatsAppPillar,
  activeModules: ReadonlySet<ModuleId> | 'all'
): WhatsAppSkill[] {
  return listSkillsByPillar(actor, pillar, activeModules).filter((s) =>
    actorCanUseSkill(actor, s)
  )
}

/** One-line blurb from the skills this role actually has. */
export function blurbForSkills(pillar: WhatsAppPillar, skills: WhatsAppSkill[]): string {
  const labels = skills.map((s) => s.label).slice(0, 4)
  if (!labels.length) return ''
  const joined = labels.join('／')
  if (pillar === 'pull') return `查詢 — ${joined}`
  if (pillar === 'upload') return `寫入 — ${joined}`
  if (pillar === 'personal') return `個人 — ${joined}`
  if (pillar === 'remind') return `提醒 — ${joined}`
  return joined
}

export type HelpCategory = {
  code: string
  aliases: string
  blurb: string
}

/** Top-level H outline rows for this actor (modules + role + seat). */
export function buildHelpCategories(
  actor: SessionUser,
  activeModules: ReadonlySet<ModuleId>
): HelpCategory[] {
  const cats: HelpCategory[] = []

  const pull = listUsableSkills(actor, 'pull', activeModules)
  if (pull.length) {
    cats.push({
      code: 'P',
      aliases: '拉取',
      blurb: blurbForSkills('pull', pull) || '公事查詢',
    })
  }

  const upload = listUsableSkills(actor, 'upload', activeModules)
  if (upload.length) {
    cats.push({
      code: 'U',
      aliases: '上傳',
      blurb: blurbForSkills('upload', upload) || '公事寫入',
    })
  }

  if (activeModules.has('personal') && canUsePersonalWorkspace(actor)) {
    const personal = listUsableSkills(actor, 'personal', activeModules)
    if (personal.length) {
      cats.push({
        code: 'M',
        aliases: '個人',
        blurb: blurbForSkills('personal', personal) || '記事／私帳（不入公司帳）',
      })
    }
  }

  cats.push({
    code: 'PW',
    aliases: '重設密碼',
    blurb: '重設你的登入密碼',
  })

  return cats
}

/** Footer cross-links: only categories this actor can open. */
export function drillDownHint(
  actor: SessionUser,
  activeModules: ReadonlySet<ModuleId>,
  except?: 'P' | 'U' | 'M'
): string {
  const cats = buildHelpCategories(actor, activeModules).filter(
    (c) => c.code !== 'PW' && c.code !== except
  )
  const parts = ['「H」看大綱']
  for (const c of cats) {
    parts.push(`「${c.code}」${c.aliases}`)
  }
  return `回 ${parts.join('；')}`
}
