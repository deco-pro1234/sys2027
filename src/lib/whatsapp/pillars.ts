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
    blurb: '群組 D-7 工作預告；個人應付應收日報、財務變動日報、未完成事項日報；用戶變動／即時排程變更陸續補。',
  },
  pull: {
    title: '② 拉取',
    blurb: '報表與清單即時回覆（無需確認）：應收、項目、報價、付款通知等。',
  },
  upload: {
    title: '③ 上傳',
    blurb: '寫入前先摘要，回「確認」才執行：聯絡人、收款、日誌；其後擴收支／報價／工作／後加單。',
  },
}

/** Roadmap rows shown under help when not yet implemented as live skills. */
export type PlannedWhatsAppSkill = {
  pillar: WhatsAppPillar
  label: string
  note: string
}

export const PLANNED_WHATSAPP_SKILLS: PlannedWhatsAppSkill[] = [
  {
    pillar: 'remind',
    label: '群組：排程變更／日誌更新即時通知',
    note: '開發中：而家有 D-7 日報；事件驅動稍後',
  },
  {
    pillar: 'remind',
    label: '個人：用戶限權／用戶變動通知',
    note: '開發中：應付應收／財務變動日報已上線',
  },
  {
    pillar: 'pull',
    label: '項目財務報表摘要',
    note: '開發中：對齊網頁項目財務報告',
  },
  {
    pillar: 'upload',
    label: '收支入帳（Ledger）',
    note: '開發中：收入／支出＋分類＋可選項目',
  },
  {
    pillar: 'upload',
    label: '新建報價單',
    note: '開發中：客戶＋標題＋金額行後確認',
  },
  {
    pillar: 'upload',
    label: '新建項目工作（排程行）',
    note: '開發中：對齊項目工作板塊',
  },
  {
    pillar: 'upload',
    label: '新建後加單',
    note: '開發中：對齊項目後加單',
  },
]
