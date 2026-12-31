# BatCave Monitor Style Book

One job, one component. One property, one short scale. Every rule below is locked in CSS tokens, shared UI components, and the automated style-book compliance suite (`src/BatCave.App/scripts/style-book.spec.ts`).

---

## 1. Swiss Grid & Layout Shell

- **Shared page rail:** Every top-level view (`AppHeader` inner track, `Overview`, `History`, `Explore`, and top-level banners like `.protocol-mismatch`) shares one container max-width (`--container-max: 1500px`) and one horizontal gutter (`--page-gutter: 24px` at `>= 900px`, `16px` below `900px`). Switching views never shifts the left or right grid edge.
- **Breakpoints:**
  - Wide desktop: `>= 1280px` (tested at `1440px`, `1920px`)
  - Narrow desktop: `900px – 1279px` (tested at `1100px`; Explore toolbar stacks search above controls at `<= 1180px`)
  - Tablet / Compact: `640px – 899px` (tested at `820px`; Explore swaps table for cards below `900px`, header wraps to 2 rows at `<= 760px`, idle `.ranking-slot` collapses below `720px`)
  - Phone: `< 640px` (tested at `390px`, plus `360px` WCAG 200% floor)
- **Header:** 1 row at `> 760px` (`56px` height); 2 rows at `<= 760px` (brand + status/settings on row 1, primary nav on row 2, preserving 200% zoom headroom at the `720px` minimum window width). Primary nav buttons reserve semibold width via `data-label` so switching tabs causes `0px` horizontal jitter.
- **Tight panel sizing & zero order-hold shift:** Panels, drawers, and empty states never occupy empty height beyond their content. Scrollable containers (`.overview-view`, `.ui-drawer-scroll`, `.mobile-process-list`, `MachineHistory` `main`) set `position: relative` so `.visually-hidden` descendants never inflate document height. At `>= 720px`, Explore reserves `.ranking-slot` (`min-width: 136px`) inside `.process-command-bar` so `"Update order"` appearing under a hovered pointer causes `0px` layout shift; below `720px` (touch/phone layouts) the idle slot collapses so no empty row wastes vertical space.
- **Zero horizontal overflow:** `documentElement.scrollWidth <= window.innerWidth` at every supported width (`390, 820, 1100, 1440, 1920`), including long titles, empty lists, and lists of 100+ items.

---

## 2. Type Scale

Single neutral sans family (`--font-ui`) for all UI and numeric metrics; monospace (`--font-mono`) strictly for paths, code snippets, keyboard shortcut caps (`<kbd>`), and raw error keys. All telemetry numbers, tables, charts, and timestamps use `font-variant-numeric: tabular-nums`.

| Token | Size | Rendered (`100%`) | Use |
| --- | --- | --- | --- |
| `--text-xs` | `0.75rem` | `12px` | Column headers, metadata, timestamps, axis ticks, kbd, secondary row labels |
| `--text-sm` | `0.875rem` | `14px` | Body copy, controls, buttons, selects, inputs, tabs, table cells |
| `--text-md` | `1rem` | `16px` | Brand wordmark, card/section headings, drawer titles |
| `--text-lg` | `1.25rem` | `20px` | View titles (`Workloads`, `History`), single-series History readout |
| `--text-xl` | `1.625rem` | `26px` | Hero resource readouts (`Overview` resource card value) |

- **Weights (3 steps):** `--weight-regular: 400`, `--weight-medium: 500`, `--weight-semibold: 600`. No intermediate or heavy (`550`, `575`, `590`, `620`, `720`, `760`, `900`) weights.
- **Line heights (3 ratios):** `--leading-none: 1.15` (hero figures, display headings), `--leading-tight: 1.3` (controls, labels, table rows, metadata), `--leading-body: 1.45` (multi-line copy, notices, errors).

---

## 3. Spacing, Radius & Control Heights

Strict `4px` base rhythm. Never introduce off-scale integer gaps (`2px, 3px, 5px, 6px, 7px, 9px, 10px, 11px, 14px, 15px, 18px, 22px, 28px`) or arbitrary fractional `clamp()` values in gaps/radii.

- **Spacing (6 steps):** `--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 20px`, `--space-6: 24px`. Every rendered gap and padding lands on the 4px rhythm (allowing only `2px` inner segmented/badge padding and `0px` on icon buttons).
- **Table & list alignment:** Numeric column headers align flush with their column values (`<= 1.5px` edge delta) with zero overlap between adjacent column headers at phone widths (`390px`). Shared header/row grids use root-relative (`rem`) column widths instead of `em` so `12px` headers and `14px` rows align identically. Ungrouped tables omit the hierarchy expand gutter.
- **History window labels:** Settings and History format `historyPointLimit` through one shared `formatHistoryDuration` helper (`30 s`, `1 min 12 s`, `3 min`, `6 min`). Paused status badges use warning ink (`--warning-text`) matching their amber dot.
- **Radius (4 steps):** `--radius-sm: 4px` (inner buttons, kbd, icon thumbnails), `--radius-md: 8px` (all controls, inputs, selects, segmented shells, cards, panels, alerts, app brand mark), `--radius-lg: 12px` (reserved for large callouts), `--radius-pill: 9999px` (status dots, count badges, progress tracks, scrollbars). Side drawers sit flush (`0px`) against the viewport edge.
- **Control heights (2 steps):**
  - `--control-sm: 32px` (inline icon actions, pagination buttons, compact table/chart triggers including `"Show latest"`, and inner segmented tabs)
  - `--control-md: 36px` (every standard toolbar/header/drawer button, input, select, segmented shell using inset `1px` border + `2px` padding around `32px` tabs, drawer close/action icon button)
  - Compact/touch viewports (`< 900px`) preserve `>= 32px` minimum touch height on all interactive buttons across every view and drawer, `>= 36px` on standard controls, and `40px` on standalone mobile card expand actions.

---

## 4. Color, Surfaces, Shades & Opacity

Every theme family (`cave`, `aurora`, `ember`, `canopy`) in both `light` and `dark` exposes one semantic ladder with WCAG AA contrast (`>= 4.5:1` for `--text-muted`, `--text-subtle`, and `--accent` on every surface and composited tint).

- **Surfaces (4 steps):** `--surface-0` (canvas), `--surface-1` (panels, cards, drawers, sticky table headers), `--surface-2` (hover fills, active nav tab, secondary buttons), `--surface-3` (recessed wells: inputs, selects, segmented tracks, code blocks).
- **Borders (2 steps):** `--border-soft` (hairline dividers, card/panel outlines), `--border` (interactive control outlines). No undefined border tokens.
- **Text (4 steps):** `--text`, `--text-soft`, `--text-muted`, `--text-subtle` — strictly monotonic contrast (`text > text-soft > text-muted >= text-subtle`), with `--text-muted`, `--text-subtle`, and `--accent` all meeting WCAG AA (`>= 4.5:1`) across all four surfaces and composited `--row-selected`, `--accent-soft`, and `--accent-muted` tints in all 8 family × mode themes.
- **Row & interactive tints (defined per theme/mode, zero ad-hoc `color-mix()` percentages in components):** `--row-hover`, `--row-selected`, `--scrim-backdrop`.
- **Semantic statuses:** `--accent` (active/live/success confirmation), `--warning` (paused/limited/pending), `--danger` (stale/error/destructive) — each with `-text`, `-soft`, `-border`. Success feedback (such as copy confirmation) never uses danger styling.
- **Opacity (2 allowed non-1 values):** `--opacity-disabled: 0.5` (all disabled controls), `--opacity-subtle: 0.7` (secondary quiet elements when needed). Never hide interactive affordances at `opacity: 0` on touch devices.
- **Theme swatches:** Each theme card swatch uses the exact surface and accent hex colors of its theme and switches cleanly between dark and light mode previews.

---

## 5. Icons & Optical Alignment

- **Icon size scale (3 boxes + process tiles):**
  - Status dot: `8px` (`StatusDot`)
  - Inline / meta icon: `14px` (`--icon-sm`: sort arrows, footer link arrows, expand chevrons, chart expand/collapse, hierarchy elbows)
  - Control / UI icon: `16px` (`--icon-md`: search, refresh, play/pause, settings gear, drawer header actions, resource card icons)
  - Process icon tile: `28px` (`--icon-tile-md` in Overview/Explore, glyph `16px`), `24px` (`--icon-tile-sm` for child processes — always smaller than parent), `36px` (`--icon-tile-lg` in inspector header, glyph `20px`). Brand mark: `32px`.
- **Optical size normalization:** Icons at the same semantic level match visual weight, not just square viewBox width:
  - Overview resource icons apply per-glyph optical scaling derived from actual SVG path bounds (`Cpu: 0.90`, `Memory: 1.06`, `HardDrive: 1.18`, `WifiHigh: 1.04`) inside a shared `20px` visual slot so wide horizontal glyphs match square ones optically (`ratio <= 1.12`).
  - Process fallback icons use uniform `regular` stroke weight (filled OS logos scaled to `0.92` optically).
- **Vertical centering:** Every icon-and-text pair shares one vertical center (`|iconCenterY - textCenterY| < 1px`), enforced via `display: inline-flex; align-items: center;` and `svg { display: block; flex-shrink: 0; }`.

---

## 6. Motion & Instant Display

- **One timing token:** `--duration-fast: 120ms`, `--ease-standard: cubic-bezier(0.2, 0, 0, 1)` for interactive hover transitions and disclosure rotation.
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` sets transitions to `none` (`0ms`) and animations to `0.01ms` so status changes settle immediately.
- **Old content appears at once:** Switching views, reopening drawers, or inspecting recorded history renders synchronously without staggered entrance animations or replay delays.

---

## 7. Interaction, Copy & Formatting Contracts

- **Hover & touch parity:** Every enabled clickable control (`button`, `select`, `summary`, checkbox label, search wrapper, table/list row) responds visually to `:hover` via shared tokens. Nothing essential is hover-only: sortable column affordances stay visible at rest (`--text-subtle`) and charts support tap/click + keyboard stepping.
- **Single-line controls:** Only plain prose wraps. Buttons, tabs, labels, chips, table headers, `<kbd>`, and status tags never wrap (`white-space: nowrap; overflow: hidden; text-overflow: ellipsis;` or horizontal scroll/fade when space runs out).
- **Focus visibility:** One crisp focus ring (`2px solid var(--accent)`, `outline-offset: 2px`) on keyboard `:focus-visible`. Controls inside `overflow: hidden` containers (desktop table cells and `< 900px` mobile process cards) use an inset ring (`outline-offset: -2px`) so outlines never clip on any edge. Compound inputs (`.ui-search`) show a single outer `:focus-within` ring — never a double ring on the inner `<input>`.
- **No surface tutorial text or redundant card subtitles:** Remove explanatory filler paragraphs from surfaces (`Settings`, `Overview` degraded notices); move brief explanations to hover `title` tooltips or screen-reader `aria-describedby`. Retain only truthful live state, actionable warnings, and error details. Compact cards avoid repeating group counts or PIDs already shown in the card footer.
- **Truthful live state:** Status labels reflect reality right now — paused monitoring never claims `"Waiting for a sample…"` or hides `"Monitoring paused"` behind `"Layout fixture"`; active sampling never shows stale/stopped cues.
- **Unified formats (times, numbers, sizes):**
  - Clock times: 24-hour `HH:MM:SS` everywhere (`chartClock`).
  - Full timestamps: `YYYY-MM-DD HH:MM:SS` (24-hour, consistent with `chartClock` — never 12-hour `AM/PM`).
  - Intervals & durations: space between number and unit (`500 ms`, `1 s`, `2 s`, `30 s`, `1 min 12 s`, `15 d 23 h`).
  - Missing / unavailable symbol: `—` (em-dash), never `--`.
  - Ellipsis: `…` (single glyph), never `...`.
  - Chart X-axes (`MachineHistory` and `InspectionChart`): deduplicate identical formatted timestamps when the window spans fewer seconds than ticks.
  - Row selection: highlight the full `<tr>` cleanly without a conflicting inner box around only the first cell.
  - Empty-state copy stays identical between desktop table and compact mobile cards.

---

## 8. Shared Component Registry (One Job, One Component)

| Job | Shared Component / Primitive | Used By |
| --- | --- | --- |
| Modal side drawer (header, close, scrim, Escape, focus trap) | `src/lib/components/ui/DrawerShell.svelte` | `DetailPane`, `SettingsDrawer`, `DiagnosticsDrawer` |
| Segmented single-choice bar | `src/lib/components/ui/SegmentedControl.svelte` | `ProcessCommandBar`, `SettingsDrawer` |
| Search input (icon, single focus ring, optional `<kbd>`) | `src/lib/components/ui/SearchInput.svelte` | `App` (Explore), `MachineHistory` |
| Status indicator dot | `src/lib/components/ui/StatusDot.svelte` | `AppHeader`, `MachineHistory` |
| Sort direction chevron | `src/lib/components/ui/SortIndicator.svelte` | `Overview`, `ProcessTable`, `MachineHistory` |
| Select dropdown & action buttons | `SortSelect.svelte` + `.ui-btn*` / `.ui-select` / `.ui-disclosure` | All views and drawers |
| Process / app icon tile | `ProcessIcon.svelte` | `Overview`, `ProcessTable`, `MobileProcessList`, `DetailPane` |

Legacy unused components (`ResourceRail.svelte`, `SystemSummary.svelte`) and dead CSS rules are removed so only one source of truth remains.
