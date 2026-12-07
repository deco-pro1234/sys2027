# sys2027 — 工程作業系統

Greenfield 專案：**報價 → 正式訂單 → 項目（動態／審計日誌／後加單）→ 財務 → WhatsApp Gateway 催收**。

不是舊 deco_sys 項目管理的延續。產品規劃見 [`docs/ops-system-greenfield-dev-report.md`](docs/ops-system-greenfield-dev-report.md)。

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS v4
- PostgreSQL + Prisma 6
- jose session auth
- WhatsApp via external Cloud Gateway (HTTPS only)

## Setup（本機）

```bash
cp .env.example .env
# fill DATABASE_URL, AUTH_SECRET, WhatsApp secrets

npm install
npx prisma migrate deploy
npm run db:seed
npm run dev
```

## Deploy（Railway）

逐步說明：[`docs/RAILWAY_DEPLOY.md`](docs/RAILWAY_DEPLOY.md)

摘要：連 GitHub `main` → 加 PostgreSQL → 掛 `DATABASE_URL` → 設 `AUTH_SECRET` 等 → Generate Domain。  
`start:prod` 會自動 `prisma migrate deploy` + ensure-admin。部署後可再跑一次 `npm run db:seed`。

Default seed admin: `admin@example.com` / `changeme123` (or `SEED_ADMIN_PASSWORD`).

## Roles

| 角色 | 能力 |
|------|------|
| ADMIN | 全部權限 |
| FINANCE | 除公司／用戶設定及 WhatsApp，其餘全部開放 |
| QUOTER | 除公司／用戶設定、收款、財務、WhatsApp，其餘全部開放 |
| UPDATER | 僅可為項目新增更新內容 |

## WhatsApp Gateway

1. Ask ops for `ADMIN_API_KEY`, register project on Gateway with public `https://<host>/api/whatsapp/inbound`.
2. Store `WA_PROJECT_TOKEN` + `WA_INBOUND_WEBHOOK_SECRET` in env.
3. Maintain local `WhatsAppTarget` rows, then sync with `PUT /v1/routing` (helper in `src/lib/whatsapp/gateway.ts`).
4. Cron: `POST /api/cron/reminders` with `Authorization: Bearer $CRON_SECRET`.

Do **not** open a second WhatsApp Web client in this app.

## Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Local Next.js |
| `npm run build` | Production build |
| `npm run start:prod` | migrate + ensure-admin + next start |
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:seed` | Seed admin + sample quote |
| `npm run db:generate` | `prisma generate` |

## Shipping phases (UI each time)

See [`docs/SHIPPING_ROADMAP.md`](docs/SHIPPING_ROADMAP.md).

| Phase | Status |
|-------|--------|
| 0 Skeleton | Done |
| 1 Quote → Order → Project | Done |
| 2 Mobile + PDF + installments + contacts + company + templates + 4 roles | Done on `main` |
| 3 Schedule + change-order UI | Done on `main` |
| 4 Receivables + ledger deep UI | Later |
| 5 WhatsApp collection + AI commands | In progress（指令骨架＋新建聯絡人） |

### Phase 2 acceptance

1. 手機瀏覽器底部導航可用  
2. **公司設定**上傳 LOGO／水印；**聯絡人**填公司資料  
3. **報價模版**設條款／付款方法；新建報價可套用  
4. 付款期數可增減、自訂名稱，合計須 100%  
5. 報價詳情 **下載 PDF**／預覽列印  
6. 接受報價後應收依期數建立；UPDATER 僅能寫項目日誌  
