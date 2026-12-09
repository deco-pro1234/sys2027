# 板塊化產品：開發路線圖與手冊

**版本：** v1  
**日期：** 2026-12-09（Asia/Hong_Kong）  
**適用專案：** sys2027  
**地位：** 之後所有「功能板塊開通／Super Admin／分拆付費」相關改動以此文件為準。若要偏離，先修訂本文件再動碼。

**多租戶中央控制台（未來）：** 見 `docs/CONTROL_PLANE_DEV_REPORT.md`。總台為獨立專案；本實例僅預留可選 `INSTANCE_MANAGEMENT_TOKEN` 管理 API 入口，未設定時行為不變。

---

## 0. 硬約束：不影響現有入庫資料

1. **只允許加性遷移**：`ADD TABLE` / `ADD COLUMN` / `ADD INDEX`。禁止刪欄、改語義、強制破壞舊列的 backfill。
2. **業務表不動**：`Quote*`、`LedgerEntry`、`Payment*`、`Project*`、`ScheduleItem`、`WhatsApp*` 等既有流水與結構不因板塊化而刪改。
3. **關閉板塊 ≠ 刪資料**：只隱藏入口並禁止新操作；重新開通後原樣可見。
4. **兼容預設**：若授權表尚無資料，執行時視為**全模組已開通**（舊部署行為不變）。正式 seed 後顯式插入「全開、無到期」。
5. **閘門失效時**：不可靜默刪資料；應明確錯誤或安全回退到「未配置＝全開」策略（僅限讀取 entitlement 的兼容路徑）。

---

## 1. 已拍板產品決策

| 議題 | 決策 |
|------|------|
| 形態 | 單一 codebase、單一 DB；**功能開通**，不做多服務／多 DB 拆分 |
| 基礎套餐 | `finance`（公司恆常收支） |
| 伸延 | `quotes-ops`（報價＋訂單／項目／工作）→ `whatsapp` |
| 收費 | 線下；**不做**網上支付通道 |
| 開通管理 | 本專案內 **Super Admin** 控制版 |
| 限期 | 每板塊可設 `endsAt`；過期＝未開通 |
| 權限 | **公司開通 × 用戶角色** 兩者都要過 |
| 綜合結算 | 同一 DB；開齊自然合併 |
| 可拓展 | 使用字串 `moduleId`，預留未來板塊 |

---

## 2. 模組目錄（第一版）

| moduleId | 名稱 | 涵蓋表面 |
|----------|------|----------|
| `finance` | 恆常收支（基礎） | `/finance/**`、ledger OCR、公司報表、應付 |
| `quotes-ops` | 報價＋訂單／項目／工作 | `/quotes/**`、`/projects/**`、`/schedule/**`、後加單、項目應收 |
| `whatsapp` | WhatsApp 通道 | `/settings/whatsapp`、inbound、reminders／skills |
| `contacts` | 聯絡人 | 第一版**綁定** `quotes-ops`（或之後獨立 moduleId） |
| `entities` | 實體（規劃） | 代管公司／品牌：L1 掛鉤、子帳本報表、文件、事項、合約 — 見 `ENTITY_HUB_HANDBOOK.md` |
| `platform` | 平台核心 | 登入、用戶、公司資料、`/super`、稽核 — **永遠開啟、不可關** |

**依賴建議：** `whatsapp` 至少要求 `finance` 或 `quotes-ops` 之一已開通；否則技能註冊為空，設定頁可提示。

---

## 3. 總路線圖

| 階段 | 名稱 | 目標 | 風險 |
|------|------|------|------|
| **P0** | 授權骨架＋Super Admin | 可離線開／關與限期；預設等同而家「全開」 | 低 |
| **P1** | 全站閘門接上 | nav／頁面／actions／API／WA／cron 統一 `requireModule` | 低–中 |
| **P2** | 產品包裝與體驗 | 未開通提示、公司端唯讀已購功能、到期預警 | 低 |
| **P3** | 邊界硬化（可選） | 項目頁區塊化、設定分域；仍不拆 DB | 中 |
| **P4** | 新板塊（可選） | 私人域／文件庫等按同一開通模型加入 | 中 |

**售賣最低完成線：** P0＋P1。P2 建議緊接。P3／P4 不阻擋分拆付費。

---

## 4. 資料模型（加性）

### 4.1 新建表

**`ModuleEntitlement`**

| 欄位 | 說明 |
|------|------|
| `id` | PK |
| `moduleId` | `finance` / `quotes-ops` / `whatsapp` …（唯一） |
| `enabled` | boolean |
| `startsAt` | DateTime? |
| `endsAt` | DateTime?（null＝不限期） |
| `note` | 合約／收據備註 |
| `updatedById` | User? |
| `createdAt` / `updatedAt` | |

**`ModuleEntitlementAudit`**

- 追加式：誰、何時、動作、before／after JSON、備註。

### 4.2 Platform Admin

- **現行：** 獨立入口 `/super/login`，與公司 `User` 帳號分離。
- 環境變數 `PLATFORM_ADMIN_TOKEN`（或 `SUPER_ADMIN_PASSWORD`，≥8 字元）驗證後寫入獨立 cookie `sys2027_platform`。
- 進入 `/super` 只檢查平台 cookie，不要求系統內已有用戶。
- `User.isPlatformAdmin` 欄位保留（加性、兼容舊部署），但不再作為 `/super` 閘門。

### 4.3 生效規則

```
isModuleActive(moduleId) =
  (授權表完全無列 → true【兼容模式】)
  OR (該 module 列存在
      AND enabled === true
      AND (startsAt == null OR now >= startsAt)
      AND (endsAt == null OR now < endsAt))

canUse(feature) =
  isModuleActive(moduleOf(feature)) AND roleHas(capability)
```

- Super Admin 儲存後須讓快取失效（若有 process 內 cache）。

---

## 5. Super Admin 控制版規格

### 5.1 入口

- 路徑：`/super`；登入：`/super/login`。
- **不**出現在普通 `AppNav`。
- 未登入平台 session → 導向 `/super/login`。
- 與公司員工 session（`sys2027_session`）分開。

### 5.2 功能

1. 板塊列表：名稱、狀態、限期、備註  
2. 開關、`startsAt`／`endsAt`、備註  
3. 預設組合：「僅基礎」「基礎＋項目」「全開」  
4. 變更歷史（Audit 時間線）  
5. 實例資訊唯讀（公司名等）

### 5.3 與公司 ADMIN 分工

| 角色 | 可做 | 不可做 |
|------|------|--------|
| Platform Super Admin（你們） | 開／關板塊、限期、備註 | — |
| 公司 ADMIN（客戶） | 員工、角色、業務設定 | 自行打開未購板塊 |

---

## 6. 閘門接線清單（P1）

| 層 | 工作 | 注意 |
|----|------|------|
| Helper | `src/lib/modules/*`：catalog、`isModuleActive`、`requireModule` | 單一真相 |
| Nav | `navLinksFor` 過濾 | 不顯示死連結 |
| Pages | layout／page 頂部檢查 | 導向 `/`＋提示 |
| Server actions | finance／quotes／projects／whatsapp／change-orders | 拋「模組未開通」 |
| API | ledger-ocr、scope-ocr、whatsapp inbound、schedule attachments | 403 JSON |
| WA skills | registry 按 module 過濾 | 未開通不註冊 |
| Cron | reminders／ops 按開通跳過段落 | 不刪 log |
| 設定 tabs | whatsapp 等按開通顯示 | company／users 屬 platform |

### 模組 ↔ 路由

| moduleId | 主要表面 |
|----------|----------|
| `finance` | `/finance/**`、財務相關 capability 入口 |
| `quotes-ops` | `/quotes/**`、`/projects/**`、`/schedule/**`、`/contacts/**` |
| `whatsapp` | `/settings/whatsapp`、inbound、dispatch |
| `platform` | `/login`、`/settings/company|users`、`/super`、auth |

**業務邏輯不改：** `acceptQuote`、Payment↔Ledger 鏈只加模組檢查，不改寫入語義。

---

## 7. 分階段開發手冊

### P0 — 授權骨架＋Super Admin（必做）

**目標：** 可管理開通；現網行為與現況一致。

1. Prisma 加表／`isPlatformAdmin`；migration 只 ADD。  
2. Deploy 後 seed：三個 `moduleId` → `enabled=true`、`endsAt=null`。  
3. 實作 `src/lib/modules`（含無列＝全開）。  
4. `/super` UI＋audit。  
5. 測試：關 `quotes-ops` 再於測試實例驗證；生產保持全開直至營運需要。

**DoD：** 舊業務表列數／內容不變；未改 entitlement 前行為與上線前一致；可設限期。

### P1 — 全站閘門（必做）

1. 按第 6 節逐項接線。  
2. 回歸矩陣見第 9 節。  

**DoD：** 未開通無法經 UI／API／WA 寫入；已開通快樂路徑與舊行為一致。

### P2 — 體驗與營運（建議）

- 未開通友善說明（聯繫供應商）。  
- 公司設定「已開通板塊」唯讀。  
- Super Admin 列表標示即將到期。  

### P3 — 邊界硬化（可選）

- 項目頁按模組顯示區塊。  
- 設定分組。附件仍用現有 `Attachment`，不搬家。

### P4 — 新板塊（可選）

- **實體 Hub（`entities`）：** 見 `ENTITY_HUB_HANDBOOK.md`（L1 掛鉤、子帳本、文件／事項／合約）。  
- 私人記事／記帳、公司文件庫：新 `moduleId`＋**新表**（明確 ownership）。  
- 禁止直接把私人帳寫入公司 `LedgerEntry`，除非明確「報銷」動作。  
- 開通完全重用 Super Admin。

---

## 8. 測試矩陣（每次相關上線前）

| 情境 | 預期 |
|------|------|
| 新 DB＋seed 全開 | 與現況功能一致 |
| 舊 DB 升級、尚未 seed | 兼容模式全開 |
| 只開 `finance` | 報價／項目／WA 入口不可用；DB 內舊 quote 仍在 |
| `finance`＋`quotes-ops` | 可接單；WA 視開關 |
| `whatsapp` 開、業務關 | skills 空或提示 |
| 板塊過期 | 等同關閉 |
| 未持平台 cookie 訪 `/super` | 導向 `/super/login` |
| 接單／收款／OCR 快樂路徑（已開通） | 與改前一致 |

---

## 9. 營運手冊（離線開通）

1. 客戶線下付款／簽約  
2. 核對公司與部署實例  
3. 以 `PLATFORM_ADMIN_TOKEN` 於 `/super/login` 進入 `/super`  
4. 勾選板塊、設 `endsAt`、填備註、儲存  
5. 通知客戶；續約改 `endsAt`；停用關 `enabled` 或提前到期  

---

## 10. 程式錨點（現庫）

| 區域 | 路徑 |
|------|------|
| Schema | `prisma/schema.prisma`、`prisma/migrations/` |
| 角色／Nav | `src/lib/roles.ts` |
| 財務 | `src/app/finance/**`、`src/app/actions/finance.ts` |
| 報價／項目 | `src/app/quotes/**`、`projects/**`、`schedule/**`、對應 actions |
| WA | `src/lib/whatsapp/**`、`settings/whatsapp`、`api/whatsapp/inbound`、`api/cron/reminders` |
| 設定 | `src/lib/settings-tabs.ts` |
| **新增** | `src/lib/modules/**`、`src/app/super/**`、`src/app/actions/super-entitlements.ts` |

---

## 11. 建議 PR 切開方式

| PR | 內容 |
|----|------|
| PR1（P0） | migration＋modules lib＋`/super` CRUD＋seed 全開＋audit |
| PR2（P1a） | nav＋settings tabs＋頁面閘 |
| PR3（P1b） | server actions＋API＋WA registry＋cron |
| PR4（P2） | 未開通 UX＋到期標示 |

每個 PR 合併後：因預設全開／兼容模式，**現網應可繼續全功能**。先在測試實例關模組驗證。

---

## 12. 非目標（本手冊明確不做）

- 網上支付／自動扣款  
- 多服務、多資料庫拆分  
- 關閉板塊時自動刪除業務資料  
- 用角色取代模組開通  
- 第一版多租戶「一部署多公司」（模型可後加；開通表已按 module 設計）

---

## 13. 修訂紀錄

| 版本 | 日期 | 說明 |
|------|------|------|
| v1 | 2026-12-09 | 初版：討論拍板後之完整路線圖與手冊 |
