# DESIGN.md — SuperAndes ERP Frontend

## Direction
Operational clarity with semantic color. The product serves supermarket staff in bright back-office and checkout environments, so the interface uses a light canvas, compact information density and familiar controls. Color explains state and ownership; it is not decoration.

The assistant is the one expressive surface: an indigo identity, a real conversation rhythm and a persistent context rail. The rest of the product stays quiet and precise.

## Palette
Core semantic colors:

- Primary `#2563EB` — actions, active navigation, selected controls and the main chart series.
- AI `#4F46E5` — assistant identity, suggestions and AI-related metadata.
- Success `#059669` — healthy stock, completed work and positive states.
- Warning `#D97706` — low stock, degraded AI and states that need attention.
- Danger `#DC2626` — outages, failed work and depleted stock.
- Ink `#1E293B` — primary text and high-emphasis neutral controls.

Neutral surfaces:

- Canvas `#F1F5F9`
- Surface `#FFFFFF`
- Surface muted `#F8FAFC`
- Text muted `#475569`
- Border `#CBD5E1`

Semantic tints are low-opacity companions (`primary-soft`, `ai-soft`, `success-soft`, `warning-soft`, `danger-soft`). Text on a tint uses the dark variant of that hue. Small text on solid primary or AI uses white. Solid warning and success are accents, not small-text backgrounds.

No decorative gradients. No rainbow charts: each chart uses one semantic series color and a quiet neutral grid.

## Typography
- UI: Inter, loaded through `next/font/google`.
- Codes and SKUs: JetBrains Mono. Numeric KPI values remain Inter with tabular figures.
- Every numeric value in charts, tables, heatmaps and SVG ticks/labels uses tabular figures (`tabular-nums`, inherited into SVG text), so columns and series stay aligned.
- Scale: 12 / 14 / 16 / 18 / 20 / 24 / 30 / 36 px.
- Page titles: 30 px, weight 650, tracking -0.025em.
- Section titles: 18 px, weight 650.
- Body and controls: 14–16 px. Inputs use 16 px on mobile to avoid browser zoom.
- Supporting copy stays at `#475569` or darker for AA contrast.

## Layout
- Desktop sidebar: 256 px, full viewport height.
- Header: 64 px, sticky, solid surface.
- Content: fluid width, maximum 1440 px, 16 px mobile gutters and 32 px desktop gutters.
- Spacing scale: 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 px.
- Cards and panels: 16 px radius. Controls: 10 px radius. Status badges: pill shape.
- Dashboard: collapsible filters, trend and inventory health first, compact KPI grid second, then operational comparisons. Category quadrants and stock coverage share a wide row; hourly demand stays full width. Charts stack to one column on mobile.
- Assistant: conversation plus a 320 px context rail from `xl`; one column with a native disclosure on smaller screens.
- Mobile navigation: native dialog drawer with focus containment, Escape dismissal and route-change close.
- Page and chart headers keep their full title measure: actions stack below the title below `lg`, then share a row when space allows.

## Components
- `PageHeader`: title, useful description and optional actions; no decorative eyebrow.
- `SectionCard`: one consistent content surface with a concise heading and optional action.
- `ChartCard`: chart title, description, period/source, loading/empty/error states, native data-table disclosure and individual SVG export. Alternative tables accept additional named metric columns. Clicking the card body (or the "Ampliar" icon button) opens an expanded modal view with the full chart, complete data table and export action; interactive controls inside the body are excluded from the trigger.
- `CategoryQuadrantChart`: revenue versus margin scatter, median reference lines and unit-sized bubbles; one primary series color keeps the encoding semantic rather than decorative.
- `StockCoverageChart`: zero-based days-of-cover bars with critical/low/healthy colors, keyboard-accessible chart navigation and a selected product detail panel.
- `SalesByHourHeatmap`: 24 UTC hour cells with five discrete blue intensities, native button hit areas and a live hour summary.
- `BranchPerformanceComparison`: responsive table with inline bars for revenue, margin and stockouts; horizontal scrolling stays inside the card.
- `PurchasePerformanceSummary`: punctuality and lead time with real order counts; no invented targets or decorative progress rings.
- `KpiCard`: compact value, previous-period delta and keyboard-accessible sparkline with a zero-based scale.
- `Badge` / `StatusBadge`: semantic tone, optional status dot and readable text; color is never the only signal.
- `EmptyState`: calm explanation plus a next action when one exists.
- `ErrorState`: named problem and recovery action, announced as an alert.
- `Icon`: one authored SVG system, 24 px grid, rounded strokes and consistent weight.

## Principles
- State first: loading, empty, error, degraded and insufficient-data states are part of the design. Missing previous-period data stays neutral rather than implying growth or decline.
- Charts use a zero baseline, descending bar order, semantic status colors, readable period labels and an alternative table. Sparklines never exaggerate changes with a truncated scale.
- Category quadrants use medians from the filtered dataset, not invented business targets. Missing hourly sales normalize to zero; no-sales stock coverage stays explicit instead of implying infinite cover.
- Stock risk uses the backend contract: critical red, low amber and healthy green. Color always accompanies a readable label and numeric detail.
- One memorable element per view; never nest cards without a clear functional reason.
- Actions use primary blue. AI uses indigo. Green, amber and red appear only when their meaning is real.
- Every interactive element has a visible keyboard focus ring and a hit area of at least 44 px where practical.
- Motion is short and functional. The assistant typing indicator is the only ambient motion; reduced-motion disables it.
- Copy names the action or the problem and avoids filler, invented metrics and decorative separators.
- Backend data and authorization remain the source of truth. UI-only presentation never implies a backend capability that does not exist.
- Instant Navigation validation is opt-in. Server segments that intentionally load client-side data use `instant = false`; Client Components never export segment config.
