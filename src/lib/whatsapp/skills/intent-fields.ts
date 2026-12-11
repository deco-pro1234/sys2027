/** Keep intent literals here to avoid a types ↔ fields import cycle. */
export type WhatsAppIntent =
  | 'create_contact'
  | 'record_payment'
  | 'add_project_update'
  | 'query_receivables'
  | 'query_overdue'
  | 'payment_notice'
  | 'remind_receivables'
  | 'list_projects'
  | 'list_quotes'
  | 'open_schedule'
  | 'project_finance_report'
  | 'company_finance_report'
  | 'entity_finance_report'
  | 'list_entity_contacts'
  | 'global_search'
  | 'personal_menu'
  | 'personal_note'
  | 'list_personal_notes'
  | 'personal_ledger'
  | 'list_personal_ledger'
  | 'pull_menu'
  | 'upload_menu'
  | 'open_ledger_entry'
  | 'reset_password'
  | 'help'
  | 'unknown'

/** Project-code intents often accept LLM/heuristic aliases. */
export type ProjectCodeFields = {
  projectCode?: string
  project?: string
  code?: string
}

export type MonthFields = {
  month?: string
  monthOffset?: number
}

export type CompanyPeriodFields = MonthFields & {
  mode?: 'month' | 'year' | string
  year?: number | string
}

export type EntityQueryFields = {
  entityQuery?: string
  entityName?: string
  entity?: string
  entityCode?: string
}

export type IntentFieldsMap = {
  create_contact: {
    name?: string
    companyName?: string
    title?: string
    phone?: string
    email?: string
    address?: string
    taxId?: string
    note?: string
  }
  record_payment: ProjectCodeFields & {
    amount?: number | string
    receivableLabel?: string
    label?: string
    installment?: string
    paidAt?: string
    date?: string
    method?: string
    note?: string
    remark?: string
    currency?: string
    fxRate?: number | string
    fundPool?: string
  }
  add_project_update: ProjectCodeFields & {
    body?: string
    content?: string
    note?: string
  }
  query_receivables: MonthFields
  query_overdue: Record<string, never>
  payment_notice: ProjectCodeFields
  remind_receivables: Record<string, never>
  list_projects: Record<string, never>
  list_quotes: {
    quoteNumber?: string
    quote?: string
    number?: string
  }
  open_schedule: MonthFields
  project_finance_report: ProjectCodeFields
  company_finance_report: CompanyPeriodFields
  entity_finance_report: EntityQueryFields & CompanyPeriodFields
  list_entity_contacts: EntityQueryFields & {
    contactQuery?: string
  }
  global_search: {
    query?: string
    q?: string
    keyword?: string
  }
  personal_menu: Record<string, never>
  personal_note: {
    title?: string
    body?: string
    query?: string
    dueAt?: string
    remindBeforeMinutes?: number | string
  }
  list_personal_notes: Record<string, never>
  personal_ledger: {
    type?: 'INCOME' | 'EXPENSE' | string
    amount?: number | string
    category?: string
    note?: string
    body?: string
    query?: string
    date?: string
    currency?: string
    fxRate?: number | string
    fundPool?: string
  }
  list_personal_ledger: Record<string, never>
  pull_menu: Record<string, never>
  upload_menu: Record<string, never>
  open_ledger_entry: Record<string, never>
  reset_password: {
    password?: string
    newPassword?: string
  }
  help: {
    focusIntent?: string
  }
  unknown: Record<string, never>
}

export type IntentFieldsOf<I extends WhatsAppIntent> = IntentFieldsMap[I]

/** Union of all intent field bags (for untyped LLM merge paths). */
export type AnyIntentFields = IntentFieldsMap[WhatsAppIntent]

/**
 * Flat optional bag for AnalyzeResult.fields — every known key is optional so
 * skills can read aliases without narrowing. Prefer IntentFieldsMap[I] / fieldsFor
 * when writing new skill code.
 */
export type IntentFieldsBag = Partial<
  IntentFieldsMap['create_contact'] &
    IntentFieldsMap['record_payment'] &
    IntentFieldsMap['add_project_update'] &
    IntentFieldsMap['query_receivables'] &
    IntentFieldsMap['payment_notice'] &
    IntentFieldsMap['list_quotes'] &
    IntentFieldsMap['open_schedule'] &
    IntentFieldsMap['project_finance_report'] &
    IntentFieldsMap['company_finance_report'] &
    IntentFieldsMap['entity_finance_report'] &
    IntentFieldsMap['list_entity_contacts'] &
    IntentFieldsMap['global_search'] &
    IntentFieldsMap['personal_note'] &
    IntentFieldsMap['personal_ledger'] &
    IntentFieldsMap['reset_password'] &
    IntentFieldsMap['help']
>

export function projectCodeFromFields(fields: ProjectCodeFields): string {
  return String(fields.projectCode || fields.project || fields.code || '').trim()
}

export function entityQueryFromFields(fields: EntityQueryFields): string {
  return String(
    fields.entityQuery || fields.entityName || fields.entity || fields.entityCode || ''
  ).trim()
}

export function quoteNumberFromFields(fields: IntentFieldsMap['list_quotes']): string {
  return String(fields.quoteNumber || fields.quote || fields.number || '').trim()
}

/** Narrow fields after the skill registry has routed by intent. */
export function fieldsFor<I extends WhatsAppIntent>(
  analysis: { intent: WhatsAppIntent; fields: IntentFieldsBag },
  _intent: I
): IntentFieldsMap[I] {
  return analysis.fields as IntentFieldsMap[I]
}

/** Coerce LLM/heuristic JSON into the shared fields bag. */
export function coerceIntentFields(
  _intent: WhatsAppIntent,
  raw: unknown
): IntentFieldsBag {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {}
  }
  return raw as IntentFieldsBag
}
