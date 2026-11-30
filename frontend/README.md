# SuperAndes ERP Frontend

Next.js 16 App Router frontend for the SuperAndes ERP.

## Requirements

- Node.js 24.15.0 or newer (required; see `.nvmrc`)
- npm dependencies installed with `npm ci`

## Development

```bash
npm run dev
```

Configure `NEXT_PUBLIC_API_URL` in `.env.local` for the NestJS API.

Instant Navigation validation is opt-in (`manual-warning`). The authenticated layout and home page explicitly set `instant = false` because their client-side data loading is allowed to block; no Client Component exports `instant`.

## Unit and component tests

Vitest and React Testing Library cover formatting, API/auth helpers, permissions, login, chatbot behavior and reusable UI primitives.

```bash
npm run test
npm run test:watch
```

## End-to-end tests

Playwright runs critical flows against a production Next.js server with a local synthetic API mock. MariaDB and a live NestJS server are not required.

```bash
npx playwright install chromium
npm run test:e2e
```

Playwright builds and starts the app automatically on `http://127.0.0.1:3100`, or reuses a server already running there outside CI. API requests are intercepted by `tests/e2e/fixtures.ts`.

Failure traces and screenshots are written to `test-results/`; the HTML report is written to `playwright-report/`.

## Quality checks

```bash
npm run lint
npx tsc --noEmit
npm run build
```
