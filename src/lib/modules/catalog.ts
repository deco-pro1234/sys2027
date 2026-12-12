export const MODULE_IDS = [
  'finance',
  'quotes',
  'contacts',
  'projects',
  'whatsapp',
  'ai',
  'entities',
  'personal',
  'multi-currency',
] as const

export type ModuleId = (typeof MODULE_IDS)[number]

/** Pre-split bundle id; still read for entitlement migration / fallback. */
export const LEGACY_QUOTES_OPS_MODULE_ID = 'quotes-ops'

export type ModuleDefinition = {
  id: ModuleId
  label: string
  description: string
  /**
   * When ensureEntitlementRowsSeeded inserts a missing row.
   * Default true (legacy modules). Sellable add-ons may set false.
   */
  seedEnabled?: boolean
}

export const MODULE_CATALOG: ModuleDefinition[] = [
  {
    id: 'finance',
    label: '恆常收支',
    description: 'Ledger 入帳、公司報表、應付（不含 AI／OCR 呼叫）',
  },
  {
    id: 'quotes',
    label: '報價',
    description: '報價單、接單確認（訂單）；不必然建立項目或應收',
  },
  {
    id: 'contacts',
    label: '聯絡人',
    description: '全域客戶／聯絡人總表；報價、實體、財務應收共用',
  },
  {
    id: 'projects',
    label: '項目／工作',
    description: '項目、排程、後加單、項目應收與營運日誌',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    description: '閘道、指令、提醒（需至少一個業務板塊）',
  },
  {
    id: 'ai',
    label: 'AI',
    description: '收據／報價 OCR、Vision、WhatsApp 意圖／潤飾（耗模型）',
  },
  {
    id: 'entities',
    label: '實體',
    description: '代管公司／分支／單元樹：入帳關聯、向上彙總報表、文件、事項、合約',
    seedEnabled: false,
  },
  {
    id: 'personal',
    label: '個人記事／私帳',
    description: '使用者私人記事與私帳（不入公司財務）；公司開通後於設定勾選可用用戶',
    seedEnabled: false,
  },
  {
    id: 'multi-currency',
    label: '多幣記帳／結算',
    description:
      '公帳／私帳按幣種入帳（同一帳本）；以公司本位幣合計；綜合結算頁。未開通時強制 HKD',
    seedEnabled: false,
  },
]

export function isModuleId(value: string): value is ModuleId {
  return (MODULE_IDS as readonly string[]).includes(value)
}

export function moduleLabel(id: string) {
  if (id === LEGACY_QUOTES_OPS_MODULE_ID) return '報價＋項目／工作（舊）'
  return MODULE_CATALOG.find((m) => m.id === id)?.label || id
}

/** Path prefix → module (platform paths omitted). */
export function moduleForPath(pathname: string): ModuleId | null {
  if (
    pathname === '/finance' ||
    pathname.startsWith('/finance/') ||
    pathname.startsWith('/api/finance/')
  ) {
    return 'finance'
  }
  if (
    pathname === '/quotes' ||
    pathname.startsWith('/quotes/') ||
    pathname.startsWith('/api/quotes/')
  ) {
    return 'quotes'
  }
  if (pathname === '/contacts' || pathname.startsWith('/contacts/')) {
    return 'contacts'
  }
  if (
    pathname === '/projects' ||
    pathname.startsWith('/projects/') ||
    pathname === '/schedule' ||
    pathname.startsWith('/schedule/') ||
    pathname.startsWith('/api/schedule/')
  ) {
    return 'projects'
  }
  if (
    pathname === '/settings/whatsapp' ||
    pathname.startsWith('/settings/whatsapp/') ||
    pathname.startsWith('/api/whatsapp/')
  ) {
    return 'whatsapp'
  }
  if (
    pathname === '/settings/ai' ||
    pathname.startsWith('/settings/ai/') ||
    pathname.startsWith('/api/finance/ledger-ocr') ||
    pathname.startsWith('/api/quotes/scope-ocr') ||
    pathname.startsWith('/api/contacts/card-ocr')
  ) {
    return 'ai'
  }
  if (pathname === '/entities' || pathname.startsWith('/entities/')) {
    return 'entities'
  }
  if (
    pathname === '/personal' ||
    pathname.startsWith('/personal/') ||
    pathname.startsWith('/api/personal/')
  ) {
    return 'personal'
  }
  return null
}

export function moduleForNavHref(href: string): ModuleId | null {
  if (href === '/finance') return 'finance'
  if (href === '/quotes') return 'quotes'
  if (href === '/contacts') return 'contacts'
  if (href === '/projects' || href === '/schedule') return 'projects'
  if (href === '/entities') return 'entities'
  if (href === '/personal') return 'personal'
  return null
}
