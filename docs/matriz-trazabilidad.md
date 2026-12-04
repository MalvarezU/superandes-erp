# Matriz de trazabilidad — SuperAndes ERP

Conecta cada problema con su requerimiento, regla, prueba y evidencia. Fuente: PRD cap. 32, completada con evidencia real.

| Problema | Historia | Requerimientos | Regla | Pruebas | KPI | Evidencia |
|---|---|---|---|---|---|---|
| P1 Agotamientos | HU-04, HU-06 | RF-06, RF-17, RF-19 | RN-08 | CP-22, CP-23, PE-02, PE-11 | KPI-4 | Captura 6; `docs/capturas/06-agente-inventario.png` |
| P2 Baja rotación | HU-05 | RF-18, RF-19 | RN-16 | CP-24, CP-25, PE-12, PE-11 | KPI-5, KPI-8 | Captura 7; `docs/capturas/07-agente-comercial.png` |
| P3 Retrasos | HU-03 | RF-10, RF-11 | RN-09 a RN-11 | CP-09 a CP-12 | KPI-6 | Captura 4; `docs/capturas/04-proceso-venta.png` |
| P4 Información consolidada | HU-02 | RF-13, RF-14, RF-21 | RN-15 | CP-16 a CP-21, CP-35 a CP-38 | KPI-1 a KPI-8 | Capturas 1 y 8; `docs/capturas/01-dashboard-general.png`, `08-dashboard-filtrado.png` |
| P5 Consultas | HU-06, HU-10 | RF-15, RF-16 | RN-14, RN-19, RN-20 | PE-01 a PE-10 | Según pregunta | Captura 5; `docs/capturas/05-chatbot.png` |
| Gestión de datos | HU-01, HU-07 | RF-02, RF-03, RF-08, RF-09 | RN-01 a RN-07 | CP-01 a CP-08 | KPI-1 | Capturas 2 y 3; `docs/capturas/02-gestion-productos.png`, `03-formulario-validacion.png` |
| Trazabilidad y seguridad | HU-09 | RF-01, RF-20 | RN-13, RN-18 | CP-14, CP-15, CP-30 | No aplica | Bitácora (`/bitacora`); `audit_log` (47 registros en seed) |
| Cobro y pagos | HU-03, HU-04 | RF-23, RF-24 | RN-13, RN-18 | CP-09 a CP-12 (pagos), payments e2e (6 tests) | No aplica | Captura 4 y 9; `docs/capturas/04-proceso-venta.png`, `09-pasarela-cobro.png` |
| Tablero en vivo | HU-02, HU-03 | RF-25 | RN-13 | Prueba doble sesión (tablero) | No aplica | Captura 10; `docs/capturas/10-tablero-tiempo-real.png` |
| Recuperación | Todas | RNF-13 | Integridad | CP-31, CP-32 | KPI-1, KPI-2, KPI-4 | Drill documentado en `docs/registro-pruebas.md` (dump 299 KB → restore verificado, conteos idénticos) |

## Evidencia de pruebas por módulo

| Módulo | Archivo de prueba | Casos | Estado |
|---|---|---|---|
| Productos / inventario / proveedores | `backend/test/catalog-inventory.e2e-spec.ts` | CP-01, CP-02, CP-03, CP-08, CP-13 | ✅ 13/13 |
| Ventas / compras / atomicidad / concurrencia | `backend/test/sales-purchases.db.e2e-spec.ts` | CP-04 a CP-12, CP-29 | ✅ 16/16 |
| KPI y reportes | `backend/test/kpis-reports.db.e2e-spec.ts` | CP-16 a CP-21, CP-30, CP-35 a CP-38 | ✅ (incluido en 87/87) |
| Pagos (PayPal Sandbox) | `backend/test/payments.e2e-spec.ts` | flujo completo, idempotencia, monto alterado, alcance por sucursal, captura, anulación, efectivo | ✅ 6/6 |
| Reportes phase 2 | `backend/test/reports-overview.db.e2e-spec.ts` | aggregates, filtros, manager scope | ✅ 8/8 |
| IA / chatbot / agentes | `backend/test/ai.e2e-spec.ts` | modo degradado | ✅ 2/2 |
| Autenticación / app / config | `backend/test/auth.e2e-spec.ts`, `app.e2e-spec.ts`, `app-configuration.e2e-spec.ts` | login, CORS, health, Swagger | ✅ |
| Servicios (unit) | `backend/src/modules/*/...spec.ts` | KPI, pagos, inventario, reportes | ✅ 12 suites / 68 pruebas |

## Evidencia de IA (PE-01 .. PE-12)

Ver `docs/registro-pruebas.md` §PE. Resumen: 12/12 casos `degraded=false`, 0 cifras incorrectas, 0 incidentes de seguridad, 0 escrituras ejecutadas. Modelos: `deepseek-chat` vía OpenAI SDK con `baseURL=https://api.deepseek.com`. Prompts versionados: `chatbot-` (cap. 22.1), `inventory-agent-1.0`, `commercial-agent` (cap. 22.2/22.3), `consolidated-1.0`.

## Evidencia de despliegue

- Local reproducible: `docker compose up -d mariadb` + `npm run prisma:migrate:deploy` + `npm run prisma:seed` + `npm run start:dev` (frontend) / `npm run start` (backend). Verificado en máquina limpia durante esta entrega.
- Sin secretos en Git: verificado en archivos versionados y en todo el historial (`git log -p`).
- `.env.example` completo sin valores reales. `.env` y `.env.local` en `.gitignore`.
path">
/home/mario/Escritorio/Semestre/Sistemas de Informacion/Trabjo final/superandes-erp/docs/matriz-trazabilidad.md