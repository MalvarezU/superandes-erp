# DESIGN.md — SuperAndes ERP Frontend

## Direction
Calm, dense, operational. An internal tool for supermarket staff: legible at a glance,
no marketing flourishes. One accent color, quiet surfaces, tabular numbers.

## Palette
- Background `#F4F5F7` — app canvas
- Surface `#FFFFFF` — cards, panels, inputs
- Text `#292524` (stone-800) — primary text (warm dark, not pure black)
- Text muted `#78716C` — secondary text
- Border `#E7E5E4` — dividers, input borders
- Accent `#0369A1` (sky-700) — primary actions, active nav
- Accent soft `#E0F2FE` — active nav background
- Danger `#B91C1C` — destructive/error
- Success `#15803D` — success states

## Typography
- UI: Inter (sans) via next/font/google
- Data/mono: JetBrains Mono for codes, SKUs, numbers
- Scale: 12 / 14 / 16 / 20 / 24 / 32 px
- Numbers use tabular figures (`font-variant-numeric: tabular-nums`)

## Layout
- Sidebar: 240px (md+), hidden on mobile
- Header: 56px
- Content: padded 24px, max-width 1280px
- Spacing scale: 4 / 8 / 12 / 16 / 24 / 32 / 48

## Principles
- One memorable element only: the deep-sky accent on a warm-neutral canvas.
- Dense but readable; no decorative gradients or shadows beyond a single subtle shadow on cards.
- Visible focus rings (sky-500) on all interactive elements.
- Respect `prefers-reduced-motion`.
- Roles gate navigation; backend remains the source of truth for authorization.
