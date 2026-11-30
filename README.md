# SuperAndes ERP

Monorepo del trabajo final de Fundamentos de Sistemas de Información. Sistema ERP funcional para una cadena de supermercados con gestión de sucursales, categorías, productos, proveedores, inventario, ventas, compras, dashboard, reportes, chatbot, agentes inteligentes y bitácora.

## Estructura

```text
superandes-erp/
├── backend/    # API NestJS + Prisma + MariaDB
├── frontend/   # Aplicación Next.js
├── docs/       # Diagramas y documentación visual
├── PRD ERP Inteligente para Cadena de Supermercados.md
└── docker-compose.yml
```

## Documentación

- `PRD ERP Inteligente para Cadena de Supermercados.md`: requerimientos del trabajo.
- `backend/README.md`: contratos, seguridad, Prisma y troubleshooting.
- `frontend/README.md`: desarrollo, pruebas y quality checks.
- `frontend/DESIGN.md`: dirección visual.
- `docs/diagramas/viewer.html`: visor de diagramas.

## Requisitos

- Node.js 24.15.0 o superior.
- npm 10 o superior.
- Docker Compose para MariaDB local.
- Chromium para Playwright, instalado con `npx playwright install chromium`.

## Variables de entorno

Crear `.env` en la raíz a partir de `.env.example` y configurar:

```bash
cp .env.example .env
```

Usar la misma contraseña en `MARIADB_PASSWORD` y `DATABASE_URL`. Reemplazar `JWT_SECRET` por un valor aleatorio de al menos 32 caracteres.

El frontend usa `frontend/.env.local`:

```bash
NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
```

## Ejecución local

Desde la raíz del repositorio:

```bash
cp .env.example .env
# Editar .env con la contraseña de MariaDB y JWT_SECRET
docker compose up -d mariadb

cd backend
npm install
npm run prisma:migrate:deploy
npm run prisma:seed
npm run start:dev
```

En otra terminal:

```bash
cd frontend
npm install
npm run dev
```

URLs:

- Frontend: `http://localhost:3000`
- API: `http://localhost:3001/api/v1`
- Health: `http://localhost:3001/health`
- Swagger: `http://localhost:3001/api`

## Credenciales demo

Todas las cuentas usan `Demo2026!`:

| Email | Rol | Alcance |
| --- | --- | --- |
| `admin@superandes.test` | `ADMIN` | Todas las sucursales |
| `manager.poblado@superandes.test` | `MANAGER` | Poblado |
| `manager.laureles@superandes.test` | `MANAGER` | Laureles |
| `cashier@superandes.test` | `CASHIER` | Poblado |
| `buyer@superandes.test` | `BUYER` | Todas las sucursales |

## Pruebas

Backend:

```bash
cd backend
npm test
npm run test:e2e
RUN_DB_E2E=true npm run test:e2e
npm run build
npm run lint
```

Frontend:

```bash
cd frontend
npm run test
npm run test:watch
npx playwright install chromium
npm run test:e2e
npm run lint
npx tsc --noEmit
npm run build
```

## Notas

- La semilla es determinista y crea datos ficticios para todos los módulos.
- Los endpoints de IA funcionan en modo degradado si no hay `LLM_API_KEY`.
- `npm run prisma:reset` es destructivo y solo debe usarse con aprobación explícita.
- No se deben publicar claves API, contraseñas ni datos personales reales.
