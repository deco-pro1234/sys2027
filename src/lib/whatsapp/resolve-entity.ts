import type { SessionUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { assertEntityAccess } from '@/lib/entities'

export type EntityResolveHit = {
  id: string
  name: string
  code: string | null
  depth: number
}

function normalizeQuery(raw: string) {
  return raw
    .trim()
    .replace(/^(實體|代管|公司)\s*[:：]?\s*/i, '')
    .replace(/(的|之)?\s*(財務|財報|報表|收支|通訊錄|聯絡人|聯繫人|contacts?).*$/i, '')
    .replace(/\s+/g, '')
    .slice(0, 80)
}

function scoreHit(q: string, hit: EntityResolveHit) {
  const name = hit.name.replace(/\s+/g, '')
  const code = (hit.code || '').replace(/\s+/g, '')
  const qLower = q.toLowerCase()
  const nameLower = name.toLowerCase()
  const codeLower = code.toLowerCase()
  if (code && codeLower === qLower) return 100
  if (nameLower === qLower) return 95
  if (nameLower.startsWith(qLower) || qLower.startsWith(nameLower)) return 80
  if (codeLower && (codeLower.includes(qLower) || qLower.includes(codeLower))) return 70
  if (nameLower.includes(qLower)) return 60
  // 「ABC公司」vs「ABC」
  const stripped = nameLower.replace(/(有限公司|股份有限公司|公司|企業|集團)$/g, '')
  const qStripped = qLower.replace(/(有限公司|股份有限公司|公司|企業|集團)$/g, '')
  if (stripped && qStripped && (stripped === qStripped || stripped.includes(qStripped))) return 75
  return 40
}

/**
 * Resolve an entity by name／code for a WhatsApp actor.
 * Returns one hit, multiple candidates, or empty.
 */
export async function resolveEntityForActor(
  actor: SessionUser,
  rawQuery: string
): Promise<
  | { kind: 'one'; entity: EntityResolveHit }
  | { kind: 'many'; entities: EntityResolveHit[] }
  | { kind: 'none' }
> {
  const q = normalizeQuery(rawQuery)
  if (!q || q.length < 1) return { kind: 'none' }

  const rows = await prisma.entity.findMany({
    where: {
      status: 'ACTIVE',
      OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { code: { contains: q, mode: 'insensitive' } },
        // Also try without trailing 公司
        ...(q.endsWith('公司')
          ? [
              {
                name: {
                  contains: q.replace(/公司$/, ''),
                  mode: 'insensitive' as const,
                },
              },
            ]
          : [
              {
                name: {
                  contains: `${q}公司`,
                  mode: 'insensitive' as const,
                },
              },
            ]),
      ],
    },
    select: { id: true, name: true, code: true, depth: true },
    take: 25,
  })

  const allowed: EntityResolveHit[] = []
  for (const row of rows) {
    try {
      await assertEntityAccess(actor, row.id, 'VIEW')
      allowed.push(row)
    } catch {
      // skip unauthorized
    }
  }

  if (!allowed.length) return { kind: 'none' }

  allowed.sort((a, b) => scoreHit(q, b) - scoreHit(q, a) || a.name.localeCompare(b.name, 'zh-HK'))

  const top = scoreHit(q, allowed[0])
  const strong = allowed.filter((e) => scoreHit(q, e) >= Math.max(60, top - 10))
  if (strong.length === 1 || (allowed.length === 1 && top >= 60)) {
    return { kind: 'one', entity: allowed[0] }
  }
  // Exact code／name wins even if others substring-match
  const exact = allowed.find((e) => scoreHit(q, e) >= 95)
  if (exact) return { kind: 'one', entity: exact }

  return { kind: 'many', entities: allowed.slice(0, 5) }
}

function isPlausibleEntityName(name: string) {
  return (
    name.length >= 2 &&
    !/^(本|上|下|今|這個|今個|我|你|的|想|要|睇|查|幫|請|綜合|全|全部)$/.test(name) &&
    !/^(公司|企業|集團|有限公司|股份有限公司|通訊錄|聯絡人|聯繫人)$/.test(name)
  )
}

/** Pull a likely org／entity name from natural report／通訊錄 requests. */
export function extractEntityQuery(text: string): string {
  const labeled = (() => {
    const lines = text.split(/\r?\n/)
    for (const line of lines) {
      const trimmed = line.trim()
      for (const label of ['實體', '實體名', '實體名稱', '代管', '代管公司', 'entity']) {
        const re = new RegExp(`^${label}\\s*[:：]?\\s*(.+)$`, 'i')
        const m = trimmed.match(re)
        if (m?.[1]?.trim()) return m[1].trim()
      }
    }
    return ''
  })()
  if (labeled) {
    return labeled
      .replace(/^(財務|財報|報表|通訊錄|聯絡人|查|睇)\s*/i, '')
      .replace(/\s*(的|之)?\s*(財務|財報|報表|通訊錄|聯絡人|聯繫人).*$/i, '')
      .trim()
  }

  // 「我想要ABC公司十二月份的財務報表」「ABC公司本月財報」「查ABC公司聯絡人」
  const lead =
    '(?:我想要|我想|想要|我要|要|睇|查|幫我|唔該|請)?\\s*(?:睇下|睇吓|查看)?'
  const org =
    '([A-Za-z0-9\\u4e00-\\u9fff][A-Za-z0-9\\u4e00-\\u9fff・‧.\\-]{0,39}?(?:有限公司|股份有限公司|公司|企業|集團)?)'
  const period =
    '(?:(?:20\\d{2})\\s*年\\s*)?(?:本月|上月|下月|這個月|今個月|(?:[一二三四五六七八九十]+|\\d{1,2})\\s*月份?)'
  const doc = '(?:財務報表|財務報告|財報|報表|收支)'
  const contactsDoc = '(?:通訊錄|聯絡人|聯繫人|contacts?)'
  const beforePeriod = text.match(
    new RegExp(`${lead}\\s*${org}\\s*(?:的|之)?\\s*${period}\\s*(?:的|之)?\\s*${doc}`)
  )
  if (beforePeriod?.[1]) {
    const name = beforePeriod[1].trim()
    if (isPlausibleEntityName(name)) return name
  }
  const beforeDoc = text.match(
    new RegExp(`${lead}\\s*${org}\\s*(?:的|之)?\\s*${doc}`)
  )
  if (beforeDoc?.[1]) {
    const name = beforeDoc[1].trim()
    if (isPlausibleEntityName(name)) return name
  }
  const beforeContacts = text.match(
    new RegExp(`${lead}\\s*${org}\\s*(?:的|之)?\\s*${contactsDoc}`)
  )
  if (beforeContacts?.[1]) {
    const name = beforeContacts[1].trim()
    if (isPlausibleEntityName(name)) return name
  }
  const contactsThenOrg = text.match(
    new RegExp(
      `(?:實體)?\\s*${contactsDoc}\\s*[:：]?\\s*${org}|${contactsDoc}\\s*[:：]?\\s*${org}`
    )
  )
  if (contactsThenOrg?.[1]) {
    const name = contactsThenOrg[1].trim()
    if (isPlausibleEntityName(name)) return name
  }

  const afterEntityWord = text.match(
    /(?:實體|代管)\s*[:：]?\s*([A-Za-z0-9\u4e00-\u9fff][A-Za-z0-9\u4e00-\u9fff・‧.\-]{0,39})/
  )
  if (afterEntityWord?.[1]) {
    return afterEntityWord[1]
      .replace(/\s*(的|之)?\s*(財務|財報|報表|通訊錄|聯絡人|聯繫人).*$/i, '')
      .trim()
  }

  return ''
}
