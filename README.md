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
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```

## Deploy（Railway）

逐步說明：[`docs/RAILWAY_DEPLOY.md`](docs/RAILWAY_DEPLOY.md)

摘要：連 GitHub `main` → 加 PostgreSQL → 掛 `DATABASE_URL` → 設 `AUTH_SECRET` 等 → Generate Domain → Shell 跑一次 `npm run db:seed`。

Default seed admin: `admin@example.com` / `changeme123` (or `SEED_ADMIN_PASSWORD`).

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
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:seed` | Seed admin + sample quote |
| `npm run db:generate` | `prisma generate` |

## Shipping phases (UI each time)

See [`docs/SHIPPING_ROADMAP.md`](docs/SHIPPING_ROADMAP.md).

| Phase | Status |
|-------|--------|
| 0 Skeleton | Done |
| 1 Quote → Order → Project (+ UI) | Done on `main` |
| 2 Project timeline + change orders | Next |
| 3 Receivables + ledger | Later |
| 4 WhatsApp collection live | Later |

### Phase 1 acceptance

1. Login → **新增報價** with lines  
2. Open quote → **確認接受** (set deposit %)  
3. Land on project detail with deposit/final receivables + audit log  
4. Quote list shows `ACCEPTED`; projects list shows new code  

