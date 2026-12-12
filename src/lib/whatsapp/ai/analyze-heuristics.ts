/** Rule-based WhatsApp intent heuristics (no LLM). */
import {
  extractCompanyPeriodFields,
  extractMonthFields,
} from '@/lib/whatsapp/period-fields'
import { extractCurrencyFields } from '@/lib/whatsapp/currency-fields'
import {
  extractPersonalDueAt,
  extractPersonalLedgerFields,
  extractRemindBeforeMinutes,
  stripDuePhrasesFromTitle,
} from '@/lib/whatsapp/personal-fields'
import { extractEntityQuery } from '@/lib/whatsapp/resolve-entity'
import type { AnalyzeResult, WhatsAppIntent } from '../skills/types'
import {
  extractGlobalSearchQuery,
  extractProjectKey,
  extractQuoteKey,
  lineField,
} from './analyze-shared'

export function heuristicAnalyze(text: string): AnalyzeResult {
  const t = text.trim()
  const lower = t.toLowerCase()

  const wantsHelp =
    /^(help|幫助|說明|使用說明|指令|menu)\s*$/i.test(t) ||
    /^(help|幫助|說明|點做|怎樣|怎麼|教我)/i.test(t) ||
    /我想新建聯絡人\s*$/i.test(t) ||
    /怎樣新建|如何新建|點新建|怎樣查應收|怎樣付款通知|怎樣催收|如何查逾期|怎樣查項目|怎樣查報價|怎樣財務報告|怎樣排程|怎樣工作項目|怎樣拉取|怎樣報表|怎樣上傳|怎樣收支入帳|怎樣重設密碼|如何重設密碼|點重設密碼/.test(
      t
    )

  const wantsOverdue =
    /逾期|過期未付|過期未收|逾期未收|overdue/i.test(t) &&
    /應收|未收|未付|款|查|列表|有幾|多少|催/i.test(t)

  const wantsReceivablesQuery =
    /應收|到期應收|應收款|receivable|ar\b/i.test(t) &&
    /(本月|下月|上月|這個月|查|查詢|預算|有幾|多少|列表|20\d{2})/i.test(t)

  const wantsPaymentNotice =
    /付款通知|payment\s*notice|催款通知|應收通知/i.test(t) ||
    (/生成|下載|pdf/i.test(t) && /付款|應收|通知/i.test(t))

  const wantsRemind =
    /發送?\s*(收款|應收|逾期|應付)?\s*提醒|催收提醒|自動提醒|應付應收日報|remind\s*(receivable|payment)?/i.test(
      t
    ) || (/提醒/.test(t) && /(應收|逾期|收款|應付|財務)/.test(t))

  const wantsListProjects =
    /項目清單|項目列表|查項目|列出項目|進行中項目|list\s*projects?/i.test(t) ||
    (/^(項目|projects?)\s*$/i.test(t) && t.length < 12)

  const quoteNumber = extractQuoteKey(t)
  const wantsListQuotes =
    /報價清單|報價列表|查報價|列出報價|最近報價|報價單|報價\s*PDF|list\s*quotes?/i.test(t) ||
    Boolean(quoteNumber) ||
    (/^(報價|quotes?)\s*$/i.test(t) && t.length < 12)

  const projectCodeForFinance = extractProjectKey(t)
  const entityQueryForFinance = extractEntityQuery(t)
  /** 口語「睇項目財報／項目既報表」等（未必帶編號）。 */
  const mentionsProjectScope =
    /項目|project/i.test(t) && !/綜合|全公司|全部收支/.test(t) && !/實體|代管/.test(t)
  const mentionsFinanceDoc =
    /財報|財務報告|財務報表|盈虧報告|finance\s*report/i.test(t) ||
    (/盈虧|毛利|現金盈虧/i.test(t) && /報告|報表|查|睇/i.test(t)) ||
    (/報表/.test(t) && /(財|盈虧|收支|財務|項目|實體|公司)/.test(t))
  const colloquialWantSeeReport =
    /(可唔可以|可否|想|想要|幫我|唔該|請)?\s*(睇|睇下|睇吓|查看|查|要)\s*.*(報表|財報|財務)/i.test(
      t
    ) ||
    /(報表|財報|財務)\s*.*(睇|睇下|睇吓)/i.test(t) ||
    /我想要.+財務報表|想要.+財報/i.test(t)

  const wantsEntityFinanceReport =
    /實體財務|實體財報|實體報表|代管.*財報|entity\s*(finance|report|pnl)/i.test(t) ||
    (/實體|代管/.test(t) && (mentionsFinanceDoc || colloquialWantSeeReport)) ||
    (Boolean(entityQueryForFinance) &&
      (mentionsFinanceDoc || colloquialWantSeeReport) &&
      !projectCodeForFinance &&
      !/綜合|全公司|全部收支/.test(t) &&
      !mentionsProjectScope)

  const wantsCompanyFinanceReport =
    (/綜合財務|全公司|全部收支|公司盈虧|綜合盈虧|綜合報表|company\s*(finance|pnl|report)/i.test(
      t
    ) ||
      /公司財務|公司報表/i.test(t) ||
      ((/財務報告|財務報表|盈虧報告|財報/i.test(t) ||
        (/盈虧|毛利/i.test(t) && /報告|報表|查|睇/i.test(t))) &&
        !projectCodeForFinance &&
        !entityQueryForFinance &&
        !/項目|實體|代管/.test(t) &&
        !colloquialWantSeeReport)) &&
    !wantsEntityFinanceReport

  const wantsProjectFinanceReport =
    !wantsEntityFinanceReport &&
    (/項目財務|項目盈虧|項目財報|項目財務報告|項目財務報表|針對項目.*財|財報.*項目|項目.*報表|報表.*項目|project\s*(pnl|finance)/i.test(
      t
    ) ||
      (mentionsProjectScope && (mentionsFinanceDoc || colloquialWantSeeReport)) ||
      ((/財務報告|財務報表|盈虧報告|finance\s*report|財報/i.test(t) ||
        (/盈虧|毛利|現金盈虧/i.test(t) && /報告|報表|查|睇/i.test(t))) &&
        Boolean(projectCodeForFinance)))

  const wantsSchedule =
    /工作項目|工作清單|排程\s*PDF|排程清單|本月工作|工作排程|schedule\s*(pdf|list)?/i.test(t) ||
    (/^(排程|工作|schedule)\s*$/i.test(t) && t.length < 12)

  /** Bare「拉取／報表」→ menu（具體報表指令另判，例如「本月財務報表」）。 */
  const wantsPullMenu =
    /^(拉取|pull|拉取清單|報表|報表清單|pull\s*menu|pull\s*list)\s*$/i.test(t) ||
    /拉取清單|報表清單/i.test(t)

  const wantsUploadMenu =
    /^(上傳|upload|上傳清單|upload\s*menu)\s*$/i.test(t) ||
    /上傳清單|upload\s*list/i.test(t)

  const wantsPersonalMenu =
    /^(個人|私人|私域|個人域|personal)\s*$/i.test(t) ||
    /個人清單|私人清單|個人域清單|怎樣用個人|怎樣記事|怎樣私帳/i.test(t)

  const wantsListPersonalNotes =
    /記事清單|我的記事|個人記事清單|查記事|睇記事|個人待辦|我的待辦/i.test(t)

  const wantsListPersonalLedger =
    /私帳清單|私人帳清單|查私帳|睇私帳|個人帳清單|私人帳目/i.test(t)

  /** Personal ledger — must beat company「收支入帳／記帳」. */
  const wantsPersonalLedger =
    /記\s*私帳|新增\s*私帳|私人記帳|個人記帳|私人帳|個人支出|個人收入/i.test(t) ||
    (/私帳/.test(t) && /(收入|支出|記|加|新增|\d)/.test(t) && !/清單|查|睇/.test(t))

  const wantsPersonalNote =
    !wantsListPersonalNotes &&
    (/個人記事|新增記事|記低|記住|私人記事|個人事項|提醒我/i.test(t) ||
      (/^記事\s+\S+/i.test(t) && !/清單/.test(t)))

  const wantsLedgerLink =
    !wantsPersonalLedger &&
    /收支入帳|ledger\s*(entry|入帳)|輸入帳目|收入入帳|支出入帳|開.*入帳頁/i.test(t)

  const wantsEntityContacts =
    /實體\s*通訊錄|查\s*通訊錄|睇\s*通訊錄|entity\s*contacts?/i.test(t) ||
    (/通訊錄/.test(t) && !/新建|新增|加\s*聯絡/i.test(t)) ||
    (/(查|睇|列出|list)\s*.*(聯絡人|聯繫人)/i.test(t) &&
      !/新建|新增|create\s*contact/i.test(t)) ||
    (/聯絡人|聯繫人/.test(t) &&
      /實體|代管/.test(t) &&
      !/新建|新增|create\s*contact/i.test(t)) ||
    (Boolean(extractEntityQuery(t)) &&
      /(聯絡人|聯繫人|通訊錄)/.test(t) &&
      !/新建|新增|create\s*contact|電話|email|電郵|備註/i.test(t))

  const wantsContact =
    !wantsEntityContacts &&
    (/新建\s*聯絡人|新增\s*聯絡人|加\s*聯絡人|create\s*contact|新聯絡人/i.test(t) ||
      (/聯絡人/.test(t) && /(公司|電話|email|電郵|備註)/i.test(t)))

  // 「收支入帳」走網頁連結，唔好當「登記收款」；私帳另判。
  const wantsPayment =
    !wantsLedgerLink &&
    !wantsPersonalLedger &&
    (/登記收款|record\s*payment|記一筆收(?!支)/i.test(t) ||
      (/入帳|記帳/i.test(t) && /(收款|應收|期數)/i.test(t) && !/私|個人/.test(t)))
  const wantsUpdate = /項目更新|代輸入|寫日誌|project\s*update/i.test(t)

  const wantsResetPassword =
    /重設密碼|重置密碼|改密碼|更改密碼|忘記密碼|reset\s*password|forgot\s*password|change\s*password/i.test(
      t
    )

  /**
   * Global fuzzy search — colloquial「搵／找／搜尋」etc.
   * Evaluated after specific pull intents so 查應收／查通訊錄／項目清單 keep their skills.
   */
  const wantsGlobalSearch =
    /全局\s*搜尋|全局\s*搜索|fuzzy\s*search|global\s*search/i.test(t) ||
    /^(搜尋|搜索|查找|搵|揾|找)([\s:：吓下]|$)/i.test(t) ||
    /(幫我|唔該|麻煩|請|可唔可以)?\s*(搵|揾|找|搜|搜索|搜尋|查找)\s*(吓|下|一下|一吓)?/i.test(
      t
    ) ||
    /(有冇|邊個|邊度).{0,16}(項目|報價|聯絡|實體|單)/i.test(t) ||
    /\b(search|find)\b.+/i.test(t)

  const hasContactFields = Boolean(
    lineField(t, ['聯絡人', '姓名']) || lineField(t, ['公司名', '公司名稱', '公司'])
  )

  if (wantsHelp && !hasContactFields) {
    let focus: WhatsAppIntent = 'help'
    if (wantsPullMenu || /怎樣拉取|如何拉取|點拉取|怎樣報表|如何報表/.test(t)) {
      focus = 'pull_menu'
    } else if (wantsUploadMenu || /怎樣上傳|如何上傳|點上傳/.test(t)) {
      focus = 'upload_menu'
    } else if (wantsPersonalMenu || /怎樣個人|如何個人|點記事|點私帳/.test(t)) {
      focus = 'personal_menu'
    } else if (wantsListPersonalNotes) {
      focus = 'list_personal_notes'
    } else if (wantsListPersonalLedger) {
      focus = 'list_personal_ledger'
    } else if (wantsPersonalLedger) {
      focus = 'personal_ledger'
    } else if (wantsPersonalNote) {
      focus = 'personal_note'
    } else if (wantsLedgerLink || /怎樣收支入帳/.test(t)) {
      focus = 'open_ledger_entry'
    } else if (wantsResetPassword || /怎樣重設密碼|如何重設密碼|點重設密碼/.test(t)) {
      focus = 'reset_password'
    } else if (wantsContact) focus = 'create_contact'
    else if (wantsOverdue) focus = 'query_overdue'
    else if (wantsReceivablesQuery) focus = 'query_receivables'
    else if (wantsPaymentNotice) focus = 'payment_notice'
    else if (wantsEntityFinanceReport) focus = 'entity_finance_report'
    else if (wantsEntityContacts) focus = 'list_entity_contacts'
    else if (wantsProjectFinanceReport) focus = 'project_finance_report'
    else if (wantsCompanyFinanceReport) focus = 'company_finance_report'
    else if (wantsSchedule) focus = 'open_schedule'
    else if (wantsRemind) focus = 'remind_receivables'
    else if (wantsListProjects) focus = 'list_projects'
    else if (wantsListQuotes) focus = 'list_quotes'
    else if (wantsGlobalSearch) focus = 'global_search'
    else if (wantsPayment) focus = 'record_payment'
    else if (wantsUpdate) focus = 'add_project_update'
    // Keep intent=help so we show skill helpText instead of running the query.
    if (focus !== 'help' && focus !== 'create_contact') {
      return {
        intent: 'help',
        confidence: 0.7,
        fields: { focusIntent: focus },
        missing: [],
        notes: 'heuristic_help',
      }
    }
    return {
      intent: focus,
      confidence: 0.7,
      fields: {},
      missing: wantsContact ? ['name'] : [],
      notes: 'heuristic_help',
    }
  }

  if (wantsPullMenu) {
    return {
      intent: 'pull_menu',
      confidence: 0.95,
      fields: {},
      missing: [],
      notes: 'heuristic_pull_menu',
    }
  }

  if (wantsUploadMenu) {
    return {
      intent: 'upload_menu',
      confidence: 0.95,
      fields: {},
      missing: [],
      notes: 'heuristic_upload_menu',
    }
  }

  if (wantsPersonalMenu) {
    return {
      intent: 'personal_menu',
      confidence: 0.95,
      fields: {},
      missing: [],
      notes: 'heuristic_personal_menu',
    }
  }

  if (wantsListPersonalNotes) {
    return {
      intent: 'list_personal_notes',
      confidence: 0.93,
      fields: {},
      missing: [],
      notes: 'heuristic_list_personal_notes',
    }
  }

  if (wantsListPersonalLedger) {
    return {
      intent: 'list_personal_ledger',
      confidence: 0.93,
      fields: {},
      missing: [],
      notes: 'heuristic_list_personal_ledger',
    }
  }

  if (wantsPersonalLedger) {
    const parsed = extractPersonalLedgerFields(t)
    return {
      intent: 'personal_ledger',
      confidence: parsed.amount ? 0.92 : 0.75,
      fields: {
        type: parsed.type,
        ...(parsed.amount != null ? { amount: parsed.amount } : {}),
        ...(parsed.category ? { category: parsed.category } : {}),
        ...(parsed.note ? { note: parsed.note } : {}),
        ...(parsed.currency ? { currency: parsed.currency } : {}),
        ...(parsed.fxRate != null ? { fxRate: parsed.fxRate } : {}),
        ...(parsed.fundPool ? { fundPool: parsed.fundPool } : {}),
        ...(parsed.date
          ? {
              date: parsed.date.toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' }),
            }
          : {}),
      },
      missing: parsed.missing,
      notes: 'heuristic_personal_ledger',
    }
  }

  if (wantsPersonalNote) {
    const raw = t
      .replace(/^(個人記事|新增記事|私人記事|記事|記低|記住|提醒我)\s*/i, '')
      .trim()
    const dueAt = extractPersonalDueAt(t)
    const remindBeforeMinutes = extractRemindBeforeMinutes(t)
    const title = (stripDuePhrasesFromTitle(raw) || raw).trim()
    return {
      intent: 'personal_note',
      confidence: title ? 0.9 : 0.7,
      fields: {
        ...(title ? { title } : {}),
        ...(dueAt
          ? {
              dueAt: dueAt
                .toLocaleString('sv-SE', { timeZone: 'Asia/Hong_Kong' })
                .replace(' ', 'T')
                .slice(0, 16),
            }
          : {}),
        ...(remindBeforeMinutes != null ? { remindBeforeMinutes } : {}),
      },
      missing: title ? [] : ['title'],
      notes: 'heuristic_personal_note',
    }
  }

  if (wantsLedgerLink) {
    return {
      intent: 'open_ledger_entry',
      confidence: 0.95,
      fields: {},
      missing: [],
      notes: 'heuristic_ledger_link',
    }
  }

  if (wantsResetPassword) {
    const labeled = lineField(t, ['密碼', '新密碼', 'password', 'newPassword'])
    const after =
      labeled ||
      t
        .replace(
          /^(重設密碼|重置密碼|改密碼|更改密碼|忘記密碼|reset\s*password|forgot\s*password|change\s*password)\s*[:：]?\s*/i,
          ''
        )
        .trim()
    const password = after && !/^(怎樣|如何|點|help|幫助)/i.test(after) ? after : ''
    return {
      intent: 'reset_password',
      confidence: 0.95,
      fields: password ? { password } : {},
      missing: [],
      notes: 'heuristic_reset_password',
    }
  }

  // Finance queries before generic "收款" / payment recording.
  if (wantsOverdue) {
    return {
      intent: 'query_overdue',
      confidence: 0.9,
      fields: {},
      missing: [],
      notes: 'heuristic_overdue',
    }
  }

  if (wantsRemind) {
    return {
      intent: 'remind_receivables',
      confidence: 0.85,
      fields: {},
      missing: [],
      notes: 'heuristic_remind',
    }
  }

  if (wantsPaymentNotice) {
    const projectCode = extractProjectKey(t)
    return {
      intent: 'payment_notice',
      confidence: projectCode ? 0.9 : 0.6,
      fields: { projectCode },
      missing: projectCode ? [] : ['projectCode'],
      notes: 'heuristic_payment_notice',
    }
  }

  if (wantsEntityFinanceReport) {
    const entityQuery = entityQueryForFinance
    return {
      intent: 'entity_finance_report',
      confidence: entityQuery ? 0.93 : 0.88,
      fields: { ...extractCompanyPeriodFields(t), entityQuery },
      missing: entityQuery ? [] : ['entityQuery'],
      notes: 'heuristic_entity_finance_report',
    }
  }

  if (wantsEntityContacts) {
    const entityQuery = extractEntityQuery(t)
    return {
      intent: 'list_entity_contacts',
      confidence: entityQuery ? 0.93 : 0.88,
      fields: { entityQuery },
      missing: entityQuery ? [] : ['entityQuery'],
      notes: 'heuristic_list_entity_contacts',
    }
  }

  if (wantsProjectFinanceReport) {
    const projectCode = projectCodeForFinance
    return {
      intent: 'project_finance_report',
      // 意圖清楚但欠編號：仍給高分，避免被 LLM unknown 蓋過；skill 會 ask projectCode。
      confidence: projectCode ? 0.92 : 0.88,
      fields: { projectCode },
      missing: projectCode ? [] : ['projectCode'],
      notes: 'heuristic_project_finance_report',
    }
  }

  if (wantsCompanyFinanceReport) {
    return {
      intent: 'company_finance_report',
      confidence: 0.9,
      fields: extractCompanyPeriodFields(t),
      missing: [],
      notes: 'heuristic_company_finance_report',
    }
  }

  if (wantsSchedule) {
    return {
      intent: 'open_schedule',
      confidence: 0.9,
      fields: extractMonthFields(t),
      missing: [],
      notes: 'heuristic_schedule',
    }
  }

  if (wantsReceivablesQuery) {
    const monthFields = extractMonthFields(t)
    return {
      intent: 'query_receivables',
      confidence: 0.9,
      fields: monthFields,
      missing: [],
      notes: 'heuristic_receivables',
    }
  }

  if (wantsListProjects) {
    return {
      intent: 'list_projects',
      confidence: 0.9,
      fields: {},
      missing: [],
      notes: 'heuristic_list_projects',
    }
  }

  if (wantsListQuotes) {
    return {
      intent: 'list_quotes',
      confidence: quoteNumber ? 0.95 : 0.9,
      fields: quoteNumber ? { quoteNumber } : {},
      missing: [],
      notes: 'heuristic_list_quotes',
    }
  }

  if (wantsContact) {
    const name = lineField(t, ['聯絡人', '姓名', 'name'])
    const companyName = lineField(t, ['公司名', '公司名稱', '公司', 'company'])
    const phone = lineField(t, ['電話', '手機', 'phone', 'tel']).replace(/\s+/g, '')
    const email = lineField(t, ['email', 'e-mail', '電郵', '郵箱']).replace(/\s+/g, '')
    const note = lineField(t, ['備註', '备注', 'note', 'remark'])
    const missing = name ? [] : ['name']
    return {
      intent: 'create_contact',
      confidence: name ? 0.85 : 0.55,
      fields: { name, companyName, phone, email, note },
      missing,
      notes: 'heuristic_contact',
    }
  }

  if (wantsPayment) {
    const projectCode = extractProjectKey(t)
    const amountRaw =
      lineField(t, ['金額', '收款', 'amount']) ||
      (t.match(/(?:HK\$|HKD|USD|CNY|EUR|\$)?\s*(\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*[kK]?(?:\s*(?:元|蚊))?/i)?.[1] ||
        '')
    let amount = amountRaw.replace(/,/g, '')
    if (/(\d+(?:\.\d+)?)\s*[kK]\b/.test(t)) {
      const k = t.match(/(\d+(?:\.\d+)?)\s*[kK]\b/)?.[1]
      if (k && k.replace(/,/g, '') === amount) amount = String(Number(amount) * 1000)
    }
    const receivableLabel = lineField(t, ['期數', '應收', 'label', 'installment'])
    const paidAt =
      lineField(t, ['日期', '收款日', 'paidAt', 'date']).match(/(\d{4}-\d{2}-\d{2})/)?.[1] ||
      lineField(t, ['日期', '收款日', 'paidAt', 'date'])
    const method = lineField(t, ['方法', '付款方法', 'method'])
    const note = lineField(t, ['備註', '备注', 'note', 'remark'])
    const fx = extractCurrencyFields(t)
    const currency = lineField(t, ['幣種', '货币', 'currency']) || fx.currency || ''
    const fxRateLabeled = lineField(t, ['匯率', '汇率', 'fxRate', 'rate'])
    const fxRate = fxRateLabeled || (fx.fxRate != null ? String(fx.fxRate) : '')
    const fundPool =
      lineField(t, ['資金池', '资金池', 'fundPool']) || fx.fundPool || ''
    const missing = [
      !projectCode ? 'projectCode' : '',
      !(Number(amount) > 0) ? 'amount' : '',
    ].filter(Boolean)
    return {
      intent: 'record_payment',
      confidence: missing.length ? 0.55 : 0.85,
      fields: {
        projectCode,
        amount,
        receivableLabel,
        paidAt,
        method,
        note,
        ...(currency ? { currency } : {}),
        ...(fxRate ? { fxRate } : {}),
        ...(fundPool ? { fundPool } : {}),
      },
      missing,
      notes: 'heuristic_payment',
    }
  }

  if (wantsUpdate) {
    const projectCode =
      extractProjectKey(t) ||
      (t.match(/項目更新\s+([A-Za-z0-9][\w\-./]*)/i)?.[1] || '')
    let body =
      lineField(t, ['內容', '日誌', '更新', 'body', 'content', 'note']) ||
      ''
    if (!body) {
      const m = t.match(/項目更新\s+[A-Za-z0-9][\w\-./]*\s+([\s\S]+)/i)
      if (m?.[1]) body = m[1].trim()
    }
    const missing = [
      !projectCode ? 'projectCode' : '',
      !body ? 'body' : '',
    ].filter(Boolean)
    return {
      intent: 'add_project_update',
      confidence: missing.length ? 0.55 : 0.85,
      fields: { projectCode, body },
      missing,
      notes: 'heuristic_update',
    }
  }

  // After specific skills — catch colloquial「幫我搵吓…」without stealing 查應收／通訊錄等.
  if (wantsGlobalSearch) {
    const query = extractGlobalSearchQuery(t)
    return {
      intent: 'global_search',
      confidence: query ? 0.9 : 0.88,
      fields: query ? { query } : {},
      missing: query ? [] : ['query'],
      notes: 'heuristic_global_search',
    }
  }

  if (wantsHelp || lower === '?' || t.length < 4) {
    return { intent: 'help', confidence: 0.8, fields: {}, missing: [], notes: 'heuristic_short' }
  }

  return { intent: 'unknown', confidence: 0.3, fields: {}, missing: [], notes: 'heuristic_unknown' }
}

