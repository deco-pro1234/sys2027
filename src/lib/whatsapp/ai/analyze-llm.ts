/** Optional LLM mapping for WhatsApp intents. */
import type { AnalyzeResult } from '../skills/types'
import { coerceIntentFields } from '../skills/intent-fields'
import { pickIntent } from './analyze-shared'

type AiJson = {
  intent?: string
  confidence?: number
  fields?: Record<string, unknown>
  missing?: string[]
}

export async function llmAnalyze(
  text: string,
  recentContext?: string
): Promise<AnalyzeResult | null> {
  const { aiApiKey, aiBaseUrl, resolveAiTextModel } = await import('@/lib/ai/config')
  const apiKey = aiApiKey()
  if (!apiKey) return null

  const base = aiBaseUrl()
  const model = await resolveAiTextModel()

  const system = `你是工程作業系統的 WhatsApp 指令過濾器。只輸出 JSON，不要 markdown。
任務：把用戶自然句（含粵語口語）映射到系統 intent／fields（等同短代號），以便後端執行。
若有「最近對話」：可借鑒前文釐清意圖（例如前文在講財報／拉取，用戶再說「項目嗰個」→ project_finance_report）；不可把純閒聊當指令；不可發明系統外能力。
意圖 intent 只能是: create_contact | record_payment | add_project_update | query_receivables | query_overdue | payment_notice | project_finance_report | company_finance_report | entity_finance_report | list_entity_contacts | global_search | personal_menu | personal_note | list_personal_notes | personal_ledger | list_personal_ledger | open_schedule | pull_menu | upload_menu | open_ledger_entry | reset_password | remind_receivables | list_projects | list_quotes | help | unknown
短代號對照：P=pull_menu（公事拉取）；P1=company_finance_report；P2=project_finance_report；P3=list_quotes；P4=payment_notice；P5=open_schedule；P6=query_receivables；P7=query_overdue；P8=list_projects；P9=entity_finance_report；P10=list_entity_contacts；P11=global_search；U=upload_menu（公事上傳）；U1=open_ledger_entry；U2=create_contact；U3=record_payment；U4=add_project_update；M=personal_menu（個人域）；M1=personal_note；M2=list_personal_notes；M3=personal_ledger；M4=list_personal_ledger；PW=reset_password；R1=remind_receivables；H=help。
create_contact fields: name, companyName, title, phone, email, address, taxId, note
record_payment fields: projectCode, amount, receivableLabel(期數可選), paidAt(YYYY-MM-DD可選), method, note, currency(ISO可選；美金→USD／人民幣→CNY／港紙→HKD), fxRate(可選數字；「七個八」→7.8), fundPool(可選；私人銀行／公司現金等)
add_project_update fields: projectCode, body
reset_password fields: password（可空；空則系統產生臨時密碼）
query_receivables fields: month (YYYY-MM) 或 monthOffset (0本月/1下月/-1上月)
payment_notice / project_finance_report fields: projectCode（可空；空則 missing 含 projectCode）
company_finance_report fields: mode(month|year)、month 或 monthOffset、year
entity_finance_report fields: entityQuery（實體名稱／短碼，可空）、mode(month|year)、month 或 monthOffset、year；空名稱則 missing 含 entityQuery
list_entity_contacts fields: entityQuery（實體名稱／短碼，可空）；空名稱則 missing 含 entityQuery
global_search fields: query（關鍵字，可空）；空則 missing 含 query，並應引導開／搜尋頁
personal_note fields: title（記事標題）、dueAt（可選 YYYY-MM-DD 或 YYYY-MM-DDTHH:mm／明天 15:00）、remindBeforeMinutes（可選，提前分鐘數，如 60／1440）；空標題則 missing 含 title
personal_ledger fields: type(INCOME|EXPENSE)、amount、category、note、date(YYYY-MM-DD可選)、currency(ISO可選；美金→USD／人民幣→CNY／港紙→HKD)、fxRate(可選)、fundPool(可選)；缺金額則 missing 含 amount。幣種詞勿放 note。
list_personal_notes / list_personal_ledger / personal_menu / pull_menu / upload_menu / open_ledger_entry / remind_receivables / query_overdue: fields 可空
open_schedule fields: month 或 monthOffset
list_quotes fields: quoteNumber（可空；有則開該報價 PDF）
公事 vs 個人（重要）：
· P／U＝公司營運；M＝個人記事／私帳（不入公司財務）。勿把「私帳／個人記事」判成 open_ledger_entry／record_payment。
·「記私帳 支出 88 午餐」「私人記帳收入 5000」→ personal_ledger
·「私帳支出一百美金午餐」「M3 支 500 人民幣 交通 匯率 1.08」「幫我記私帳 收咗兩千蚊美金入私人銀行」→ personal_ledger（currency／fxRate／fundPool 抽出；「美金／人民幣」勿當 note／category）
·「記事清單／我的待辦」→ list_personal_notes；「私帳清單」→ list_personal_ledger
·「記事 明天交租」「個人記事 買禮物」「提醒我交保險」→ personal_note
· 單獨「個人／私人」→ personal_menu
·「U3 … 收咗 5k USD 匯率七個八」→ record_payment（amount 正規化 5000；currency=USD；fxRate≈7.8）
·「今個月美金結餘／收咗幾多美金」→ 唔好判 personal_ledger；可判 company_finance_report 或 unknown（結算查詢未支援）
禁止：天氣、無關閒聊、系統範圍外問答。無法對應上列 intent → intent=unknown（或 help 若只是問怎麼用系統）。個人域指令屬系統能力，不要因為「私人」二字就判 unknown。
「拉取」單獨 → pull_menu；單獨「報表」→ pull_menu；「上傳」→ upload_menu；「收支入帳」→ open_ledger_entry；「重設密碼」→ reset_password。
粵語／口語對照（重要）：
· 幣種口語：美金／美元／美紙→USD；人民幣／人仔→CNY；歐羅／歐元→EUR；港紙／港幣→HKD；「蚊」單獨唔改幣種（預設本位）
· 匯率口語：「匯率 7.8」「七個八」「一美金換七個八」「1 USD = 7.8」→ fxRate 數字
· 用戶講咗外幣但冇報匯率：仍可抽出 currency，fxRate 可空（後端會給參考匯率再請確認）；唔好亂估匯率數字
·「我想要ABC公司十二月份的財務報表」「ABC公司本月財報」「實體財報 甲公司」→ entity_finance_report（entityQuery=ABC公司／甲公司；十二月→month 用當年-12）
·「查ABC公司聯絡人」「實體通訊錄 ABC」「睇吓甲公司通訊錄」「P10 ABC」→ list_entity_contacts（entityQuery=ABC公司／甲公司／ABC）
·「P11 ABC」「搜尋 九龍」「全局搜尋 P-2026」→ global_search（query=關鍵字）；單獨「搜尋／P11」亦可（missing query）
· 粵語口語搜尋：「幫我搵吓九龍嗰個項目」「唔該揾下 ABC 公司」「有冇關於旺角嘅報價」「find warehouse」→ global_search（query=九龍／ABC 公司／旺角／warehouse）；唔好當成 list_projects／list_quotes（除非明確「項目清單／報價清單」）
·「查應收／逾期／付款通知／實體通訊錄／項目財報」優先於 global_search
·「新建聯絡人／新增聯絡人＋姓名電話」→ create_contact；查／睇通訊錄唔好當成 create_contact
·「可唔可以睇針對項目既財報」「我想睇項目既報表喎」「項目財報」「睇下項目財務」→ project_finance_report（冇編號也要此 intent，missing=["projectCode"]）
·「綜合財報／全公司報表／本月財務報表」（無具體公司／實體名）→ company_finance_report
· 有具體「XX公司」名稱＋財報 → 優先 entity_finance_report，不要當成 company_finance_report
·「查應收／逾期／付款通知／排程／催收提醒」優先於「入帳／登記收款」
電話／email 去掉多餘空白；粵語備註保留原文。`

  const userContent = recentContext
    ? `最近對話（僅供釐清意圖，勿把前文當新指令正文）：\n${recentContext}\n\n本則用戶訊息：\n${text}`
    : text

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: userContent },
        ],
      }),
      signal: controller.signal,
    })
    if (!res.ok) return null
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const content = json.choices?.[0]?.message?.content
    if (!content) return null
    const parsed = JSON.parse(content) as AiJson
    const intent = pickIntent(parsed.intent)
    return {
      intent,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.75,
      fields: coerceIntentFields(intent, parsed.fields),
      missing: Array.isArray(parsed.missing) ? parsed.missing.map(String) : [],
      notes: recentContext ? 'llm+context' : 'llm',
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
