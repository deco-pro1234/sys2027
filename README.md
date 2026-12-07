# sys2027 — 工程作業系統

Greenfield 專案：**報價 → 正式訂單 → 項目（動態／審計日誌／後加單）→ 財務 → WhatsApp Gateway 催收**。

不是舊 deco_sys 項目管理的延續。產品規劃見 [`docs/ops-system-greenfield-dev-report.md`](docs/ops-system-greenfield-dev-report.md)。

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS v4
- PostgreSQL + Prisma 6
- jose session auth
- WhatsApp via external Cloud Gateway (HTTPS only)

## Setup

```bash
cp .env.example .env
# fill DATABASE_URL, AUTH_SECRET, WhatsApp secrets

npm install
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```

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

## Repo status (initial push)

Scaffold includes domain schema, auth, module shells (quotes / projects / finance / WhatsApp settings), inbound HMAC webhook, and receivable reminder cron stub. Full CRUD and quote→order conversion land in the next iterations.
