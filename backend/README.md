# SuperAndes ERP Backend

NestJS 12 CommonJS API with Prisma 7, MariaDB, first-party authentication and authorization, Jest and Supertest.

This MVP implements configuration, health checks, JWT sign-in, role and branch-scope policies, and administration for users, categories and branches. Sales, purchasing, KPI and AI endpoints are intentionally not implemented yet.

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

| Email | Role | Branch scope |
| --- | --- | --- |
| `admin@superandes.test` | `ADMIN` | All branches |
| `manager.poblado@superandes.test` | `MANAGER` | Poblado |
| `manager.laureles@superandes.test` | `MANAGER` | Laureles |
| `cashier@superandes.test` | `CASHIER` | Poblado |
| `buyer@superandes.test` | `BUYER` | All branches |

These credentials are for the local fictional demo only. The seed refuses to run with `NODE_ENV=production` unless `ALLOW_PRODUCTION_SEED=true` is explicitly set.

## API contracts

- `POST /api/v1/auth/login` returns HTTP 200 and `{ accessToken, tokenType, expiresIn, user }`.
- `GET /api/v1/auth/me` returns the current user loaded from the database.
- `GET /api/v1/categories` is available to any authenticated user; mutations require `ADMIN`.
- `GET/POST /api/v1/branches` and `GET/POST /api/v1/users` require `ADMIN`.
- `PUT /api/v1/{users|categories|branches}/:id` updates a record.
- `DELETE /api/v1/{users|categories|branches}/:id` deactivates the record and returns HTTP 200. It never performs a physical delete.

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

## Prisma commands

```bash
npm run prisma:generate
npm run prisma:migrate          # Development: create and apply a migration
npm run prisma:migrate:deploy   # Apply committed migrations
npm run prisma:seed
npm run prisma:studio
```

`npm run prisma:reset` is destructive and drops the configured database. Use it only with an explicit backup and approval.

The initial migration creates all 15 PRD tables, enums, relations and indexes. The deterministic seed creates 4 branches, 8 categories, 5 users, 8 suppliers, 16 products, 64 inventory rows and 4 fictional customers. It is idempotent and never deletes existing rows. Seven analytical seed scenarios are marked as `TODO(seed-scenario-1)` through `TODO(seed-scenario-7)` in `prisma/seed.ts`.

## Tests

```bash
npm test
npm run test:e2e
npm run build
npm run lint
```

Unit and E2E tests replace `PrismaService` with an in-memory double, so they do not require a running database. E2E tests exercise the real Nest application, global guards, validation pipe, exception filter, CORS and Swagger setup.

## Troubleshooting

- `DATABASE_URL is required`: create the repository-level `.env` or export `DATABASE_URL` before running npm or Prisma commands.
- `JWT_SECRET must contain at least 32 characters`: use a genuinely random secret; do not hash or pad a short secret.
- MariaDB connection errors: run `docker compose ps` from the repository root and confirm the container health check is healthy.
- `Cannot find module './internal/class.js'` in Jest: keep the relative `.js` mapping in both Jest configuration files; Prisma 7 generates TypeScript source with `.js` import specifiers.
