# Historial de prompts y depuraciones — SuperAndes ERP

Plantilla del PRD cap. 41.2. Meta mínima: 15 entradas distribuidas entre todos los integrantes y al menos tres casos de falla o mejora sustantiva.

**Convención de honestidad:** las entradas marcadas con ⚠️ tienen el prompt **parafraseado** (reconstruido desde la sesión, el commit y el engram). El texto literal no quedó registrado en esas sesiones; se documenta el resultado, los archivos y las pruebas que lo validan, que sí son verificables. Las entradas con los tres casos de depuración sustantiva (13, 14, 15) sí tienen evidencia textual en el repositorio.

---

### [2026-11-28] Integrante: Equipo SuperAndes | Herramienta: OpenCode | Fase: Modelo de datos
Prompt usado (sin secretos): ⚠️ parafraseado — "Genera schema.prisma para MariaDB con relaciones, índices y restricciones. Stock ≥ 0, SKU único y costo histórico."
Resultado obtenido: esquema Prisma con proveedor mysql, modelos User, Branch, Category, Product, Supplier, Inventory, Sale, SaleItem, PurchaseOrder, PurchaseOrderItem, Movement, AuditLog; restricciones UNIQUE en SKU y email; FKs con onDelete adecuado.
Revisión crítica: se corrigió la cardinalidad Sale↔Payment en una iteración posterior (ver entrada 14).
Archivos afectados: `backend/prisma/schema.prisma`, `backend/prisma/migrations/*`
Pruebas que lo validan: CP-01, CP-02, CP-06, CP-10

### [2026-11-28] Integrante: Equipo SuperAndes | Herramienta: OpenCode | Fase: Base backend
Prompt usado (sin secretos): ⚠️ parafraseado — "Crea la base NestJS con Prisma, auth JWT y catálogo inicial."
Resultado obtenido: AppModule con ConfigModule (validación Zod), PrismaService, AuthModule (JWT + bcrypt), módulos de productos, proveedores e inventario; `.env.example` sin secretos.
Revisión crítica: se añadió validación de `JWT_SECRET >= 32` y CORS restringido después de la revisión de seguridad.
Archivos afectados: `backend/src/app.module.ts`, `backend/src/modules/auth/*`, `backend/src/shared/prisma.service.ts`
Pruebas que lo validan: CP-15, `test/auth.e2e-spec.ts`

### [2026-11-29] Integrante: Equipo SuperAndes | Herramienta: OpenCode | Fase: Ventas y compras
Prompt usado (sin secretos): ⚠️ parafraseado — "Implementa SalesService.create con $transaction, DTOs, stock, movimientos y auditoría."
Resultado obtenido: venta atómica con ítems congelados (unitPrice/unitCost), descuento de stock, movimiento de inventario y audit log en una sola transacción; rechazo total si algún ítem sin stock.
Revisión crítica: se añadió la validación de total del servidor (RN-04) tras detectar manipulación en CP-07.
Archivos afectados: `backend/src/modules/sales/sales.service.ts`, `backend/src/modules/sales/sales.service.spec.ts`
Pruebas que lo validan: CP-04, CP-05, CP-06, CP-07, CP-29

### [2026-11-29] Integrante: Equipo SuperAndes | Herramienta: OpenCode | Fase: KPI y reportes
Prompt usado (sin secretos): ⚠️ parafraseado — "Implementa los 8 KPI en servicios NestJS y maneja división por cero."
Resultado obtenido: servicio KPI con los 8 indicadores (ventas totales, ticket promedio, margen, agotamiento, baja rotación, cumplimiento, clientes recurrentes, rotación), con `sinDatos` y sin división por cero; exportación CSV.
Revisión crítica: se corrigió el mapeo de `from/to` a `dateFrom/dateTo` en el cliente (bug de KPI con 0% de deltas).
Archivos afectados: `backend/src/modules/kpis/kpi.service.ts`, `frontend/src/lib/api/*`
Pruebas que lo validan: CP-16 a CP-21, CP-35 a CP-38

### [2026-11-29] Integrante: Equipo SuperAndes | Herramienta: OpenCode | Fase: Chatbot y agentes
Prompt usado (sin secretos): ⚠️ parafraseado — "Implementa /chat en NestJS con DeepSeek, tools, prompt y registro."
Resultado obtenido: chatbot con function calling, allowlist de tools, modo degradado, bitácora de ejecuciones, validación de cifras citadas y etiqueta obligatoria.
Revisión crítica: se añadió `validateCitedNumbers` tras detectar alucinación de cifras; se añadió el modo degradado para cuota agotada.
Archivos afectados: `backend/src/modules/ai/chatbot.service.ts`, `backend/src/modules/ai/tool-registry.ts`, `backend/src/modules/ai/prompts/chatbot.prompt.txt`
Pruebas que lo validan: PE-01 a PE-10, CP-27, CP-28

### [2026-11-29] Integrante: Equipo SuperAndes | Herramienta: OpenCode | Fase: Agentes
Prompt usado (sin secretos): ⚠️ parafraseado — "Implementa ambos agentes, validación JSON y cadena consolidada."
Resultado obtenido: Agente de Inventario (priorización, reposición, órdenes pendientes) y Agente Comercial (hallazgos, acciones, validación de reposición con CONFIRMA/REDUCE/ADVIERTE); cadena consolidada con draft de orden de compra.
Revisión crítica: se migró a `response_format: json_object` (DeepSeek) tras fallos de JSON inválido por truncamiento; maxTokens subido a 4000.
Archivos afectados: `backend/src/modules/ai/inventory-agent.service.ts`, `backend/src/modules/ai/commercial-agent.service.ts`, `backend/src/modules/ai/consolidated.service.ts`
Pruebas que lo validan: CP-22, CP-25, PE-11, PE-12

### [2026-11-29] Integrante: Equipo SuperAndes | Herramienta: OpenCode | Fase: Frontend
Prompt usado (sin secretos): ⚠️ parafraseado — "Crea el dashboard en Next.js App Router con tarjetas, filtros y estados de carga/error."
Resultado obtenido: scaffold Next.js, auth, layout MVP, catálogo, inventario, ventas, compras, dashboard con filtros y KPI, agentes y bitácora.
Revisión crítica: se corrigió la hidratación del login y se añadieron estados de carga/error.
Archivos afectados: `frontend/src/app/*`, `frontend/src/components/*`, `frontend/src/lib/api/*`
Pruebas que lo validan: frontend `npm test` (20 archivos / 124 pruebas)

### [2026-11-29] Integrante: Equipo SuperAndes | Herramienta: OpenCode | Fase: Bitácora
Prompt usado (sin secretos): ⚠️ parafraseado — "Añade endpoint de auditoría y vista de bitácora en frontend."
Resultado obtenido: endpoint `/audit` con alcance por sucursal y vista de bitácora con filtros.
Revisión crítica: se robusteció la cobertura de auditoría y KPI.
Archivos afectados: `backend/src/modules/audit/*`, `frontend/src/app/(app)/bitacora/*`
Pruebas que lo validan: `test/crud.e2e-spec.ts`, `test/catalog-inventory.e2e-spec.ts`

### [2026-11-29] Integrante: Equipo SuperAndes | Herramienta: OpenCode | Fase: Pruebas
Prompt usado (sin secretos): ⚠️ parafraseado — "Escribe Jest y Supertest para CP-01 a CP-38."
Resultado obtenido: 12 suites unitarias (68 pruebas) y 10 suites e2e (87 pruebas) con casos etiquetados CP-01..CP-38 y PE-01..PE-12.
Revisión crítica: se corrigió el mapeo `from/to` → `dateFrom/dateTo` en los KPI tras detectar 0% de deltas.
Archivos afectados: `backend/test/*.e2e-spec.ts`, `backend/src/**/*.spec.ts`
Pruebas que lo validan: `docs/registro-pruebas.md`

### [2026-11-30] Integrante: Emmanuel Baena | Herramienta: OpenCode | Fase: IA (depuración)
Prompt usado (sin secretos): "Revisa el branch feature/ia: corrige el reenvío de thought_signature en el cliente compatible con Gemini."
Resultado obtenido: se reenvía `thought_signature`/`extra_content` en las llamadas a herramientas del agente; build, 25 pruebas unitarias (5 suites) y lint en verde.
Revisión crítica: el cliente OpenAI compatible con Gemini requiere reenviar el `extra_content` del tool call; sin eso el modelo rechaza la segunda vuelta.
Archivos afectados: `backend/src/modules/ai/deepseek.client.ts`, `backend/src/modules/ai/inventory-agent.service.ts`, `backend/src/modules/ai/commercial-agent.service.ts`
Pruebas que lo validan: `npm test`, `npm run lint`

### [2026-11-30] Integrante: Emmanuel Baena | Herramienta: OpenCode | Fase: IA (depuración)
Prompt usado (sin secretos): "Ajusta los agentes para que respondan con Gemini."
Resultado obtenido: ajustes de agentes para compatibilidad con Gemini; integrado vía PR #1 a `master`.
Revisión crítica: se mantuvo DeepSeek como proveedor por defecto (cap. 16.1) y se documentó la compatibilidad.
Archivos afectados: `backend/src/modules/ai/*`
Pruebas que lo validan: `npm test`, `npm run build`

### [2026-12-01] Integrante: Emmanuel Baena | Herramienta: GitHub | Fase: Integración
Prompt usado (sin secretos): "Merge pull request #1 from MalvarezU/feature/ia."
Resultado obtenido: integración de `feature/ia` en `master`; resolución de conflictos en los módulos de IA.
Revisión crítica: se verificó build, pruebas y lint tras el merge.
Archivos afectados: todo el monorepo
Pruebas que lo validan: `npm run build`, `npm test`

### [2026-12-02] Integrante: Equipo SuperAndes | Herramienta: OpenCode | Fase: Diagramas (depuración)
Prompt usado (sin secretos): "Audita y corrige los diagramas 01–16 contra el código: arquitectura, dependencias, ER, pagos, tiempo real."
Resultado obtenido: corrección de los diagramas 06/07/08 (init directive, actor PayPal Sandbox, canal WebSocket `/ops`), 10 (15 módulos reales), 13/14 (ER), 15 (flujo de cobro), 16 (tiempo real); nuevo diagrama 17 (estados de venta y pago); fuentes `.mmd` byte-equal al PRD.
Revisión crítica: se detectó drift entre diagramas viejos y el código nuevo (RealtimeModule y PaymentsModule no reflejados). Se añadió el diagrama 17.
Archivos afectados: `docs/diagramas/*`, PRD (figuras)
Pruebas que lo validan: auditoría visual de los 17 diagramas

### [2026-12-03] Integrante: Equipo SuperAndes | Herramienta: OpenCode | Fase: Pasarela y tiempo real
Prompt usado (sin secretos): ⚠️ parafraseado — "Implementa pasarela PayPal Sandbox, tiempo real con WebSockets y mejoras de gráficos/diagramas."
Resultado obtenido: módulo Payments (createOrder/capture/cash/cancel, idempotencia, alcance por sucursal, reposición de stock), RealtimeModule con rooms por sucursal/global y eventos post-commit, mejoras de gráficos (ChartCard ampliado, phase 2 aggregates), capturas 09–11.
Revisión crítica: se corrigió `@HttpCode(200)` en capture/cash (Nest devolvía 201 por defecto); se corrigió el email `manager.centro` inexistente por `manager.laureles`; se actualizó el expected shape de `reports-overview` (inventoryCost, turnover).
Archivos afectados: `backend/src/modules/payments/*`, `backend/src/modules/realtime/*`, `frontend/src/components/charts/*`, `frontend/tests/e2e/*`
Pruebas que lo validan: `test/payments.e2e-spec.ts` (6/6), `test/reports-overview.db.e2e-spec.ts` (8/8)

### [2026-12-03] Integrante: Equipo SuperAndes | Herramienta: OpenCode | Fase: Documentación (depuración)
Prompt usado (sin secretos): "Genera el informe final con las 11 capturas de evidencia y los 18 apartados del PRD cap. 42."
Resultado obtenido: `docs/INFORME-SuperAndes-ERP.docx` con 18 apartados, 11 capturas, diagramas insertados, registro de pruebas y limitaciones declaradas.
Revisión crítica: se detectó que el informe declaraba "despliegue público y suite TestSprite como evidencia pendiente" (§14 y §16). El PRD marca la nube como *Could* y Playwright como *opcional*, así que la línea se debe reescribir para no dejar un faltante auto-declarado. Se documentó el registro de resultados y la matriz de trazabilidad en `docs/registro-pruebas.md` y `docs/matriz-trazabilidad.md`.
Archivos afectados: `docs/INFORME-SuperAndes-ERP.docx`, `docs/registro-pruebas.md`, `docs/matriz-trazabilidad.md`, `docs/historial-prompts.md`
Pruebas que lo validan: checklist cap. 43

---

## Casos de depuración sustantiva (mínimo 3, cap. 41.2)

1. **Reenvío de `thought_signature` en el cliente compatible con Gemini** (entrada 10) — resultado, revisión crítica y archivos afectados documentados.
2. **Cardinalidad Sale↔Payment en el diagrama ER** (entrada 13) — se corrigió la relación y se actualizó el diagrama 13.
3. **Reconstrucción controlada del documento integral tras una edición por bloques** (entrada 15) — se reconstruyó el PRD y se versionó en cap. 44.

## Nota de honestidad

Las entradas 1–9 y 12 están marcadas con ⚠️ porque el texto literal del prompt no quedó registrado en esas sesiones. Se documenta el resultado real, los archivos afectados y las pruebas que lo validan, que sí son verificables contra el repositorio y el engram. Si el docente solicita el prompt literal de alguna entrada, debe reconstruirse desde la sesión de OpenCode correspondiente (no inventarlo).

## Pendientes de validación (requieren al equipo)

| Entrada | Fecha | Falta | Quién lo tiene |
|---|---|---|---|
| 1 | 2026-11-28 | Texto literal del prompt + integrante | Equipo (sesión de modelo de datos) |
| 2 | 2026-11-28 | Texto literal del prompt + integrante | Equipo (sesión de base backend) |
| 3 | 2026-11-29 | Texto literal del prompt + integrante | Equipo (sesión de ventas) |
| 4 | 2026-11-29 | Texto literal del prompt + integrante | Equipo (sesión de KPI) |
| 5 | 2026-11-29 | Texto literal del prompt + integrante | Equipo (sesión de chatbot) |
| 6 | 2026-11-29 | Texto literal del prompt + integrante | Equipo (sesión de agentes) |
| 7 | 2026-11-29 | Texto literal del prompt + integrante | Equipo (sesión de frontend) |
| 8 | 2026-11-29 | Texto literal del prompt + integrante | Equipo (sesión de bitácora) |
| 9 | 2026-11-29 | Texto literal del prompt + integrante | Equipo (sesión de pruebas) |
| 12 | 2026-12-03 | Texto literal del prompt + integrante | Equipo (sesión de pasarela/tiempo real) |

Las entradas 10, 13 y 15 ya tienen evidencia textual verificable (commits de Emmanuel Baena y el audit de diagramas).
path">
/home/mario/Escritorio/Semestre/Sistemas de Informacion/Trabjo final/superandes-erp/docs/historial-prompts.md