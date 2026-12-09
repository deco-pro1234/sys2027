# deco sys 程式慣例（給接手工程師）

目的：減少「AI 寫完要重寫」的摩擦。新功能優先跟現有邊界，而不是另起一套。

時區：Asia/Hong_Kong。

---

## 1. 分層

| 層 | 放什麼 | 不要做什麼 |
|----|--------|------------|
| `src/app/**/page.tsx` | RSC：auth、組裝 props、render | 重計算／長 Prisma include（抽到 `lib/`） |
| `src/app/actions/*.ts` | Server actions：權限、驗證、寫入、`revalidate` | 複製同一段 include／報表 mapping；過大時拆子模組。Barrel 須用薄 `async` wrapper 再 export（勿 `export { fn } from`——Next/Turbopack 會掉 action metadata）。純 helper（`revalidate*Paths`）檔案不要加 `'use server'` |
| `src/lib/*` | 領域邏輯、報表 builder、loader | 直接碰 React UI |
| `src/lib/whatsapp/skills/*` | 意圖 → 呼叫 lib → 回 WhatsApp 文案 | 再寫一份與網頁不同的報表算法 |
| `src/components/*` | 客戶端／展示元件 | `import` Prisma |

**WhatsApp 與網頁必須共用同一 loader／builder**（例：`loadProjectFinanceReport`、`buildCompanyFinanceReport`）。

---

## 2. 模組 ID

現行：`finance`｜`quotes`｜`projects`｜`whatsapp`｜`ai`｜`entities`。

- 舊 id `quotes-ops` 只在 entitlement 遷移相容；**新程式勿再使用**。
- 關模組用 `ModuleLockedPanel`（show+lock），不要自己 `redirect` 硬擋。

---

## 3. 文案語域

| 表面 | 語域 | 例 |
|------|------|----|
| 網頁 UI／action 錯誤 | 書面繁中 | 「請填寫…」「無權限…」 |
| WhatsApp 回覆 | 可口語（粵語混合） | 「明白，你想睇…」「唔記得編號…」 |
| 程式註解 | 繁中或英文皆可；意圖路由註解可保留粵語關鍵詞 | 改 heuristic 前先跑相關測試 |

**不要**為了「統一書面語」而改 WhatsApp heuristic 觸發詞——口語正則是產品行為。

---

## 4. WhatsApp 技能

1. 在 `skills/intent-fields.ts` 加 `WhatsAppIntent`＋`IntentFieldsMap` 欄位；`types.ts` re-export。新 skill 用 `fieldsFor(analysis, intent)` 讀欄，勿再當 `Record<string, unknown>`
2. 新增 `skills/<name>.ts`（`prepare`／`execute`）
3. `registry.ts` 註冊＋`moduleId`
4. 需要短碼：`shortCodes`（最長優先；`P10` 不會被 `P1` 吃掉）
5. `ai/analyze*.ts`：`analyze-shared` 的 `VALID_INTENTS`＋`analyze-heuristics`＋`analyze-llm` 提示字串同步更新（入口仍是 `analyzeWhatsAppText`）
6. 查詢：`requiresConfirm: false`＋`immediate: true`；寫入要確認流

期間欄位：用 `period-fields.ts`（`extract*`／`resolveCompanyPeriodFromFields`／`companyPeriodPrintQuery`），勿在 skill 內再複製一份。

---

## 5. 錯誤風格

- Actions：`throw new Error('中文訊息')`（現況）；暫時不要混用多套 `{ok,error}` 除非整層一併改。
- WA skills：`SkillNeedInfo.kind` = `need_info`｜`forbidden`｜`unsupported`。

---

## 6. 測試

```bash
npm test
```

優先覆蓋：短碼、`period-fields`、`analyze` heuristic（無 LLM）。改意圖路由或財報期間解析時，先補 fixture 再改邏輯。

---

## 7. 文件

- 開工讀 `DEVELOPMENT_LOG.md` 最新一節；總計劃 `DEVELOPMENT_REPORT.md`。
- 日誌過時敘述（例如「stub」）應在合 PR 時一併改掉，避免接手誤判。
