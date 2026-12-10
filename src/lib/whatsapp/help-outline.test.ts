import { describe, expect, it } from 'vitest'
import type { SessionUser } from '@/lib/auth'
import { buildHelpCategories, listUsableSkills } from './help-outline'

function actor(partial: Partial<SessionUser> & Pick<SessionUser, 'role'>): SessionUser {
  return {
    userId: 'u1',
    email: 'a@b.c',
    name: 'Test',
    canCreateLedgerEntries: false,
    canUsePersonal: false,
    isPlatformAdmin: false,
    ...partial,
  }
}

const allModules = new Set([
  'whatsapp',
  'finance',
  'quotes',
  'projects',
  'contacts',
  'entities',
  'personal',
  'ai',
]) as Set<import('@/lib/modules/catalog').ModuleId>

describe('help-outline role scoping', () => {
  it('hides finance pull/upload for UPDATER members', () => {
    const member = actor({ role: 'UPDATER' })
    const pull = listUsableSkills(member, 'pull', allModules)
    const upload = listUsableSkills(member, 'upload', allModules)
    expect(pull.every((s) => s.capability !== 'viewFinance')).toBe(true)
    expect(pull.some((s) => s.intent === 'company_finance_report')).toBe(false)
    expect(upload.some((s) => s.intent === 'record_payment')).toBe(false)
    expect(upload.some((s) => s.intent === 'create_contact')).toBe(false)
    expect(upload.some((s) => s.intent === 'add_project_update')).toBe(true)

    const cats = buildHelpCategories(member, allModules)
    expect(cats.map((c) => c.code)).toEqual(['P', 'U', 'PW'])
    expect(cats.find((c) => c.code === 'P')?.blurb).not.toMatch(/財報|應收/)
  })

  it('shows finance categories for ADMIN', () => {
    const admin = actor({ role: 'ADMIN', canCreateLedgerEntries: true, canUsePersonal: true })
    const pull = listUsableSkills(admin, 'pull', allModules)
    expect(pull.some((s) => s.intent === 'company_finance_report')).toBe(true)
    const cats = buildHelpCategories(admin, allModules)
    expect(cats.map((c) => c.code)).toContain('M')
    expect(cats.map((c) => c.code)).toContain('P')
    expect(cats.map((c) => c.code)).toContain('U')
  })

  it('omits personal category without seat', () => {
    const quoter = actor({ role: 'QUOTER', canUsePersonal: false })
    const cats = buildHelpCategories(quoter, allModules)
    expect(cats.map((c) => c.code)).not.toContain('M')
  })
})
