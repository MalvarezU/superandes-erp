# SuperAndes ERP Backend

NestJS 12 CommonJS API with Prisma 7, MariaDB, first-party authentication and authorization, Jest and Supertest.

This MVP implements configuration, health checks, JWT sign-in, role and branch-scope policies, administration for users, categories and branches, products, suppliers, inventory, transactional sales and purchase orders. KPI and CSV report endpoints are implemented; AI endpoints are intentionally not implemented yet.

## Requirements

- Node.js 20.19+ (Node.js 24 LTS recommended)
- npm 10+
- Docker Compose for the local MariaDB container

## Local setup

Run these commands from the repository root:

```bash
cp .env.example .env
# Edit .env: use the same password in MARIADB_PASSWORD and DATABASE_URL.
# Replace JWT_SECRET with a random value of at least 32 characters.
docker compose up -d mariadb
cd backend
npm install
npm run prisma:migrate:deploy
npm run prisma:seed
npm run start:dev
```

Both NestJS and Prisma load `backend/.env` first and then the repository-level `.env`. The committed `.env.example` contains placeholders only.

Useful URLs:

- API prefix: `http://localhost:3001/api/v1`
- Public health check: `http://localhost:3001/health`
- Swagger UI: `http://localhost:3001/api`
- OpenAPI JSON: `http://localhost:3001/api-json`

## Demo users

The seed creates five active users. Every demo account uses `Demo2026!`:

| Email                              | Role      | Branch scope |
| ---------------------------------- | --------- | ------------ |
| `admin@superandes.test`            | `ADMIN`   | All branches |
| `manager.poblado@superandes.test`  | `MANAGER` | Poblado      |
| `manager.laureles@superandes.test` | `MANAGER` | Laureles     |
| `cashier@superandes.test`          | `CASHIER` | Poblado      |
| `buyer@superandes.test`            | `BUYER`   | All branches |

These credentials are for the local fictional demo only. The seed refuses to run with `NODE_ENV=production` unless `ALLOW_PRODUCTION_SEED=true` is explicitly set.

## API contracts

- `POST /api/v1/auth/login` returns HTTP 200 and `{ accessToken, tokenType, expiresIn, user }`.
- `GET /api/v1/auth/me` returns the current user loaded from the database.
- `GET /api/v1/categories` is available to any authenticated user; mutations require `ADMIN`.
- `GET /api/v1/branches` returns active branches to any authenticated user. Create, update and deactivate operations require `ADMIN`.
- `GET /api/v1/users` requires `ADMIN`, accepts `page` (default `1`), `pageSize` (default `20`, maximum `100`), `q` (case-insensitive name/email search), `role`, `branchId` and `isActive`, and returns `{ items, total, page, pageSize, totalPages }`. Active and inactive users are included by default and sorted by `id` descending. Responses never include `passwordHash`.
- `POST /api/v1/users` requires `ADMIN`.
- `PUT /api/v1/{users|categories|branches}/:id` updates a record.
- `DELETE /api/v1/{users|categories|branches}/:id` deactivates the record and returns HTTP 200. It never performs a physical delete.
- `GET /api/v1/products` accepts `q`, `categoryId`, `active`, `page` and `pageSize`, and returns `{ items, total, page, pageSize, totalPages }`. Any authenticated user can read products; only `ADMIN` can create, update or deactivate them.
- `POST /api/v1/products` returns HTTP 201. Duplicate SKUs return HTTP 409. `DELETE /api/v1/products/:id` soft-deletes only products without movement, sale-item or purchase-item history; otherwise it returns HTTP 409. `PATCH /api/v1/products/:id/deactivate` is the explicit soft-deactivation path for products with history.
- `GET/POST /api/v1/suppliers` and `GET/PUT/DELETE /api/v1/suppliers/:id` are available to `ADMIN` and `BUYER`. Lead time must be greater than zero. A supplier with any historical purchase order cannot be deactivated.
- `GET /api/v1/inventory` accepts `branchId`, `categoryId`, `status` (`normal`, `bajo`, `agotado`), `page` and `pageSize`. `GET /api/v1/inventory/critical` returns stock-out and low-stock rows. `GET /api/v1/inventory/movements` returns paginated movement history.
- `POST /api/v1/inventory/adjustments` accepts `{ productId, branchId, delta, reason }` and returns HTTP 201 with the updated stock row and movement. The reason must contain 10–180 characters. Stock, movement and audit log are written in one transaction.
- `GET /api/v1/sales` accepts `branchId`, `customerId`, `userId`, `from`, `to`, `page` and `pageSize`. `GET /api/v1/sales/:id` returns one sale. `POST /api/v1/sales` accepts `{ branchId, customerId?, occurredAt?, items: [{ productId, quantity }] }` and returns HTTP 201. `ADMIN`, `MANAGER` and `CASHIER` can manage sales; managers and cashiers are restricted to their assigned branch.
- `GET /api/v1/purchase-orders` accepts `branchId`, `supplierId`, `status`, `from`, `to`, `page` and `pageSize`. `GET /api/v1/purchase-orders/:id` returns one order. `POST /api/v1/purchase-orders` accepts `{ supplierId, branchId, expectedDate, items: [{ productId, quantity, unitCost }] }`. `PATCH /api/v1/purchase-orders/:id/status` sends or cancels an order, and `POST /api/v1/purchase-orders/:id/receive` receives a sent order once. `ADMIN`, `MANAGER` and `BUYER` can manage purchases; managers are restricted to their assigned branch.
- Sale and purchase totals are always calculated on the server. A sale stores frozen unit price and unit cost, conditionally decrements stock, and writes its movement and audit log in one transaction. Receiving a purchase order conditionally changes `SENT` to `RECEIVED`, increments stock, and writes `PURCHASE` movements and audit data in one transaction. The response exposes `isLate` when `receivedDate > expectedDate`.
- New product, supplier, inventory, sales and purchase schemas return HTTP 422 for invalid business data. The user-list query schema also returns HTTP 422 for invalid filters or pagination. The existing class-validator endpoints keep their HTTP 400 validation contract.

All errors use:

```json
{
  "error": {
    "codigo": "RECURSO_NO_ENCONTRADO",
    "mensaje": "El recurso no existe",
    "campo": null
  }
}
```

`DELETE` is a soft-delete operation. Users cannot deactivate themselves, and the last active administrator cannot be demoted or deactivated.

### Catalog and inventory rules

- Product cost and sale price must be non-negative, and `salePrice >= cost`. This MVP intentionally has no below-cost override; the PRD exception can be added later with an explicit administrator confirmation and audit record.
- A product must reference an active category. Deactivated products keep their SKU and cannot be reused.
- Inventory status prioritizes `agotado` at quantity zero, then `bajo` for positive quantity at or below `minStock`, then `normal`.
- `MANAGER` and `CASHIER` can only read inventory and movements from their assigned branch. `MANAGER` can adjust only that branch; `CASHIER` cannot adjust stock. `ADMIN` can access and adjust every branch. `BUYER` can read stock and critical inventory across branches, but cannot adjust stock or read movement history.
- Product and supplier deactivation, and every inventory adjustment, write an `audit_log` record in the same transaction as the state change.

## Prisma commands

```bash
npm run prisma:generate
npm run prisma:migrate          # Development: create and apply a migration
npm run prisma:migrate:deploy   # Apply committed migrations
npm run prisma:seed
npm run prisma:studio
```

`npm run prisma:reset` is destructive and drops the configured database. Use it only with an explicit backup and approval.

The initial migration creates all 15 PRD tables, enums, relations and indexes. A later migration adds non-negative price, cost, minimum-stock and inventory checks, the `salePrice >= cost` check, and a positive supplier lead-time check. The deterministic seed creates 4 branches, 8 categories, 5 users, 8 suppliers, 16 products, 64 inventory rows, 4 fictional customers, 6 historical sales and 5 purchase orders. The purchase history includes one on-time receipt, one late receipt, one pending order, one sent order and one cancelled order. Inventory includes normal, low and stocked-out examples. The seed is idempotent and never deletes existing rows. Seven analytical seed scenarios are marked as `TODO(seed-scenario-1)` through `TODO(seed-scenario-7)` in `prisma/seed.ts`.

## AI module (MVP)

The `ai` module exposes chat and agent endpoints. DeepSeek is used through an OpenAI-compatible client.

Environment variables:

- `LLM_PROVIDER` (default `deepseek`)
- `LLM_BASE_URL` (default `https://api.deepseek.com`)
- `LLM_API_KEY` (optional; when missing or `AI_ENABLED=false`, AI endpoints run in degraded mode)
- `LLM_MODEL` (default `deepseek-chat`)
- `AI_ENABLED` (default `true`)
- `AI_DAILY_BUDGET_USD` (default `5`)

Limits and costs (documented in code and PRD):

- Chatbot calls to the LLM: max 2 per request.
- Agent calls to the LLM: max 2 per execution.
- Timeout per call: 15 s.
- Max output: 600 tokens.
- Concurrency: 2 requests.
- Retries: 1 on transient errors.
- Reference tokens per chat request: ~3650 (4000 budgeted); per agent: 8000 budgeted.
- Chatbot: 20 requests/user/day; agents: 5 executions/user/day.
- Cost formula: `(input_tokens / 1_000_000 * input_price) + (output_tokens / 1_000_000 * output_price)`.

When `AI_ENABLED=false` or the key is invalid, the ERP keeps operating and AI endpoints return deterministic data with `degraded=true`. No production infrastructure, queues, microservices, ML or prediction are included.

## Tests

```bash
npm test
npm run test:e2e
npm run build
npm run lint
```

Most unit and E2E tests replace `PrismaService` with an in-memory double, so they do not require a running database. E2E tests exercise the real Nest application, global guards, validation pipe, exception filter, CORS and Swagger setup. Catalog and inventory coverage includes CP-01, CP-02, CP-03, CP-08 and CP-13, branch isolation, role permissions, atomic adjustments and audit rollback.

The sales and purchasing acceptance suite uses a real MariaDB database and is enabled explicitly after applying migrations and running the seed:

```bash
RUN_DB_E2E=true npm run test:e2e
```

It covers CP-04, CP-05, CP-06, CP-07, CP-29, CP-09, CP-10, CP-11 and CP-12, including concurrent sales over the last unit and transactional purchase receipt.

## Troubleshooting

- `DATABASE_URL is required`: create the repository-level `.env` or export `DATABASE_URL` before running npm or Prisma commands.
- `JWT_SECRET must contain at least 32 characters`: use a genuinely random secret; do not hash or pad a short secret.
- MariaDB connection errors: run `docker compose ps` from the repository root and confirm the container health check is healthy.
- `Cannot find module './internal/class.js'` in Jest: keep the relative `.js` mapping in both Jest configuration files; Prisma 7 generates TypeScript source with `.js` import specifiers.
