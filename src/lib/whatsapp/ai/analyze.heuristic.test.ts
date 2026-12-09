import { describe, expect, it } from 'vitest'
import { __test } from './analyze'

const { heuristicAnalyze } = __test

describe('heuristicAnalyze', () => {
  it('routes entity finance natural language', () => {
    const r = heuristicAnalyze('我想要ABC公司十二月份的財務報表')
    expect(r.intent).toBe('entity_finance_report')
    expect(String(r.fields.entityQuery || '')).toMatch(/ABC/)
  })

  it('routes entity contacts lookup vs create_contact', () => {
    const list = heuristicAnalyze('查ABC公司聯絡人')
    expect(list.intent).toBe('list_entity_contacts')

    const create = heuristicAnalyze('新建聯絡人\n姓名：陳大文\n電話：91234567')
    expect(create.intent).toBe('create_contact')
  })

  it('routes company vs project finance', () => {
    expect(heuristicAnalyze('綜合財務報表').intent).toBe('company_finance_report')
    expect(heuristicAnalyze('項目財報').intent).toBe('project_finance_report')
  })
})
