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

## Pasarela de pagos (PayPal Sandbox)

El módulo de ventas permite cobrar en **efectivo** (pago inmediato) o con **tarjeta** (pasarela simulada con PayPal Sandbox). Para probar el flujo con tarjeta:

1. Crear una cuenta en https://developer.paypal.com → **Apps & Credentials** → entorno **Sandbox** → crear una app y copiar `Client ID` y `Secret`.
2. Agregar al `.env` de la raíz:
   ```bash
   PAYPAL_CLIENT_ID=<sandbox-client-id>
   PAYPAL_CLIENT_SECRET=<sandbox-client-secret>
   PAYPAL_API_BASE=https://api-m.sandbox.paypal.com
   ```
   Opcionalmente `PAYPAL_RETURN_URL` / `PAYPAL_CANCEL_URL` (default: `http://localhost:3000/ventas?cobro=<id>`).
3. En la página de **Ventas**, armar el carrito, elegir método **Tarjeta** y confirmar: se abre la ventana de aprobación de PayPal (usar una cuenta buyer sandbox) y al volver se confirma la captura.
4. El backend verifica monto, moneda e idempotencia; la venta pasa de `PENDING_PAYMENT` a `PAID`. La anulación de una venta pendiente repone el stock.

Sin credenciales configuradas, el cobro con tarjeta devuelve `503 PASARELA_NO_CONFIGURADA` y el ERP sigue funcionando (modo degradado).

## Tablero en vivo (WebSockets)

La página **Tablero** (`/tablero`) muestra ventas y compras en tiempo real:

1. El frontend abre un socket autenticado (JWT) contra el namespace `/ops` del backend.
2. El backend une cada conexión a rooms decididos por el servidor (`branch:{id}` o `global`) y emite eventos de dominio (`sale.created/paid/cancelled`, `purchase-order.created/sent/received/cancelled`) después de cada transacción.
3. Las cards aparecen o cambian de columna sin recargar; el badge indica "En vivo" / "Reconectando…" / "Sin conexión".
4. Al reconectar, el frontend re-sincroniza por REST para no perder cambios.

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

## Despliegue (Railway)

El proyecto está desplegado en Railway (región US West) con tres servicios: frontend, backend y MariaDB 11.4 con volumen persistente.

| Servicio | URL pública |
| --- | --- |
| Frontend (Next.js) | https://frontend-production-7831b455.up.railway.app |
| API (NestJS) | https://backend-production-19e8c864.up.railway.app |
| Swagger / OpenAPI | https://backend-production-19e8c864.up.railway.app/api |
| Health check | https://backend-production-19e8c864.up.railway.app/health |

El backend corre en una imagen Docker (`backend/Dockerfile`) con `node:24-slim`: `npm ci` → `prisma generate` → `nest build` → `prisma db push` → `node dist/main.js`. La base de datos no está expuesta a Internet (red privada de Railway, `mariadb.railway.internal:3306`). Las credenciales viven en variables de entorno de Railway, nunca en el repositorio.

## Notas

- La semilla es determinista y crea datos ficticios para todos los módulos.
- Los endpoints de IA funcionan en modo degradado si no hay `LLM_API_KEY`.
- `npm run prisma:reset` es destructivo y solo debe usarse con aprobación explícita.
- No se deben publicar claves API, contraseñas ni datos personales reales.
