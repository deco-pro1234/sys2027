/**
 * WhatsApp product surface: company ops (remind/pull/upload) + personal domain (M).
 * Skills must declare a pillar; help text is grouped by these sections.
 */
export type WhatsAppPillar = 'remind' | 'pull' | 'upload' | 'personal'

export const WHATSAPP_PILLAR_ORDER: WhatsAppPillar[] = [
  'remind',
  'pull',
  'upload',
  'personal',
]

export const WHATSAPP_PILLAR_LABELS: Record<
  WhatsAppPillar,
  { title: string; blurb: string }
> = {
  remind: {
    title: '① 提醒',
    blurb: '群組 D-7 工作預告＋排程／日誌即時通知；個人應付應收／財務變動／未完成日報；財務員報價／後加／封存變動；管理員用戶／限權變動；個人記事到期提醒。',
  },
  pull: {
    title: '② 拉取（公事）',
    blurb: '先回「P」或「拉取」睇清單；再回短代號（P1–P11），優先發 PDF／列印頁／通訊錄／搜尋連結。也可自然句（如「ABC公司十二月財報」「查ABC公司聯絡人」「搜尋 九龍」）。',
  },
  upload: {
    title: '③ 上傳（公事）',
    blurb: '先回「U」或「上傳」睇清單；再回短代號（U1–U4）。收支入帳發網頁連結；聯絡人／收款／日誌仍可 WhatsApp 摘要後確認寫入。',
  },
  personal: {
    title: '④ 個人域',
    blurb: '先回「M」或「個人」睇清單；再回 M1–M4 處理個人記事／私帳（不入公司財務）。需公司開通個人板塊且帳號已勾選座位。與 P／U 公事分開。',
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
