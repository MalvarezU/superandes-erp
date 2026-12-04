# Ensayo de demostración — SuperAndes ERP (cap. 37)

**Duración objetivo:** 12 minutos. Ensayo obligatorio el 3 de diciembre con seed limpio y red equivalente a la de la presentación.

## Verificación previa (checklist)

| Ítem | Estado | Verificación |
|---|---|---|
| Seed limpio | ✅ | `npm run prisma:reset` (destructivo, solo con aprobación) o `prisma:migrate:deploy` + `prisma:seed` sobre BD vacía |
| Credenciales demo | ✅ | `admin@superandes.test` / `Demo2026!` (todas las cuentas) |
| API key LLM válida | ✅ | `backend/.env` → `LLM_API_KEY` (longitud 35, prefijo `sk-`); chatbot `degraded=false` |
| Presupuesto disponible | ✅ | `AI_DAILY_BUDGET_USD=5.00` |
| PayPal Sandbox | ✅ | `PAYPAL_CLIENT_ID` (80 chars) + `PAYPAL_CLIENT_SECRET` (80 chars) configurados |
| MariaDB corriendo | ✅ | `docker compose up -d mariadb` → port 3306 abierto |
| Backend corriendo | ✅ | `npm run start` → `http://localhost:3001/health` = 200 |
| Frontend corriendo | ✅ | `npm run dev` → `http://localhost:3000` |
| 11 capturas de respaldo | ✅ | `docs/capturas/01..11` (incluye 05/06/07/09 regeneradas con datos reales) |
| Comandos de inicio documentados | ✅ | README.md §"Ejecución local" |
| Responsable de tiempo definido | ⚠️ | Asignar en el equipo |
| Responsable de continuidad definido | ⚠️ | Asignar en el equipo |

## Guion (12 min) — verificación técnica por paso

| Tiempo | Responsable | Pantalla/acción | Verificación técnica | Estado |
|---|---|---|---|---|
| 0:00–0:45 | I1 | Portada y diagrama de arquitectura | `docs/diagramas/06-arquitectura-contexto.png` existe | ✅ |
| 0:45–2:00 | I3 | Dashboard con filtros | `GET /api/v1/kpis` responde < 3 s (medido: 0,02–0,10 s) | ✅ |
| 2:00–3:30 | I2/I3 | Registrar venta | `POST /api/v1/sales` → stock descuenta, movimiento + audit (CP-04) | ✅ |
| 3:30–5:00 | I3 | Chatbot: riesgo, top ventas, pregunta sin datos | PE-02, PE-01, PE-07 → `degraded=false` | ✅ |
| 5:00–6:45 | I4 | Agente de Inventario | PE-11 → 8 bajo mínimo, cantidades = tool | ✅ |
| 6:45–8:30 | I4 | Agente Comercial contraste | PE-12 → CONFIRMA/REDUCE/ADVIERTE con cifra y fuente | ✅ |
| 8:30–10:15 | I1/I4 | Aprobar, crear orden, recibir | Consolidado → draft PENDING; orden Pendiente→Enviada→Recibida; stock sube una vez (CP-09, CP-10) | ✅ |
| 10:15–11:00 | I2/I4 | Bitácora y modo degradado | `audit_log` (47 registros); tablas sin LLM | ✅ |
| 11:00–12:00 | I1 | KPI final y conclusiones | KPI-4/KPI-6 antes/después; enlace al repo | ✅ |

## Plan de contingencia

| Falla | Acción |
|---|---|
| LLM no responde | Continuar con tablas deterministas y capturas de respaldo (05/06/07) |
| Red caída | Mostrar arquitectura y capturas; no inventar ejecución en vivo |
| BD caída | Restaurar respaldo ensayado (drill CP-32 verificado) y usar evidencia de `docs/registro-pruebas.md` |
| Sobra tiempo | Mostrar CP-06 (atomicidad) o PE-09 (inyección); no agregar función nueva |

## Preguntas probables del docente (cap. 38)

Preparar respuestas por integrante según el capítulo 38 del PRD. Sugerencia: ensayar al menos 2 preguntas por integrante.

## Verificación final antes de presentar

- [ ] Seed limpio cargado (`npm run prisma:seed`).
- [ ] `npm run start` (backend) y `npm run dev` (frontend) corriendo sin errores.
- [ ] Login con `admin@superandes.test` / `Demo2026!` funciona.
- [ ] Chatbot responde en vivo (no degradado).
- [ ] Al menos un agente ejecutado y verificado.
- [ ] Capturas de respaldo abiertas en pestañas del navegador.
- [ ] Enlace al repo a mano: `https://github.com/MalvarezU/superandes-erp`.
path">
/home/mario/Escritorio/Semestre/Sistemas de Informacion/Trabjo final/superandes-erp/docs/ensayo-demo.md