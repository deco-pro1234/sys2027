/**
 * WhatsApp product surface is built from three pillars (no AI required).
 * Skills must declare a pillar; help text is grouped by these sections.
 */
export type WhatsAppPillar = 'remind' | 'pull' | 'upload'

export const WHATSAPP_PILLAR_ORDER: WhatsAppPillar[] = ['remind', 'pull', 'upload']

export const WHATSAPP_PILLAR_LABELS: Record<
  WhatsAppPillar,
  { title: string; blurb: string }
> = {
  remind: {
    title: '① 提醒',
    blurb: '群組 D-7 工作預告＋排程／日誌即時通知；個人應付應收／財務變動／未完成日報；財務員報價／後加／封存變動；管理員用戶／限權變動。',
  },
  pull: {
    title: '② 拉取',
    blurb: '先回「P」或「拉取」睇清單；再回短代號（P1–P11），優先發 PDF／列印頁／通訊錄／搜尋連結。也可自然句（如「ABC公司十二月財報」「查ABC公司聯絡人」「搜尋 九龍」）。',
  },
  upload: {
    title: '③ 上傳',
    blurb: '先回「U」或「上傳」睇清單；再回短代號（U1–U4）。收支入帳發網頁連結；聯絡人／收款／日誌仍可 WhatsApp 摘要後確認寫入。',
  },
}

/**
 * Optional roadmap rows for pull/upload menus.
 * Keep empty in production so help does not advertise unimplemented commands.
 * Add entries only while a skill is actively being built.
 */
export type PlannedWhatsAppSkill = {
  pillar: WhatsAppPillar
  label: string
  note: string
}

export const PLANNED_WHATSAPP_SKILLS: PlannedWhatsAppSkill[] = []
