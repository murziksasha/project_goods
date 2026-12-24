# UI Design System

Related: [ARCHITECTURE.md](./ARCHITECTURE.md) · [index](./README.md)

Project Goods uses a custom CSS design system (no Bootstrap). Tokens live in [`frontend/src/shared/styles/base.css`](../frontend/src/shared/styles/base.css); domain layout rules are split under [`frontend/src/shared/styles/domains/`](../frontend/src/shared/styles/domains/).

## Design tokens

Tokens are defined on `:root` (light) and remapped under `html[data-theme='dark']` in `base.css`. **UI CSS must use tokens for surfaces/text/borders** — never hard-code `#fff` / light grays for app chrome (print HTML is the exception).

| Token | Light (example) | Usage |
|-------|-----------------|-------|
| `--color-primary` | `#2d8ae3` | Primary actions, links |
| `--color-danger` | `#dc3545` | Errors, destructive emphasis |
| `--color-success` | `#10b981` | Success states, opt client badge |
| `--color-on-accent` | `#ffffff` | Ink on solid primary/success/status badges (**not** `--bg-card`) |
| `--radius-panel` | `10px` | Cards, panels, workspace shells |
| `--sidebar-width` | `250px` | Dashboard grid first column |
| `--bg-card` | `#ffffff` / dark slate | Elevated card surfaces |
| `--bg-input` | white / dark | Form inputs, steppers |
| `--bg-zebra` | `#f7f7f7` / dark | Table even rows |
| `--bg-soft-primary` | blue wash | Soft highlights, selected rows |
| `--bg-soft-success` / `--bg-soft-danger` / `--bg-soft-warning` | tints | Soft status chips |
| `--bg-button-secondary` / `--bg-button-ghost` | pastels / slate | Secondary & ghost buttons |
| `--bg-shell-from` / `--bg-shell-to` | shell gradient | `.dashboard-shell` |
| `--bg-workspace` | `#f1f4f8` | Orders/warehouse page backgrounds |
| `--color-text-body` | `#4d637a` | Table cells, detail lists |
| `--color-line-panel` | `#cfd8e3` | Panel borders |
| `--space-1` … `--space-8` | `4px` … `32px` | Spacing scale |
| `--text-xs` … `--text-lg` | `0.76rem` … `1.125rem` | Type scale |
| `--focus-ring` | blue glow | `:focus-visible` rings |

Semantic aliases (`--accent-blue`, `--line-soft`) remain for backward compatibility.

### Dark mode rules

1. Theme attribute: `html[data-theme=light|dark]` (`project-goods.ui-theme` in localStorage; pre-paint script in `frontend/index.html` + `ThemeSwitcher`).
2. Prefer tokens over `html[data-theme='dark'] .foo` one-offs.
3. Never use `color: var(--bg-card)` as white text — use `--color-on-accent`.
4. Bulk helper: `frontend/scripts/replace-theme-tokens.mjs` (does not rewrite `base.css`).

## Page tabs and shell

Every sidebar page that has tabs shares the same folder-tab lid as Orders / Kanban / Sales / Supplier Order:
- **Rule:** Page tabs of all 7 tabbed sidebar sections (Orders, Accounting, Clients & suppliers, Warehouse, Products & Services, Settings, Employees) are `<a href>` elements styled with `.orders-tab` (`text-decoration: none` in all states, `role="tab"`, `aria-selected`) on the gray `.orders-page` card shell (`background: var(--bg-workspace); border: 1px solid var(--color-line-panel); border-radius: 10px; padding: 12px;`). Every tab (including the active tab) exposes its clean section-tab URL so native right-click “Open link in new tab”, middle-click, and Ctrl/Cmd+click work out of the box, while plain left-click switches in-app. Nested sub-tabs and in-card tabs stay `<button>`.
- The tab row sits on the top edge of the `.orders-page` card at the same distance under the topbar across all tabbed pages (Orders, Information, Reports, Employees, Clients, Warehouse, Catalog, Settings, and Accounting). Switching tabs does not move that row.
- `.orders-tabs` and `.orders-tabs-row` use negative margins (`margin: -12px -12px 12px`) to cancel `.orders-page` padding and align with the card's top and side borders. When the child is a grid (e.g. Clients, Settings, Accounting), bottom margin is adjusted so the space under the tab row remains 12px. Container rows (`.orders-tabs-row`, `.finance-tabs-row`) do not set an opaque background and use `border-top-left-radius: 9px; border-top-right-radius: 9px;` so they preserve the shell's 10px rounded top corners.
- Titles (e.g. Catalog `PageHeader`, Settings `PageHeader` including the Save button) sit **below** the tab row, never above or inside the tab strip.
- Warehouse count badges remain in normal flow inside the folder tab (`.warehouse-tab-badge`). Orders visibility gear and Finance settings button stay on the right of the tab row; no trailing buttons are added to pages that do not have them.
- Inner white cards (`.panel`, `.settings-group`, `.report-upgrade-shell`) live inside the gray shell without being flattened.

## Typography

- **UI:** `Bahnschrift`, `Trebuchet MS`, `Segoe UI`
- **Headings:** `Cambria`, `Palatino Linotype`
- **Section labels:** uppercase, `0.95rem`, muted gray (`--color-text-label`)

## Buttons

CSS classes in [`forms.css`](../frontend/src/shared/styles/forms.css):

| Class | Role |
|-------|------|
| `.primary-button` | Main action |
| `.secondary-button` | Secondary confirm |
| `.ghost-button` | Neutral / modal close |
| `.success-button` | Positive commit |
| `.warning-button` | Caution |
| `.danger-button` | Destructive |

React wrappers: [`frontend/src/shared/ui/Button.tsx`](../frontend/src/shared/ui/Button.tsx), exported from [`shared/ui/index.ts`](../frontend/src/shared/ui/index.ts).

## Panels and modals

- `.panel`, `.panel-header`, `.panel-subtitle` — workspace sections
- React: `Panel`, `PanelHeader`
- Modals: `.modal-backdrop` + `.catalog-edit-modal`; React `Modal` component
- **Payment & Return modals** (`OrderPaymentModals.tsx`, `layout.css`, `responsive.css`):
  - `.payment-modal-form` default: 3-column inline grid for standard payment/refund.
  - `.payment-modal-form.return-sale-form`: 2-row adaptive grid for sale returns:
    - Row 1: `.return-sale-warehouse-field` warehouse dropdown menu spans full width (`grid-column: 1 / -1`), listing actual active warehouses.
    - Row 2: cashbox dropdown and refund amount read-only field side-by-side (`minmax(0, 1fr)` each) with stacked label above `<select>` so the selected cashbox name is not clipped.
    - Summary action: `.payment-cash-badge.payment-cash-button` button labeled `Full amount` (`Повна сума`) sets the refund amount to the full paid sum (`paidAmount`), including both products and services.
    - Mobile (<= 720px): `.return-sale-form` collapses to single column with all fields stacked full-width; `.payment-cash-button` has touch-target min-height of 38px.
- **Save-filter drawer** (orders / warehouse / clients shared classes in `domains/orders.css`):
  - `.orders-filter-drawer-backdrop` is `position: fixed; inset: 0` with **`z-index: 120`** so it stacks **above** sticky `.topbar` (`z-index: 90`) and the filter name field is not clipped under the site header.
  - Used by `OrdersWorkspaceFilterPanel`, `SavedFiltersPanel`, and warehouse save-filter UI.
  - `SavedFiltersPanel` portals its open drawer to `document.body` to break out of `.orders-filter-panel` CSS `transform` context, attaching full-height to the viewport above tables and toolbars.
- **Filter panel close control** (`.orders-filter-panel-close` in `domains/orders.css`):
  - Gray filter panel (`.orders-filter-panel-open`) reserves 48px right padding (`padding: 14px 48px 14px 14px;`) for the top-right `×` (`right: 10px; width: 28px`), preventing overlap on narrow viewports down to 500px.
  - Used across Orders, Kanban, Sales, Supplier Order, Information, Clients, Suppliers, Catalog, and Warehouse. Clicking `×` only hides the panel without applying, clearing, or resetting draft filters.

## Status badges

CRM client palette (aligned with [`entities/client/model/constants.ts`](../frontend/src/entities/client/model/constants.ts)):

| Status | Token | Color |
|--------|-------|-------|
| new | `--status-new` | gray |
| vip | `--status-vip` | amber |
| opt | `--status-opt` | emerald |
| blacklist | `--status-blacklist` | red |
| ok | `--status-ok` | blue |

React: `StatusBadge` with `clientStatus` or `tone` prop.

Product model serial table (`ProductModelModal`, `layout.css`):

| Class | Role |
|-------|------|
| `.product-model-serial-purchases-table` | Compact `Purchase by serial` table: checkbox, Serial #, Purchase, Receipt date, Supplier order, Client order. Header cells (`.product-model-serial-purchases-sticky-head`) stay pinned with `position: sticky; top: 0` on `border-collapse: separate`. Below 720px the table `min-width` is 36rem and `.product-model-serial-purchases-table-wrap` scrolls. Spec: [WAREHOUSE_FLOW.md](./WAREHOUSE_FLOW.md#client-order-and-issued-stock-2026-11-15) |
| `.product-model-latest-batch-badge` | Newest receipt batch (`--bg-soft-primary-strong`) |
| `.product-model-reserved-badge` | Bound on another order (`--bg-soft-danger`, `--color-danger-soft`) |
| `.product-model-serial-row-reserved` | Reserved row wash; wins over latest/selected row background |
| `.product-model-serial-empty` | `—` for a missing supplier-order or client-order cell |
| `.product-model-client-orders` | Wrapped row of client-order badges inside one cell |

## Tables

Shared table primitives: `.catalog-table`, `.catalog-table-wrap`, zebra rows, compact variants in [`lists.css`](../frontend/src/shared/styles/lists.css).

### Horizontal scrolling and fixed scrollbar
- Wide table wrappers (`.catalog-table-wrap`, `.orders-table-wrap`, `.finance-table-wrap`) synchronize with [`GlobalHorizontalScrollbar`](../frontend/src/shared/ui/GlobalHorizontalScrollbar.tsx) mounted once at the dashboard root.
- The fixed bottom scrollbar is the only horizontal scrollbar on desktop with a fine pointer (`min-width: 1025px` and not `pointer: coarse`). The wrapper keeps `overflow-x: auto` and hides its native bar (`scrollbar-width: none` plus a WebKit `::-webkit-scrollbar` reset in [`layout.css`](../frontend/src/shared/styles/layout.css)).
- Dragging the fixed bar writes the table `scrollLeft`. Trackpad and Shift+wheel on the table still scroll it, and the fixed bar follows.
- **Echo guard**: When the table scrolls directly, a guard is held across the animation frame (`requestAnimationFrame`). Echo `scroll` events from the fixed bar cannot overwrite the table's `scrollLeft` during that frame, so an in-progress scroll is not cancelled in Chromium.
- **Opt-out and fallback**: Wrappers with self-contained horizontal scrolling opt out using `data-global-scrollbar="off"` (e.g. Warehouse transfer stock list) and keep their native bar. The fixed bar hides, and the native bar stays visible, on `@media (max-width: 1024px)` and `(pointer: coarse)`.

### Fixed layout, column resizing, and sticky pinning
- Wide tables with resizable columns (e.g. warehouse stock balance) use `table-layout: fixed` and render explicit `<colgroup>` tracks. Resizing a column (e.g. `Name`) updates its `<col>` width so following columns (`Serial`, etc.) shift smoothly to the right without painting underneath pinned cells.
- Sticky pinned columns (`Select` at `left: 0`, `Name` at `left: 44px`) maintain solid background fills with `background-clip: border-box` across header, zebra, child, hover, and selected rows so scrolled content never bleeds through borders. Dark theme `--bg-soft-primary` is translucent. On hover and on a checked row, pinned cells paint that wash over `--bg-card` (odd rows) or `--bg-zebra` (even rows). Light theme `--bg-soft-primary` is already opaque, so the wash looks the same.
- Cell contents within resizable columns clip via `overflow: hidden; max-width: 100%` and end in an ellipsis (`.warehouse-cell-truncate`), keeping inline controls (such as copy icons) within the cell bounds while the full string remains accessible via hover tooltips (`TruncatedTextTooltip`).

## Hover copy icon

**Source of truth** for hover-to-copy on list/table and opened-card values. Domain docs **link** here; they do not restate the rules.

Shared control: [`frontend/src/shared/ui/CopyableValue.tsx`](../frontend/src/shared/ui/CopyableValue.tsx). Clipboard helper: [`frontend/src/shared/lib/clipboard.ts`](../frontend/src/shared/lib/clipboard.ts). Catalog **names** wrap it via [`CatalogCopyableName.tsx`](../frontend/src/widgets/dashboard/ui/product-catalog/CatalogCopyableName.tsx). CSS: `.copyable-value` / `.copyable-value-copy` in [`layout.css`](../frontend/src/shared/styles/layout.css) (aliases `.catalog-name-copy-button` remain).

### Interaction

- Hover or `:focus-within` on the **value wrapper** (not the whole row) shows a copy icon as an inline sibling after the text.
- Only the icon copies. Clicking the value keeps the current flow: open order/sale/client/model/supplier, `tel:`, or row click.
- Icon click uses `preventDefault` + `stopPropagation` so star, expand, delete, and row handlers do not run.
- Empty / whitespace-only values have no icon.
- The icon is **not** `position: absolute` and must not cover the star, expand chevron, status badge, delete `×`, next column, or modal close.
- Hidden until hover by collapsing width (`width: 0`, `opacity: 0`, `pointer-events: none`). It appears on hover or `:focus-within` of the value wrapper, on keyboard `:focus-visible` of the icon itself, and while the success state is shown.
- Always visible **only** on touch-only devices: `@media (hover: none) and (any-hover: none)` (phones, tablets without a mouse/trackpad), where hover does not exist.
- Desktop and hybrid devices (touch laptops, touch monitors, Chrome on Windows with a touchscreen) keep the hover reveal even if the primary pointer reports `hover: none`, because a mouse/touchpad still can hover (`any-hover: hover`). Fixed 2026-11-18: the earlier plain `@media (hover: none)` rule showed every copy icon permanently on such devices (and in Chrome DevTools touch emulation).
- **Wrapping lists reserve the slot.** In the Sales Product serial list (`.order-sale-serials`, `flex-wrap`) the icon keeps `width: 22px` while hidden; only opacity and `pointer-events` change, and the `,` separator sits inside the copyable wrapper before the slot. Otherwise revealing the icon widened the hovered serial, pushed it to the next line out from under the pointer, collapsed it, moved it back, and flickered endlessly (fixed 2026-11-18). Any new wrapping list of copyable values must do the same.
- Success state (~1.4s) uses `--color-success` on the icon button.
- Labels: `common.copy` / `common.copied` / `common.copyFailed`. Catalog **name** idle label is `catalog.tables.copyName` (keep `copyName` / `copied` / `copyFailed` in `frontend/scripts/catalog-locale-*.json` so locale merge does not drop them).

### Clipboard payload

| Value | Copied text |
| --- | --- |
| Name, serial, order number, product, supplier | Visible string |
| Phone | Stored canonical value (`+380…`), not the grouped display |
| Kanban order number | `buildOrderNumber` with no leading `#` (the card still shows `#`) |
| Opened repair/sale card number | Displayed `recordNumber`, preserving case and zero padding, without an added prefix |
| Opened card Device / S/N | Current visible draft, trimmed, including changes before Save changes |
| Opened card employee fields | Displayed employee name (Manager / Created order and Issued / Issued order) |
| Sales Product name | Full current product/service name, trimmed, including text hidden by ellipsis |
| Sales Product serial | Each icon copies its own trimmed current serial without `S/N:` or adjacent serials |
| Client card Sale item | That product's name only, without the visible `xN` |
| Client card serial | Trimmed serial without `S/N:` |
| Article (Stock balances / product-model modal) | Trimmed article, case preserved (including unsaved modal field draft) |

### Surfaces

| Place | Hover targets | Wiring |
| --- | --- | --- |
| `Orders` / `Sales` tables | Order number, client name, client phone, and a matched additional phone when shown; each phone has its own copy target. Orders tab also: device name (not the S/N line). Sales tab also: current product/service name and each individual S/N, in independent sibling copy wrappers. Name/serial text clicks open the sale card; `No items` has no copy icon. Sales `+N` menu remains informational | `OrdersWorkspace.tsx` |
| Repair Kanban cards | Order number, client name, device name (not the phone, total, or master menu) | `RepairKanbanBoard.tsx` |
| Opened repair card | Number, Client, Device, Phone, S/N, Manager, Issued | `OrderDetailCard.tsx` |
| Opened sale card | Number, Client, Phone, Created order, Issued order; rapid sales use the stored client snapshot | `OrderDetailCard.tsx` |
| `Supplier Order` table | Order number (parent and child), Product, Supplier (not collapsed `N items` / child `—`) | `SupplierOrdersWorkspaceSections.tsx` |
| Warehouse `Receipts` | Order number (lines + grouped parent) | `WarehouseTables.tsx` |
| Warehouse `Stock balances` | Name, Serial #, Article (inline-flex icon spacing matching Serial #), Client order, Supplier order, Supplier (full label from `getStockSupplierLabel`; placeholder `-` has no icon; name click still opens edit; **not** Note) | `WarehouseTables.tsx` |
| Product model modal | Article field (on the label; whole-row `:hover` / `:focus-within` reveal; copies current draft including unsaved edits and read-only/disabled states), plus `Purchase by serial`: Serial #, Supplier order number (order click still opens `SupplierOrderModal`; Latest/Reserved stay outside the serial copy target), Client order number (order click still opens the sale/repair card; the icon copies the visible number) | `ProductModelModal.tsx` |
| Serial bind modal candidate rows | Supplier order number (order click still opens `SupplierOrderModal`; bind modal stays open; serial toggle is separate). Spec: [WAREHOUSE_FLOW.md §4.3.2](./WAREHOUSE_FLOW.md#432-bind-modal-candidate-row-purchase-price--supplier-order) | `SerialBindModal.tsx` |
| `Clients & suppliers` → Clients / Suppliers | Name, primary phone, and a matched additional phone when shown; each phone keeps an independent copy icon and `tel:` link | `ClientsTable.tsx`, `ClientsSuppliersWorkspace.tsx` |
| Client card header | Blue `tel:` phone | `ClientCardModal.tsx` |
| Client card `Orders` / `Sales` | Order/sale number; Device name on Orders; each Sale product name without `xN`; each `S/N` in the row and in expanded details (trimmed serial, no `S/N:`). Number click opens the card. Serial text opens the read-only product model. The chevron only expands the row | `ClientCardModal.tsx`, `RequestLineItemsContents.tsx` |
| Products & Services → Client devices / Products / Services | Name | `CatalogCopyableName` in `ProductCatalogTables.tsx` |
| Products & Services → **Suppliers** | Name **and** phone (`tel:` stays on the number; icon copies; row click still opens the supplier) | `ProductCatalogTables.tsx` `SuppliersTable` |

Opened-card copy controls and `tel:` links remain available in read-only mode. Client text still opens the client card. Device name and the separate Change action open the existing device editor when editing is allowed; the copy icon is outside those disabled controls. Phones retain their formatted display and use the stored canonical value for the clipboard. Missing values and placeholders (`-`, `—`, `r------`) have no copy icon or phone link. Copying never saves card drafts.

### Dial links in opened repair and sale cards

- Only the phone `tel:` target in `OrderDetailCard` is formatted for dialing via `shared/lib/phoneFormatter.ts` (`formatPhoneForDial`).
- Remove spaces, parentheses, hyphens, and other formatting separators from the dial target.
- A complete Ukrainian number (`+380` or `380` followed by nine digits) becomes the local ten-digit number: `+38 (063) 556-70-90` → `tel:0635567090`. A local number such as `063 556 70 90` also becomes `tel:0635567090`.
- Foreign numbers retain their country code and leading `+` when present: `+48 (123) 456-789` → `tel:+48123456789`. Incomplete Ukrainian prefixes are not shortened.
- Display, clipboard payload, stored client/snapshot values, and native browser/OS handling of the link stay unchanged. The rule also applies in read-only cards.
- Client-card, list, and supplier phone links keep their existing behavior.

### Out of scope

- Product model modal title copy (separate `.product-model-copy-button` control)
- Warehouse Stock `Note`
- Employee phones
- Kanban card phone, total, and master menu
- Opened-card Created date, Master selection, and payment amounts

Domain links: [ORDER_FLOW.md](./ORDER_FLOW.md) · [SALE_FLOW.md](./SALE_FLOW.md) · [SUPPLIER_ORDER_FLOW.md](./SUPPLIER_ORDER_FLOW.md) · [WAREHOUSE_FLOW.md](./WAREHOUSE_FLOW.md) · [CLIENTS_RULES.md](./CLIENTS_RULES.md) · [CATALOG_PRODUCT_CREATE_MODAL_SPEC.md](./CATALOG_PRODUCT_CREATE_MODAL_SPEC.md)

## Breakpoints

From [`responsive.css`](../frontend/src/shared/styles/responsive.css):

| Name | Max width | Notes |
|------|-----------|-------|
| Desktop | > 1024px | Default dashboard grid |
| Tablet | 1024px | Phone shell (drawer + bottom nav); tables stack into labeled cards; Kanban shows two 50% snap columns + sticky navigator (no 86vw peek); weather widget collapsed |
| Mobile | 720px | Stacked toolbars (including Accounting Transactions category + `amountFrom`/`amountTo` quick filter group); create menu instead of two topbar buttons; Accounting tabs scroll/wrap; cashboxes stack; topbar title shrinks; Kanban is one full-width snap column |
| Finance refine | 530px | Extra full-width finance controls / tab padding |
| Phone | 480px | Tighter spacing, full-width controls, smaller finance tabs/title |

## Tier toggle (R / W)

`ProductSalePriceTierToggle` in order/create/sale flows:

- `role="group"` with `aria-pressed` per tier
- Arrow Left/Right switches retail ↔ wholesale when focused in the group
- Stepper step: 1 UAH (`PRICE_STEPPER_STEP`); see [`SALE_FLOW.md`](./SALE_FLOW.md)

## Component catalog (`shared/ui`)

| Component | File |
|-----------|------|
| `Button` | `Button.tsx` |
| `Panel`, `PanelHeader` | `Panel.tsx` |
| `StatusBadge` | `StatusBadge.tsx` |
| `Modal` | `Modal.tsx` (focus trap, Escape, backdrop/Escape close, restore focus; `subtitle`, `headerActions`, `shellClassName`, `headerClassName`) |
| `EmptyState` | `EmptyState.tsx` |
| `LoadingState` | `LoadingState.tsx` |
| `InlineError` | `InlineError.tsx` |
| `TableSkeleton` | `TableSkeleton.tsx` |
| `AccessDeniedPanel` | `AccessDeniedPanel.tsx` |
| `PageHeader` | `PageHeader.tsx` (title / subtitle / actions / toolbar) |
| `ThemeSwitcher` | `ThemeSwitcher.tsx` (light/dark, topbar) |
| `sidebarNavIcons` | `NavIcons.tsx` |
| `PaginationPanel` | `PaginationPanel.tsx` |
| `ProductSalePriceField` | `ProductSalePriceField.tsx` |
| `ProductSalePriceTierToggle` | `ProductSalePriceTierToggle.tsx` |
| `NumberStepper` | `NumberStepper.tsx` |
| `PhonesField` | `PhonesField.tsx` |
| `LanguageSwitcher` | `LanguageSwitcher.tsx` |
| `CopyableValue` | `CopyableValue.tsx` — hover copy icon; see [Hover copy icon](#hover-copy-icon) |

### Feedback states

| Class / component | Role |
|-------------------|------|
| `.empty-state` / `EmptyState` | No data |
| `.loading-state` / `LoadingState` | In-progress copy (`role="status"`) |
| `.inline-error` / `InlineError` | Form/auth errors (`role="alert"`) |
| `.table-skeleton` / `TableSkeleton` | Table loading placeholder |
| `.offline-banner` | Persistent offline strip in page shell |
| `.page-header` | Module header row (F2) |
| `.mobile-bottom-nav` | Phone bottom tabs ≤720px |
| `html[data-ui-density=compact]` | Compact table/toolbar density (Settings → Company → Appearance) |
| `.settings-group` | Card group on Settings tabs (appearance / identity / widget blocks) |
| `.settings-token` | Print-form placeholder chip (`{{company}}`) next to Company fields |
| `.print-text-format-toolbar` / `PrintTextFormatScope` | Print builder B / I / U (Ж / К / П) toolbar above authored text fields |
| `.print-formatted-field` | Full-width print builder text field; Level / Weight / Align wrap below |
| `.print-formatted-textarea` | Builder textarea resizable down and right (`resize: both`), capped at panel width |
| `.print-inline-format` | Class on inline `<strong>` / `<em>` / `<u>` in print HTML (keeps label bold inline) |
| `.settings-variable-catalog` / `.settings-variable-catalog-toggle` | Full-width collapsible **Template variables** section in Heading / Text / Barcode print block editors (`aria-expanded`, `⌃` / `⌄` indicator) |
| `html[data-theme=light\|dark]` | Color theme (`project-goods.ui-theme` in localStorage; topbar ThemeSwitcher) |

## CSS file map

```
shared/styles/
  base.css          # tokens, client badges
  layout.css        # shell, catalog, toast, hover-copy (`.copyable-value`), shared workspace
  forms.css         # buttons, fields, inline errors
  lists.css         # tables, pills
  responsive.css    # breakpoints
  domains/
    sidebar.css
    orders.css
    warehouse.css
    accounting.css
    employees.css
    settings.css         # Settings tabs, groups, print builder chrome, backups, db report
    reports-upgrade.css  # Shared analytics KPIs, filters, bar/SVG trend charts, scenario bar, audit log
    adaptive-tables.css  # card-stack tables, kanban snap, create menu
```

### Upgraded Analytics & Reports Primitives (2026-11-11)

- The Orders `Reports` tab (`OrdersReportsWorkspace`) reuses `AnalyticsSortableTable`, `ScenarioManagerBar`, and `AnalyticsCoverageBanner`, plus the shared `report-excel.ts` workbook helper.
- Component primitives in `widgets/dashboard/ui/common/AnalyticsPrimitives.tsx`: `AnalyticsKpiCard`, `AnalyticsComparisonBadge`, `AnalyticsCoverageBanner`, `AnalyticsSectionCard`, `AnalyticsInteractiveBars`, `AnalyticsTrendChart` (`padLeft = 92` with `overflow: visible` on `.report-trend-svg` and `overflow-y: visible` on `.report-trend-chart-wrap` to prevent clipping formatted currency Y-axis labels), `AnalyticsSortableTable`, and `ScenarioManagerBar`.
- Collapsible `AnalyticsSectionCard`: Controlled API with optional `collapsible`, `isCollapsed`, and `onCollapsedChange`, with support for styling variants (`variant?: 'default' | 'finance'`), `eyebrow?: ReactNode`, and custom `className`. Accessible `h3 > button` header toggle with title text, right-aligned chevron SVG, `aria-expanded`, `aria-controls`, Enter/Space keyboard support, and `:focus-visible` outline. When collapsed, eyebrow, subtitle, header actions, and body are hidden instantly via standard HTML `hidden` without unmounting or layout transitions/animations (`transition: none !important`). Body remains mounted in React DOM with HTML `hidden` attribute (`hidden={isCollapsed}`) so background queries, active filters, and table pagination survive collapse/expand intact. Used for all 34 collapsible analytics cards across the platform: Orders Information (14: Repairs 5, Sales 4, Procurement 5), Warehouse Information (5), Employees Information (2), Accounting Information (5), and Accounting Reports (8). State is persisted per employee in browser `localStorage` under `project-goods.analytics-collapsed-sections.<employeeId>`. Regular non-collapsible cards (e.g. top Reports KPI panels) retain their exact structure without collapse buttons or wrapper overhead.
- Bottom pagination unification: `AnalyticsSortableTable` encapsulates the shared `PaginationPanel` whenever complete pagination props (`page`, `pageSize`, `total`, `onPageChange`, `onPageSizeChange`) are provided and records exist. Legacy `report-pagination-bar` and text-range pagination are removed in favor of the standard rows-per-page selector (`10 | 30 | 50 | 100 | 200`, default 30), total records, and page navigation. Loading, error, and empty states automatically hide pagination.
- All trend charts and interactive breakdown bars use CSS custom properties (`--color-primary`, `--color-success`, `--color-warning`, `--color-danger`, `--accent-cyan`, `--color-line`, `--bg-card`) so light/dark themes adapt automatically.
- Responsive breakpoints in `reports-upgrade.css`: `900px` collapses two-column charts/tables to single column; `720px` stacks filter grids and collapses KPI grid to 2 columns; `480px` stacks KPIs and scenario actions vertically. `.cost-audit-modal` renders in a `document.body` portal (`z-index: 130`) with pinned header/footer and internally scrollable `.cost-audit-items-list`, while `.order-payment-actions` in `orders.css` places `Audit` immediately right of `Accept payment` (`Paid`).

## Reference screenshots

Placeholder guide: [`frontend/screenshots/README.md`](../frontend/screenshots/README.md).
