import { describe, expect, it } from 'vitest'
import { VALID_INTENTS } from '@/lib/whatsapp/ai/analyze-shared'
import {
  coerceIntentFields,
  entityQueryFromFields,
  fieldsFor,
  projectCodeFromFields,
  quoteNumberFromFields,
  type IntentFieldsMap,
  type WhatsAppIntent,
} from '@/lib/whatsapp/skills/intent-fields'

describe('intent-fields', () => {
  it('maps every registered analyze intent', () => {
    const keys = Object.keys({
      create_contact: {},
      record_payment: {},
      add_project_update: {},
      query_receivables: {},
      query_overdue: {},
      payment_notice: {},
      remind_receivables: {},
      list_projects: {},
      list_quotes: {},
      open_schedule: {},
      project_finance_report: {},
      company_finance_report: {},
      entity_finance_report: {},
      list_entity_contacts: {},
      global_search: {},
      personal_menu: {},
      personal_note: {},
      list_personal_notes: {},
      personal_ledger: {},
      list_personal_ledger: {},
      pull_menu: {},
      upload_menu: {},
      open_ledger_entry: {},
      reset_password: {},
      help: {},
      unknown: {},
    } satisfies Record<WhatsAppIntent, object>)
    expect(keys.sort()).toEqual([...VALID_INTENTS].sort())
  })

  it('reads project / entity / quote aliases', () => {
    expect(projectCodeFromFields({ code: 'P-1' })).toBe('P-1')
    expect(entityQueryFromFields({ entityName: '甲公司' })).toBe('甲公司')
    expect(quoteNumberFromFields({ number: 'Q-2026-1' })).toBe('Q-2026-1')
  })

  it('narrows via fieldsFor', () => {
    const analysis = {
      intent: 'record_payment' as const,
      fields: coerceIntentFields('record_payment', {
        projectCode: 'A1',
        amount: 100,
      }),
    }
    const fields = fieldsFor(analysis, 'record_payment')
    const typed: IntentFieldsMap['record_payment'] = fields
    expect(typed.projectCode).toBe('A1')
    expect(Number(typed.amount)).toBe(100)
  })
})
