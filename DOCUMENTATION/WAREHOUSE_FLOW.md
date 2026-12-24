# WAREHOUSE FLOW

## Purpose

This document defines current warehouse requirements for stock balances, receipts, and procurement-linked behavior.

## Navigation

- Warehouse tabs: `Stock balances` (`stock`), `Receipts` (`receipts`), `Transfers` (`transfers`), `Information` (`information`), `Settings` (`settings`).
- URL & new-tab links: Each top-level tab renders as `<a href="/?page=warehouse&warehouseTab=<tab>">` (supporting right-click “Open link in new tab”, middle-click, Ctrl/Cmd+click). Plain left-click switches in-app and pushes history (`pushState`). `warehouseTab` in the URL overrides `localStorage`; invalid values fall back to `stock`. Nested Warehouse Settings sub-tabs stay `<button>`.
- Layout: Warehouse page tabs use `.orders-tab` on the gray `.orders-page` card shell, matching Orders and Catalog. Count badges stay in normal flow inside the folder tab (`.warehouse-tab-badge`). Toolbar and receipts padding align with the 12px card inset.
- Active tab (when `warehouseTab` is absent from URL), search, current page, stock view, and receipts view are restored per browser via `localStorage` (`project-goods.warehouse-filters`). The stored search is the committed toolbar query, not characters still sitting in the input ([Toolbar search](#toolbar-search)). Page size leaves the filter blob and is managed in the device-level `project-goods.page-sizes` map (under key `warehouse`). On first run, if `warehouse` is absent from the device map, `pageSize` is seeded once from `project-goods.warehouse-filters.<employeeId>` or unscoped `project-goods.warehouse-filters` if valid (`10 | 30 | 50 | 100 | 200`); subsequent filter writes omit `pageSize`.
- Related: [ORDER_CARD.md](./ORDER_CARD.md) · [SALE_CARD.md](./SALE_CARD.md) · [SERIAL_NUMBER_SEQUENCE_SPEC.md](./SERIAL_NUMBER_SEQUENCE_SPEC.md) · [PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md) · [ORDER_FLOW.md](./ORDER_FLOW.md) · [SALE_FLOW.md](./SALE_FLOW.md) · [ACCOUNTING.md](./ACCOUNTING.md) · [index](./README.md)

### Toolbar search

The warehouse toolbar search box (`WarehouseToolbar`) is shared by `Stock balances`, `Receipts`, and `Transfers`. `Information` and `Settings` do not show it.

- The input keeps typed text local. Row filtering, the header summary, and pagination use only the committed query, so typing and Backspace do not refilter the table.
- There is no idle/debounce commit. Until Enter, the trailing search button, clear, a search-mode change, or leaving for `Information` / `Settings`, the previous rows, summary, and page stay. There is no searching spinner and the table is not cleared.
- A committed text change opens page 1. Typing back to the text already on screen does not reset the page.
- Enter and the trailing magnifier button commit immediately and open page 1, including when the text is already committed. Paste waits for one of those actions. A barcode scanner that sends Enter commits the same way.
- The magnifier uses the primary accent while the draft is ahead of the committed query, then returns to the idle square-button look after commit.
- The clear control commits an empty query immediately and opens page 1.
- Changing the search mode commits any pending text immediately, applies the new mode, and opens page 1. `Receipts` has no mode dropdown.
- Desktop search group width is capped at 320px; the magnifier sits beside it. On small viewports the cluster is full width and the magnifier stays in the same row.
- `Models` / `Units` and the receipt `Orders` / `Lines` toggle stay immediate. The Filter panel still applies only on Apply. A search change does not clear checked rows.
- `localStorage` stores the committed query. A reload with uncommitted draft text restores the committed query that matches the rows still on screen. Opening `Information` or `Settings` commits any pending text so it is still there on return.
- Match rules are unchanged. Stock rules are in §4.4. Receipt search (`filterReceiptRows`) matches receipt number, product name, supplier name, and status. Transfers reuse the stock filter.
- Commit timing is covered by `WarehouseToolbar.test.tsx`. Stock match rules stay covered by `stock-balance.test.ts`.

### Client order links (Stock balances)

- Column `Client order` renders linked sale/order numbers with a shareable `href` built via `getOrderLink(saleId, kind)`.
- **Left click** opens the order/sale card inside the SPA (`navigateTo` / `pushState`) — no full page reload; browser Back returns to the warehouse view.
- **Middle click / Ctrl+click** opens the deep-link URL in a new tab (full SPA load with `?page=orders&ordersTab=...&saleId=...`).
- Hover on the badge shows a copy icon. Only the icon copies the visible number (`recordNumber`, else `sale.id` first 8 chars). Badge click stays the SPA / new-tab flow. Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon).
- Product model `Purchase by serial` uses this same number, `href`, left-click, and copy icon. See [§4.4](#44-product-model-detail-modal).
- A sale outside the loaded sales list still supplies this number when `POST /sales/stock-links` succeeds. See [Client order and issued stock (2026-11-15)](#client-order-and-issued-stock-2026-11-15).

### Supplier order links (Stock balances)

- Column `Supplier order` renders unit-level provenance badges (`displayNumber`, e.g. `SO-1` or `SO-1-2`).
- **Click** opens `SupplierOrderModal` (item-scoped).
- Hover on the badge shows a copy icon. Only the icon copies the visible `displayNumber`. Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon).

## Stock Balances Requirements

### 1) Column Visibility

- Column visibility menu (gear icon) is available in `Stock balances`.
- `Select` is locked and cannot be hidden.
- `Qty` and `Retail` are removed from the feature and from table layout.
- Active stock columns:

1. `Select`
2. `Name`
3. `Serial #`
4. `Article`
5. `Date`
6. `Purchase`
7. `Warehouse`
8. `Location`
9. `Client order`
10. `Supplier order`
11. `Supplier`
12. `Note`
13. `Action`

### 2) Supplier Column Source of Truth

- `Supplier` in `Stock balances` must show supplier where goods were bought.
- Value priority:

1. supplier name from linked supplier order (`supplierOrdersByProductId[product.id][0].supplierName`)
2. fallback to legacy product field `purchasePlace`
3. fallback `-`

- Search mode `By supplier`, the supplier filter, and the `Supplier` column must use this same priority so the visible value and filtering behavior stay consistent.
- `Models` (group row uses the first unit's label) and `Units` share `renderStockCell`. Clicking the supplier name opens stock unit edit (`onEdit(product)`). Hovering shows a copy icon (`CopyableValue`, omitted when the label is `-`) that copies the full label (`getStockSupplierLabel`) without opening edit; the 148px column width stays unchanged and cell overflow rules keep the icon inside the cell while truncating the name. Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon).

### 2.1) Supplier Order Provenance Is Unit-Level

- `Supplier order` in `Stock balances` is provenance of a конкретная складская единица (`Product` row / serial), not of a product name or catalog model.
- Source of truth for the supplier-order badge/link:

1. `product.supplierOrderId`
2. `product.supplierOrderItemIndex`

- The badge is shown only when both fields point to an existing supplier order and exact supplier-order item.
- Forbidden matching logic:

1. product name equality or similarity
2. article equality
3. `catalogProductId` shared by supplier-order items
4. substring/fuzzy matching between supplier-order item names and stock product names

- If a stock `Product` is absent from `Stock balances` by regular stock visibility rules (for example sold/issued stock), its supplier-order badge is not displayed there.
- If a legacy/historical stock row has no explicit supplier-order provenance fields, `Supplier order` must stay empty; the UI must not backfill or guess automatically.
- Take-on-charge must persist `supplierOrderId` and `supplierOrderItemIndex` on every created serialized `Product` row.

### 3) Product Warehouse Mapping Priority

- Stock display mapping priority:

1. `product.warehouseId` + `product.locationId`
2. fallback by `purchasePlace` (warehouse name match)
3. fallback to first configured warehouse/location

### 4) Return/Unbind Rule

- When product is unlinked from order and returned to stock, it must return to original warehouse/location.
- Source of truth: stored product warehouse metadata, not transient modal selection.

### 4.1) Issued Sale Visibility Rule & Stock Status Chips (2026-11-26)

- `Stock balances` and `Transfers` share `POST /sales/stock-links` gating (`useStockOrderLinksQuery`):
  - Cold hold: until `POST /sales/stock-links` settles on first load, `Stock balances` paints no rows and no units/models/value totals (a short `Checking stock...` line stands in for the summary, and pagination is withheld). `Transfers` similarly withholds rows and the movable-rows summary until links settle. A real empty result still shows zeros and the empty list. The search field remains editable immediately during the cold hold; restored text is the committed query.
  - Failure fallback: a pending stock-links response is not treated as an empty link list; on request failure, the first paint uses the loaded `sales` list.
  - Refetch gating: a refetch keeps the last proven frame. Units not in that proven frame stay out until the new links settle, then swap atomically. Typing does not restart the wait.
- `Product.quantity` is not rewritten when a unit is issued. Only units with `quantity > 0` appear in `Stock balances` (including `All` and `Sold`; `quantity = 0` history is outside this screen).
- `Stock balances` status chips (`StatusFilterButtons` under the toolbar, hidden while the Filter panel is open) and the matching single-list status checkboxes in the Filter panel:
  - Options: `All`, `Free`, `In order`, `Sold`, `Issued repair`.
  - Default, first visit, and Filter `Clear` select only `Free` and `In order` (the on-hand set). Filter badge is quiet (`0`) only for `Free` + `In order`; an empty set or any other departure counts `1`.
  - Exact mapping (`matchesStockStatusChips` in `stock-balance.ts`):
    - `Free`: no order/sale binding.
    - `Sold`: sale `issued` (handoff binding).
    - `Issued repair`: repair `issued` or `issuedWithoutRepair` (handoff binding).
    - `In order`: sale `new`, `reserved`, `paid`, `returned`, `away`, and every repair status except `issued`, `issuedWithoutRepair`, `clientRejected`, and `notPickedUp`.
    - `All`: every unit with `quantity > 0`, including `clientRejected` and `notPickedUp`. Selecting the four individual chips by hand does not turn `All` on and does not show `clientRejected` or `notPickedUp`. A second click on `All` clears every chip (`[]`) and yields zero rows.
  - Multi-binding rule: a handoff binding (`Sold` or `Issued repair`) hides the row even when another binding matches a selected chip, until the matching handoff chip (`Sold` or `Issued repair`) or `All` is on. Two ordinary statuses show the row if either matches.
  - Both toolbar chips and Filter panel status checkboxes apply immediately and open page 1. Other Filter panel fields still apply on `Apply`.
  - Persistence: live `stockStatuses` persist per employee in `localStorage` (`project-goods.warehouse-filters.<employeeId>`) and in saved warehouse presets (`SavedFilter`). A preset without `stockStatuses` opens as `Free` and `In order`; applying a preset replaces the live set.
- `Transfers` always uses the on-hand set (`Free` + `In order`) and ignores stock status chips. Checking a sold/issued row allows serial label printing from `Stock balances`, never enters a transfer (row/group `Transfer` action is withheld for non-movable units, and batch resolution ignores them), and changing chips does not clear checks.
- Matching is resolved only by strict linkage identifiers:

1. `productId` (from `sale.product.id` or `sale.lineItems[].productId`)
2. `serial` (from `sale.product.serialNumber` or `sale.lineItems[].serialNumbers[]`)

- After customer return flow is completed (refund + stock receive), sale status becomes `returned` (`In order`) and product appears in the on-hand set again by regular stock rules.

### 4.2) Free vs Linked Stock Display

- `Stock balances` must clearly separate free stock units from linked/issued units by strict linkage rules (`productId` or `serial`), not by product name/article similarity.
- Status chip classes for units with `quantity > 0`:
  - `Free`: not matched to any sale or repair order by strict linkage (`productId` or `serial`).
  - `In order`: matched to a non-handoff sale (`new`, `reserved`, `paid`, `returned`, `away`) or open repair (all repair statuses except `issued`, `issuedWithoutRepair`, `clientRejected`, `notPickedUp`).
  - `Sold`: matched to a sale with status `issued` (handoff binding). Hidden under the default `Free` + `In order` chips (and on `Transfers` / card `Purchase by serial`) until `Sold` or `All` is selected.
  - `Issued repair`: matched to a repair with status `issued` or `issuedWithoutRepair` (handoff binding). Hidden under the default `Free` + `In order` chips until `Issued repair` or `All` is selected.
  - `All`: every unit with `quantity > 0`, including `clientRejected` and `notPickedUp` repairs.
- When a sold unit completes the customer return flow (refund + stock receive), sale status becomes `returned` (`In order`) and it appears in the default on-hand set again.
- Order/Sale records without assigned serial must not auto-link to all goods with same name/article in stock list.
- Stock balance filtering logic is kept in a pure frontend helper (`src/widgets/dashboard/model/stock-balance.ts`) and must remain covered by unit tests for strict product/serial matching, status-chip classification, warehouse fallback, and supplier fallback.

### 4.4) Stock Balance Working Register UI

- `Stock balances` is a compact operational register for finding and opening a stock unit quickly.
- Header summary on this tab: `{units} units · {models} models · {purchase value}`.
- Toolbar requirements:

1. `Models` / `Units` view toggle (default `Models`; persisted per browser)
2. show the number of active applied filters on the `Filter` button
3. gear menu for column visibility (`Select` locked)
4. search mode select + search field; placeholder matches the active search mode. `By serial #` / `By article` stay exact for single-token scans (for example `S000102`). If the same query used on Receipts/Sales is a product name (spaces or non-ASCII letters), stock search also matches name + article + serial + note so remaining units are not hidden as empty stock. Name mode matches name, article, and note only. Warehouse and supplier modes match only that field. Commit timing for this field is [Toolbar search](#toolbar-search).
5. bulk serial print and clear-selection controls appear only when at least one row is selected

- Table requirements:

1. header stays sticky while scrolling the stock table
2. `Select` and `Name` stay sticky on horizontal scroll (`Name` sits immediately after `Select`); cell backgrounds are opaque across the border box (`background-clip: border-box`) so scrolled cells do not bleed through borders. That includes hover and a checked row. In dark theme the row wash (`--bg-soft-primary`) is translucent, so pinned cells paint it over `--bg-card` (odd) or `--bg-zebra` (even). Light theme uses the same rules; the wash token is already opaque.
3. `Name` is resizable from the header handle; width adjusts the `<colgroup>` track and is stored on this device only (see 4.4.2)
4. rows use compact spacing for dense scanning; truncated cells show a hover tooltip
5. `Warehouse` and `Location` are displayed as readable badges; warehouse badge uses the service-center color when set
6. `Client order` and `Supplier order` links are displayed as compact badges. Hover shows a copy icon; only the icon copies the visible number. Badge click still opens the sale/order card or supplier-order modal.
7. `Supplier` keeps its 148px column width, truncates overflowing names with ellipsis, opens unit edit on name click, and reveals a hover copy icon (`CopyableValue`, omitted for `-`) inside the cell that copies the full supplier label (`getStockSupplierLabel`) without opening edit
8. `Note` is a compact single-line column; long text is truncated with ellipsis and exposes the full note in the native hover tooltip
9. `Action` is a kebab menu (`⋮`) with `Transfer` (when a transfer handler is provided) and `Delete`:
   - rendered for unit rows, and on multi-unit group rows in `Models` view whenever at least one unit of that group is checked
   - rendered via a `document.body` portal (`createPortal`) with `position: fixed` so the menu is never clipped by table cell `overflow: hidden` or `.catalog-table-wrap` horizontal scrolling
   - uses fixed coordinates from trigger `getBoundingClientRect()`, right-aligned to the trigger button
   - smart vertical placement: opens below the button by default; flips above when remaining viewport space below is insufficient (`< 90px`) and there is enough room above
   - dismiss behavior: closes on outside click (`pointerdown`), `Escape` key, window scroll/resize, or when an action is selected
   - cell style `.warehouse-stock-cell-action` keeps `overflow: visible`
10. empty state must explicitly suggest adjusting search or filters

### 4.4.1) Stock View Modes (`Models` / `Units`)

- `Units` lists one row per in-stock `Product` (serial-level). Mass actions exist only on the `Models` group row; `Units` view is unchanged. Checks survive switching between `Models` and `Units`.
- `Models` groups filtered units by normalized `name` + `article` (`groupStockProductsByModel`).
- A single-unit model renders as a normal unit row (no expand control) and keeps its unit kebab menu.
- A multi-unit model collapses serials by default:
  1. parent row shows the model name, a quantity badge (`N pcs`), and empty `Serial #`
  2. expand control on the name cell reveals child serial rows
  3. parent checkbox indicates group selection:
     - checked when all visible units in the group are selected
     - indeterminate (via DOM `indeterminate` property) when some but not all visible units are selected
     - click when not all are selected selects the rest (`toggleGroupSelection`)
     - click when all are selected clears that group
  4. parent row renders an Action cell (`⋮`) only while at least one unit in that group is checked, collapsed or expanded. No checks in the group means no group `⋮`.
  5. multiple groups can be checked simultaneously; each group row displays its own `⋮` acting strictly on that group's checked units.
  6. child-row `⋮` continues to act only on that one unit, even when siblings are checked.
- Group Delete behavior:
  1. stays on `Stock balances` without navigating away; does not trigger N browser confirms.
  2. units with sales history in `salesByProductId` cannot be deleted.
  3. if every checked unit is blocked by sales history: no confirm dialog, nothing deleted, an error toast lists those serials, and checks stay.
  4. otherwise one in-app confirm dialog displays model name, count to delete, up to 10 serials in group-row order (plus "and N more" when longer), and any blocked serials with the sales-history reason.
  5. on confirm, deletes deletable units via looped mutations without `window.confirm`. Deleted units are unchecked; failed units remain checked and are named. Single-unit delete retains today's browser confirm.
- Pagination in `Models` counts model groups, not individual serials; `Units` counts product rows.
- Page size and current page for this tab are restored per browser with the other warehouse workspace keys.

### 4.4.2) Name Column Width (Device-Local)

- Only the `Name` column is operator-resizable (header `separator` handle).
- Resizing Name changes the column track. The next column starts at the Name edge and never paints over it. Name text that does not fit is ellipsized.
- Column track layout: `StockTable` renders an explicit `<colgroup>` for visible columns (`<col className="warehouse-stock-col-{columnKey}">`). `name` uses `nameColumnWidth`; all other columns use their preset widths in `warehouseStockColumnWidths`.
- Sticky positioning: `Select` (`left: 0`) and `Name` (`left: 44px`) remain pinned horizontally. Opaque background is painted to the border box (`background-clip: border-box`) across header, zebra, child, hover, and selected states so neighboring scrolled cells never bleed through cell borders. Dark theme `--bg-soft-primary` is translucent, so hover and checked pinned cells composite that wash over the row surface (`--bg-card` or `--bg-zebra`) instead of using the wash alone.
- Name cell contents: `.warehouse-name-with-qty > .copyable-value` is clipped with `overflow: hidden; max-width: 100%`. Overflowing text ends in an ellipsis (`.warehouse-cell-truncate`), and the copy icon stays inside the cell. Full name remains accessible via `TruncatedTextTooltip` portal.
- Width is applied as CSS variable `--warehouse-name-col-width` on `.warehouse-stock-table`.
- Clamp: `180px` … `720px`; default `320px`.
- Table `min-width` is `max(100%, sum of visible column widths)` so `Supplier order` / `Supplier` do not collapse when `Name` grows.
- Persistence:
  1. key `project-goods.warehouse-stock-name-width` in **this browser's** `localStorage`
  2. not synced to the employee account, server, or other devices
  3. invalid/missing values fall back to `320px`
  4. restore happens when `StockTable` mounts (tab switch and full reload)

### 4.3) Serial Binding In Sale Card: Strict Product Match Only

- In `Sale card -> Bind serial numbers`, available serials must be loaded only for the exact product in line item.
- The serial bind modal warehouse dropdown filters both the visible serial list and `Auto-select oldest`; the auto-select action must never pick serials from another warehouse.
- Warehouse filter for serial pickers (`SerialBindModal`, `RapidSaleModal`) is resolved by `src/widgets/dashboard/model/warehouse-serial-filter.ts` with the same priority as stock mapping:

1. if `product.warehouseId` is set, match only by strict `product.warehouseId === selectedWarehouseId`
2. if `product.warehouseId` is missing (legacy row), allow fallback by normalized `purchasePlace === warehouse.name`

- After `Transfer`, `product.warehouseId` becomes the only warehouse source for that stock unit; stale `purchasePlace` from the original receipt must not make the serial appear in the old warehouse dropdown.
- `Auto-select oldest` chooses the oldest in-stock serials by `purchaseDate` (fallback `createdAt`) inside the currently selected warehouse only, up to the line-item quantity.
- Source of truth for candidate list:

1. `lineItem.productId` strict equality with `product.id`
2. if `lineItem.productId` is missing (legacy data), allow only exact normalized product name equality (no partial match)

- Forbidden matching logic:

1. `includes` / substring checks between product names
2. fuzzy matching that can mix similar models (example: `Аеромиша G10S` and `Аеромиша G10S Pro`)

- Result requirement:

1. operator must never see serials from another product model in the same bind modal
2. serial picker must remain deterministic and model-safe even when names are similar

### 4.3.0) Bind Modal Occupancy (Opened Repair and Sale Cards)

- Binding a serial to an order/sale does **not** drop `freeQuantity` until stock-committed status (`paid`/`issued` for sales; `issued`/`issuedWithoutRepair` for repairs). Status `away` is not stock-committed. Occupancy is a sale-domain rule, not a stock-quantity rule.
- Operator must never see a serial that is already bound to another order/sale, or to another product line on the opened card. `Auto-select oldest` must never pick those serials.
- Occupancy source of truth is Mongo via `GET /sales/occupied-serials` (`findOccupiedSerialNumbers` in `backend/src/domain/sale/validators.ts`). Do **not** infer occupancy from the dashboard `GET /sales?limit=500` list.
- Filter rules for `SerialBindModal` candidates (`OrderDetailLineItemsPanel` + `filterBindableSerialProducts`):

1. keep in-stock units for the exact product (`isActive`, has serial, `freeQuantity > 0`, match from 4.3)
2. hide serials bound on any other sale (`lineItems.kind = product` + `serialNumbers`)
3. hide serials bound on other product lines of the opened card (`items`, not the stale list row)
4. keep serials already bound on the **current** editing line so `[x]` / unbind still works
5. `Auto-select oldest` consumes only this filtered list

- Workspace save still rejects occupied serials with the same helper (`assertSerialNumbersNotBoundToOtherSales`).
- Rapid Sale draft occupancy stays in-memory; see [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md#rapid-sale-serial-dedup-rule).

### 4.3.1) Serialized Sale Line Item Invariant

- Warehouse receipt creates one stock `Product` row per serialized unit; sale/order cards must preserve that unit-level identity.
- For serialized stock sales, persisted sale line items are atomic:

1. `lineItems[].kind = product`
2. `lineItems[].productId` points to the exact stock `Product`
3. `lineItems[].quantity = 1`
4. `lineItems[].serialNumbers` contains exactly one serial
5. that serial must equal the referenced stock `Product.serialNumber`

- A sale of two serialized units must be stored as two product line items, even when both units have the same product name/model.
- A product line item with a bound serial must not allow direct quantity increase.
- Binding multiple serials to a legacy product row must split that row into one atomic serialized row per selected serial.
- Backend workspace validation must enforce the same invariant before stock deltas are calculated.

### 4.3.2) Bind Modal Candidate Row (Purchase Price + Supplier Order)

Canonical UI for `Serials x/y` → `SerialBindModal` on **opened sale and repair cards**. Rapid Sale’s serial picker is out of scope.

- After warehouse + occupancy filtering (§4.3 / §4.3.0), each visible candidate row shows four fields:
  1. **Serial #** — `[ ]` / `[x]` toggle. Click serial, purchase price, or receipt datetime still selects/deselects.
  2. **Purchase price** — that stock unit’s `Product.price`, formatted with `formatCurrency` (read-only).
  3. **Receipt datetime** — `purchaseDate` (fallback `createdAt`) via `formatDateTime`. Keep time; do not switch to the product-model date-only cell.
  4. **Supplier order** — unit provenance, same as §2.1 / §4.4: `product.supplierOrderId` + `product.supplierOrderItemIndex` resolved with `buildSupplierOrdersByProductId` to `displayNumber` (`SO-1`, or `SO-1-2` on multi-item orders). Missing / unmatched provenance shows `—` (no copy icon, not clickable).
- Desktop column header uses `catalog.productModel` labels: `Serial #`, `Purchase price`, `Receipt date`, `Supplier order`.
- Hover on the supplier-order number shows a copy icon; only the icon copies the visible number. Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon).
- Click the number calls `onOpenSupplierOrder(supplierOrderId, itemIndex)` and opens the **existing** item-scoped `SupplierOrderModal` (same path as product-model / Stock balances). The bind modal **stays open** underneath.
- Copy icon and supplier-order click must not toggle serial selection (`stopPropagation` on that cell).
- Footer **Order** is a different path: it still **closes** the bind modal first, then opens a _new_ supplier-order create modal. Spec: [ORDER_FLOW.md — Serials Modal → Supplier Order](./ORDER_FLOW.md#sales-card-serials-modal---supplier-order-2026-05-20).
- This modal does **not** show Latest/Reserved badges, serial copy icons, or print checkboxes (those stay on product-model §4.4).
- Wiring: `SerialBindModal` receives `supplierOrders` + `onOpenSupplierOrder` from `OrderDetailLineItemsPanel` (same callback the product-model modal uses).
- Tests: `SerialBindModal.test.tsx` (price, empty `—`, copy without select, click without select); `OrderDetailCard.test.tsx` (number click opens existing supplier-order modal; bind dialog remains).
- Height and scrolling rules (`.serial-bind-modal`):
  1. Available-serial list height is sized to its content, capped at 220px including the title line. One serial stays one row. The list scrolls inside itself when content exceeds 220px.
  2. The parent modal body (`.catalog-edit-body`) is a column flex (`min-height: 0; overflow-y: auto`) and does not shrink the list below content size (`flex: 0 0 auto`). On a short screen, the modal body scrolls.
  3. Dialog layout uses a three-row grid (`grid-template-rows: auto minmax(0, 1fr) auto`). The dialog header and the Order / Cancel / Save footer stay on screen outside the body scroller.
  4. Wheel and touch over the available-serial list never scroll the modal body (`overscroll-behavior: contain`), including when the list does not overflow and when it is already at an end.
  5. Short-screen floor guarantee: at least the title line plus two full serial rows, or two stacked candidate cards under 640px (where titles are hidden and add no height). If two cards are taller than 220px, the 220px cap wins.

### 4.4) Product Model Detail Modal

- In `Warehouse -> Stock balances`, clicking `Name`, `Serial #`, `Article`, or `Note` opens the shared product model modal for the row's exact product name.
- Hover on `Name`, `Serial #`, `Article`, `Client order`, `Supplier order`, and `Supplier` shows a copy icon. Only the icon copies; name/serial/article clicks still open the model/serial card, order badges still open the sale/order or supplier-order modal, and supplier click still opens unit edit (`-` placeholder has no copy icon). `Note` has no copy icon. Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon).
- In `MAIN INFORMATION`, hovering or focusing anywhere on the `Article` field row (label or input) reveals a copy icon on the `Article` label that copies the trimmed current draft (including unsaved edits, and in read-only/disabled states when non-empty). Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon).
- `Note` click opens the same modal so the operator can view or edit the full note in `MAIN INFORMATION -> Note`.
- The modal aggregates only `Product` rows whose normalized name exactly equals the opened name (trim + lowercase); similar names such as `Mi Box S Gen 3` and `Mi Box S Gen 3 Pro` must stay separate.
- The modal shows:

1. read-only model name
2. shared editable `article` and `note`
3. retail price from `salePriceOptions[0]`
4. wholesale price from `salePriceOptions[1]`
5. purchase prices in `PRICES` (**read-only**, per serialized stock unit):
   - section title `Purchase by serial` lists every **active in-stock** matching row as `Serial # | Purchase | Receipt date | Supplier order | Client order`
   - active row rule matches `Stock balances` when opened from `Stock balances` (using the active stock chip selection); when opened from a sale or repair card (or other non-stock views), it ignores chips and keeps the default issued-hiding rule (`quantity > 0` and not linked to an `issued` sale/repair)
   - link and status data for this table and for `Stock balances` comes from `POST /sales/stock-links` (status included). A binding outside the loaded sales list hides an issued unit under the default `Free` + `In order` chips and on sale/repair cards, and surfaces it when `Sold`, `Issued repair`, or `All` is selected in `Stock balances`. `Product.quantity` is not rewritten. On first-paint failure, the loaded sales list remains the fallback; on `Stock balances` refetch failure, the last proven frame stays and unverified units stay out.
   - `Client order` shows every bound sale/order number for that active unit, including the opened card. The visible number is `recordNumber`, otherwise the sale id's first 8 characters. Left click opens that card through `getOrderLink` / `onOpenSaleCard` (same route as Stock balances). The hover copy icon copies only the visible number. Several bindings render as separate badges. An empty cell is `—`
   - each row uses that unit's own `Product.price` and `purchaseDate` (fallback `createdAt`) from take-on-charge
   - `Supplier order` is unit-level provenance (same as §2.1): `product.supplierOrderId` + `product.supplierOrderItemIndex` resolved to `displayNumber` (`SO-1`, or `SO-1-2` on multi-item orders). Missing / unmatched provenance shows `—`
   - click the supplier-order number to open the existing `SupplierOrderModal` (item-scoped, same as Stock balances). The product-model modal stays open underneath
   - hover on the serial number shows a copy icon; only the icon copies the visible serial. Empty / whitespace serials have no icon. `Latest` / `Reserved` badges stay outside the copy target. Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon)
   - hover on the supplier-order number shows a copy icon; only the icon copies the visible number. Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon)
   - rows are sorted by receipt date descending, then serial number
   - compact scrollable table (`max-height: 220px`, dense cell padding). The header row stays sticky at the top of that scroller (`border-collapse: separate` so the pin works). Below 720px the table `min-width` is 36rem and scrolls inside the same wrap, so the new column stays readable
   - the separate `Selected serial purchase` block is unchanged and does not show `Client order`
   - header summary `Latest batch: <price> · <date>` uses the newest receipt batch among **on-hand units** (`Free` + `In order`), including when `Sold`, `Issued repair`, or `All` also lists sold or issued-repair rows (and omits `Latest batch` when no on-hand unit remains; on a sale or repair card, issued units stay hidden so the header and rows match)
   - badge `Latest` marks only on-hand rows that belong to that newest on-hand batch (same receipt date + purchase price); sold and issued-repair rows never get it, including when a sibling of the same date and price is still on hand
   - badge `Reserved` (red) marks an active row already bound on another sale/order
   - `Reserved` uses the same stock-link rows: a non-issued binding whose sale id is not the opened card. Issued bindings are not badged `Reserved` (even when visible under `Sold`, `Issued repair`, or `All`). In-memory `sales` is only a fallback when `POST /sales/stock-links` fails. `GET /sales/occupied-serials` remains the bind-modal source (§4.3.0), not this table
   - from an opened repair/sale card, `excludeSaleId` is the opened card so serials bound only on **that** card are not `Reserved`
   - warehouse (no current sale) treats any occupancy hit as reserved
   - `Latest` and `Reserved` can appear on the same row; reserved row background wins over latest
   - print/select in this table stays enabled for reserved rows
   - when a serialized unit is sold/issued, its row disappears from this table under the default `Free` + `In order` chips (and on card/non-stock views) after products/sales data refresh; when opened from `Stock balances` with `Sold`, `Issued repair`, or `All` selected, units with `quantity > 0` remain listed
   - when the last serial from a purchase batch is sold: under `Free` + `In order`, and on a sale or repair card, that batch leaves the table and `Latest` moves to the next on-hand batch; under `Sold`, `Issued repair`, or `All`, those rows stay listed, `Latest` still moves to the next on-hand batch (or disappears if no on-hand unit remains), and the sold rows have no badge
   - when modal is opened from a stock serial click, that serial's row is visually highlighted
   - model save never changes any `Product.price`
6. total/free/reserved stock grouped by warehouse/location using configured warehouse metadata

- Clicking the `Product model` label, model title, or copy icon near the title copies the exact product name to clipboard and shows a short copied tooltip.
- Modal content is grouped as an accordion:

1. `MAIN INFORMATION`
2. `PRICES`
3. `STOCK SUMMARY`

- Default accordion state: only `PRICES` is expanded; all other groups are collapsed.
- Saving the modal updates all and only matching `Product` stock rows.
- Model save payload updates only `article`, `note`, `salePriceOptions[0]` (retail), and `salePriceOptions[1]` (wholesale); `Product.price` (purchase price) is never changed through this modal.
- Saving does not update `CatalogProduct` and does not create stock rows.
- If no matching stock rows exist, balances are shown as zero and stock-backed fields cannot be saved.

#### Selected serial from create-order history (2026-11-14)

- Create-order history reuses `ProductModelModal` read-only, passing an optional `selectedSerial` context (`serialNumber`, resolved `Product` or `null`). Existing callers can omit it. The modal also accepts optional `usePortal` for display above the create form.
- The separate `Selected serial purchase` section shows the exact selected serial, its own purchase price, receipt date (`purchaseDate`, fallback `createdAt`), and supplier-order provenance using the existing unit-level resolver. The unit is resolved by normalized serial across all product records, including sold/zero-quantity units.
- This section remains visible when no active stock rows exist. A missing product record shows an explicit purchase-information-unavailable message. Missing supplier provenance displays `—`; supplier-order loading retains existing permissions.
- Selected historical units never enter the active-stock purchase table, latest-batch calculation, reservation badges, printable selections, or stock totals merely because they were selected. Existing stock filtering remains the source of truth.
- Closing the modal (including Escape) returns to the expanded history and preserves the new-order draft. No product, order, or stock data is modified by this read-only history path.
- At mobile widths, the product-model header stacks its subtitle above the title and limits the visible name to three lines, leaving the purchase details scrollable. The existing copy-name action retains the complete name.

#### Client order and issued stock (2026-11-15)

An issued sale outside the loaded window left `Product.quantity` at 1. `Purchase by serial` then kept the serial, and `GET /sales/occupied-serials` only painted `Reserved` because that response has no status and no record number.

- `POST /sales/stock-links` returns one row per product and sale: `productId`, `serialNumber`, `saleId`, `recordNumber`, `kind`, `status`. Contract: [API.md](./API.md). The read set matches `GET /sales`. `finance.view` alone is not enough.
- Linkage is `sale.product` id, a product line `productId` when the product serial agrees, and product-line `serialNumbers`. Service lines are ignored. The repair device field `sale.serialNumber` is not a stock link.
- The product-model table and `Stock balances` merge those links with the loaded sales. A sale already in memory stays that object. Issued status from either source hides the unit under the default `Free` + `In order` chips and on card/non-stock views; `Sold`, `Issued repair`, and `All` reveal matching units with `quantity > 0`. `Product.quantity` is not rewritten.
- A `returned` sale that still carries the serial stays visible, shows its number, and is `Reserved` when that sale is not the opened card. `paid`, `reserved`, and `new` do not hide stock.
- `Client order` on an active row lists every bound number, including the opened card, in record-number order. The label is `recordNumber`, otherwise the first 8 characters of the sale id. An empty cell is `—` and has no copy icon. Open and copy match [Client order links](#client-order-links-stock-balances). A binding only on the opened card is still not `Reserved`.
- The `Purchase by serial` header stays pinned inside the 220px scroller (`border-collapse: separate`). Below 720px the table `min-width` is 36rem and that same wrap scrolls horizontally.
- `Selected serial purchase` is unchanged and does not show `Client order`.
- `GET /sales/occupied-serials` stays the bind-modal occupancy source ([§4.3.0](#430-bind-modal-occupancy-opened-repair-and-sale-cards)). The product-model table does not call it.
- On `Stock balances`, `Client order` stays off until the operator enables it in the column menu. Issued units stay hidden under the default `Free` + `In order` chips either way. The `POST /sales/stock-links` request runs while `Stock balances` or `Transfers` is open, and only for units with `quantity > 0`. Warehouse Information keeps the loaded sales list.
- If the request fails on first load, both surfaces fall back to the loaded sales list; on `Stock balances` / `Transfers` refetch failure, the last proven frame stays and unverified units stay out.

### 4.5) Serial Label Printing (Stock Balances)

Warehouse serial labels use the dedicated print form **`Product barcode`** (`formId: warehouse-barcode`). It is separate from the order label form **`Barcode`** (`formId: barcode`). Template rules: [PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md#product-barcode-warehouse-stock-label).

#### Entry Points

1. **Bulk print from toolbar** — `Stock balances` tab, printer icon in the warehouse toolbar.
2. **Single print from product model modal** — click `Serial #` in the stock table to open the modal with a print action for that exact stock row.
3. **Optional print after take-on-charge** — `SupplierOrderModal` checkbox `Print serial numbers after receipt` (uses the same print pipeline) in the warehouse receipt, on `Orders -> Supplier orders` → `Receive to stock`, and in the order card related supplier order.
4. **Product model card** — from the warehouse stock table and from order line items.
5. **Serial history** — product model modal from the client card history or the create-order side panel (`HistorySerialModal`, forms from `useSettingsQuery`).
6. **Profit report** — product model modal from `Accounting -> Reports` (`printForms` is an optional prop there; without it printing is blocked, never a built-in fallback).

All entry points use the same saved `Product barcode` form; full table of print points and form sources: [PRINT_FORMS_SPEC.md → Saved Forms Only](./PRINT_FORMS_SPEC.md#saved-forms-only-2026-11-24). Auto serials (`S000…`) and manual serials are printed identically.

Take-on-charge stocks and prints **saved** order lines only. If the modal has unsaved item changes, the operator must **Save** first; the UI blocks take-on-charge with `saveBeforeTakeOnCharge`.

Print HTML keeps barcode `<svg data-barcode-value>` placeholders through `sanitizePrintHtml` (HTML + SVG profile) so JsBarcode can fill CODE128 on each label.

#### Selection Rules (Bulk Print)

1. Operator selects stock rows with the `Select` checkbox. Selection persists across pagination and filters until cleared.
2. Only rows with a non-empty trimmed `serialNumber` are printable.
3. Toolbar printer button is enabled only when `selectedSerialCount > 0`.
4. Toolbar tooltip shows the printable count, for example `Print selected: 30`.
5. Rows without a serial number may stay selected for other actions, but are excluded from the print payload.

#### Data Mapping

Each printed label is built from one stock `Product` row:

| Template variable               | Source                                                       |
| ------------------------------- | ------------------------------------------------------------ |
| `{{barcode}}` / `{{labelCode}}` | `product.serialNumber` (CODE128 value and visible code line) |
| `{{labelTitle}}`                | `product.name`                                               |
| `{{labelContact}}`              | `product.article` (empty string when absent); not in the default layout |

#### Print Form And Settings Source

1. Every entry point receives the saved forms merged with local overrides (`applyPrintFormLocalOverrides` per employee). `DashboardPage` builds `labelPrintForms` only from loaded settings and passes them to `WarehousePanel`, `SupplierOrdersWorkspace`, `OrdersWorkspace` (order card) and `AccountingPanel` (profit report). `HistorySerialModal` reads the same settings query cache.
2. Warehouse printing resolves the active form by `warehouse-barcode`. `SupplierOrderModal` and `ProductModelModal` require `printForms: PrintForm[] | null`; there is no built-in default and no fallback to the unsaved builder state.
3. Settings not loaded (`null`): printing is blocked, no print window opens (`printWarehouseSerialLabels` → `'settings-loading'`), the operator sees i18n key `warehouse.print.settingsLoading` — uk `Зачекайте, налаштування завантажуються`, en `Please wait, settings are loading`.
4. Print after receipt with settings not loaded: the stock **is still received**, the receipt modal closes, the message arrives via `onError`; reprint the labels from `Stock balances`.
5. The built-in `warehouse-barcode` is block based (barcode, `{{labelCode}}`, `{{labelTitle}}`) without `{{labelContact}}`. A saved legacy HTML form migrates to blocks only when it exactly matches the old built-in template; edited HTML is kept.
6. On first load after rollout, if `warehouse-barcode` is missing in stored settings, the frontend creates it by copying layout settings from the current `barcode` form (margins, label size, orientation, layout blocks, active flag).
7. Operators tune warehouse labels in `Settings -> Print -> Product barcode` without changing order labels.

#### Single vs Multi Print Behavior

| Scenario            | Items | Print mode      | Result                                      |
| ------------------- | ----- | --------------- | ------------------------------------------- |
| Product model modal | 1     | single-label    | one physical label page                     |
| Toolbar bulk print  | 1     | single-label    | one physical label page                     |
| Toolbar bulk print  | 2+    | **batch-label** | one physical label page per selected serial |

Multi-print rules:

1. Frontend generates one `<section class="print-form print-form-label">` per printable item.
2. When `items.length > 1`, print HTML uses batch classes `print-html-label-batch` / `print-body-label-batch`.
3. In batch mode, `html/body` are allowed to grow vertically; each label section keeps the configured physical size and receives `page-break-after: always`.
4. Single-label mode keeps the existing one-label container (`overflow: hidden` on `html/body`) for order-like preview behavior.
5. `@page` size for every label page comes from the oriented `warehouse-barcode` label preset (default `40 x 25 mm`, landscape).

Implementation references:

- selection and toolbar action: `src/widgets/dashboard/ui/warehouse/WarehousePanel.tsx`, `WarehouseToolbar.tsx`
- print pipeline: `src/widgets/dashboard/ui/orders/workspace/orders-workspace-shared.ts` (`printWarehouseSerialLabels`)
- batch CSS: `src/entities/settings/model/printForms.ts` (`printLabelDocumentStyles`)

#### Operator Expectations

1. Selecting 30 rows with serial numbers must produce 30 label pages in the browser print preview.
2. Each page must scan the correct serial; barcode value equals the stock row serial, not article or product id.
3. Changing `Product barcode` size/orientation/margins in Settings must affect the next warehouse print without redeploy.
4. Labels printed after take-on-charge (`Supplier orders`, order card), from the order card product model and from serial history use the same saved `warehouse-barcode` form as the warehouse. Auto serials (`S000…`) and manual serials print identically.
5. The `Text` block with `{{labelTitle}}` applies its Level / Weight / Size / Align. Long titles shrink down to 6 px, then end with an ellipsis (`print-fit-ellipsis`); the same auto-fit applies to all label forms.
6. Without loaded settings nothing is printed; receipt still completes and labels are reprinted from `Stock balances`.

#### Regression Tests

- `orders-workspace-shared.test.tsx`: batch HTML classes and one `print-form-label` section per item.
- `printForms.test.ts`: `warehouse-barcode` migration copies settings from `barcode` (without `{{labelContact}}`); the built-in form is block based; untouched legacy HTML migrates to blocks, edited HTML stays; title weight/size classes reach the label.
- `printLabelFit.test.ts`: normal-size label paragraphs shrink to fit, then get `print-fit-ellipsis` at 6 px.
- `orders-workspace-shared.test.tsx`: `printWarehouseSerialLabels(..., null)` returns `settings-loading` and opens no window; an `S000…` label carries the configured title classes and no article.
- `SupplierOrderModal.test.tsx`, `SupplierOrdersWorkspace.test.tsx`, `OrderDetailCard.test.tsx`: print after receipt uses the passed saved forms; `null` reports `settings-loading`.
- `ProductModelModal.test.tsx`: single-item print calls `printWarehouseSerialLabels` with one payload row; reserved serials show the red `Reserved` badge from occupancy API and from in-memory sales fallback.
- `product-model.test.ts`: `getReservedProductIdsOnOtherSales` skips the current sale and issued sales; `getReservedProductIdsFromOccupiedSerials` maps occupied serials; serial purchase rows carry `isReserved`.

## Receipts Requirements

### 5) Receipts Source

- `Warehouse -> Receipts` is projected from supplier orders.
- One supplier order with multiple items is rendered as multiple receipt rows.
- Frontend source of truth for supplier-order-backed receipt rows is the TanStack Query `supplierOrders` cache.
- Loading supplier-order-backed receipt rows requires `supplierOrders.view` or `supplierOrders.manage`; without it the query is disabled and only local/manual receipt rows remain available.
- Creating/editing/cancelling/taking-on-charge supplier-order-backed receipt rows requires `supplierOrders.manage`.
- Manual receipt rows created only inside the warehouse UI remain local UI/session rows and are composed after supplier-order-backed rows.

### 5.1) Receipts Filter Panel

- `Warehouse -> Receipts` filter panel includes a multi-select receipt status filter with checkboxes: `new`, `approved`, `partially_stocked`, `received`, `cancelled`.
- Empty status selection matches nothing (zero rows). Default on first visit and Filter **Clear / Reset** presses every status.
- Multiple selected statuses use OR logic. A row passes when its supplier-order header status (`orderStatus`) is in the allow-list for any selected chip. The match is header status, not item `receiptStatus`.
- Chip to header-status map:
  - `new` — `request`, `ordered`
  - `approved` — `approved`
  - `partially_stocked` — `partially_stocked` only (Status badge **Partially stocked**)
  - `received` (**Taken on charge**) — `stocked`, `partially_completed`, `overdue`. This chip does not include `partially_stocked`.
  - `cancelled` — `cancelled`, `unavailable`
- Filter badge: the full status set does not count toward the Filter badge (0); a proper subset counts as 1; an empty status set counts as 1.
- Panel summary: all pressed -> **All**; none -> **None**; otherwise the existing selected count. The select-all checkbox is checked only when every status is checked; unchecking it clears the list.
- Filter panel close button `×` (`.orders-filter-panel-close`) hides the gray panel without applying, clearing, or resetting draft filters.
- Escape closes in order: Save filter sheet, then receipt-status menu, then gray panel. The sheet placement stays as a sibling outside the panel. Reopening the save drawer while a save is in flight preserves the reopened drawer and its name when that save finishes.
- Toolbar also has `Orders` / `Lines` view toggle (default `Orders`; persisted per browser) and a star toggle for starred supplier-order receipts.
- Receipts status buttons under the toolbar become a multi-select allow-list reusing `warehouse-mode-button` / `warehouse-status-chips` with `aria-pressed`. Options: `All`, `New`, `Approved`, `Partially stocked`, `Taken on charge`, `Cancelled`.
  - **All** is pressed only while every status button is pressed. Click **All** when any are off -> press every status. Click **All** when all are on -> press none.
  - Click one status to press or release it. Releasing one turns **All** off. Pressing the last missing status turns **All** on.
  - Buttons and the Filter status checkboxes read and write the same list. A click on a button updates draft and applied at once and opens page 1. Other draft fields stay unapplied until **Apply**.
  - While the Filter panel is open, the button row is hidden. The buttons are shown only on Receipts. Stock, Transfers, Information, and Settings do not show them and do not filter by this receipt status set.
- Saved filters may store `partially_stocked` in `statuses`. A saved `received` selection no longer includes partially stocked orders.
- Header summary on this tab: `{lines} lines · {orders} orders · {unpaid} unpaid`. The summary moves with the shared toolbar search commit ([Toolbar search](#toolbar-search)), not on each character. Receipts has no search-mode dropdown.
- Filters persist per employee in `localStorage` (`project-goods.warehouse-filters.<employeeId>`). Stored shape includes an explicit list plus `statusSelectionExplicit: true`. A legacy record with no flag and empty list is read as every status and rewritten as the full list on the next save; a legacy non-empty list is kept and marked explicit. Named saved warehouse filters on the server follow the same read rule on apply.

### 5.2) Receipts View Modes (`Orders` / `Lines`)

- Hover on the receipt/order number shows a copy icon. Only the icon copies; number click opens the supplier order. Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon).
- `Lines` lists one row per receipt line (supplier-order item or manual receipt).
- `Orders` groups lines by supplier-order number (`groupReceiptRowsByOrder`):
  1. parent row shows the general order number without postfix (e.g. `SO-1789607019388`), first product + extra-product count, summed qty/amount/paid, and rolled-up status. Click opens full `SupplierOrderModal` (with all order positions).
  2. expand control reveals child item rows. Each child row in column `#` displays its item number with postfix (`SO-...-1`, `SO-...-2`) with hover copy icon.
  3. clicking the child row number opens `SupplierOrderModal` (item-scoped) with the `Оприбуткувати` button for that selected item.
  4. mixed prices on the parent `Price` cell render as empty (`—`).
- Pagination in `Orders` counts order groups; `Lines` counts receipt rows.
- Star control is shown only for supplier-order-backed rows, never for manual session receipts.

### 6) Row Click Behavior

- Click `#` -> open `SupplierOrderModal` for конкретная позиция заказа (item-level), not full order payload. In `Orders` mode, clicking parent `#` opens the full order modal, while clicking child `#` opens item-level modal.
- Click `Product` -> open product editor from catalog.
- Click `Supplier` -> open supplier editor from suppliers catalog.
- If catalog/supplier entity is not found, show explicit error toast.
- Click `#` must work for every supplier-order status when the order exists and the employee has supplier-order read access.
- If the linked item/order is already received/stocked or otherwise locked, `SupplierOrderModal` opens in read-only mode instead of refusing to open.

### 6.1) Supplier Order Item Numbering

- If supplier order has exactly one item, receipt row number is shown as base number without postfix: `<baseSupplierOrderNumber>`.
- If supplier order has 2+ items, receipt row numbers must use item postfix format: `<baseSupplierOrderNumber>-<N>`. In `Orders` mode, parent group row shows `<baseSupplierOrderNumber>`, while expanded child rows show `<baseSupplierOrderNumber>-<N>`.
- `N` is 1-based item index in supplier order (`itemIndex + 1`), examples: `SO-1779142808517-1`, `SO-1779142808517-2`.
- Click by row number (with postfix on child rows or single-item rows) must open and process only that конкретное наименование товара (selected item), not all items from the supplier order.

### 6.2) Item-Level Suborder Status Model

- Supplier order with multiple items is treated in warehouse receipts as independent item-level suborders.
- Source of truth for receipt row status is `order.items[].receiptStatus`, not global `order.receiptStatus`.
- Initial status for each item is `new`.
- When operator takes on charge `...-N`, only selected `itemIndex` changes to `received`.
- Other items in the same supplier order (`...-2`, `...-3`, etc.) keep `new` until they are taken on charge individually.
- Item-level cancel uses `items[].receiptStatus = cancelled` via `POST /supplier-orders/:supplierOrderId/cancel-item`.
- Receipt row status projection priority:

1. if `item.receiptStatus = cancelled` -> row status `cancelled`
2. else if `order.status = cancelled` OR `order.status = unavailable` OR `order.paymentStatus = cancelled` -> row status `cancelled`
3. otherwise -> `item.receiptStatus` (`new` / `approved` / `received`)

### 6.4) Auto Order Status Sync With Receipts / Supplier Order Table

- `Orders -> Supplier Order` shows `order.status` on every item row of the same supplier order.
- Backdated supplier orders (`deliveryDate` before today, `Europe/Kiev`):
  - partial take-on-charge must leave the order in `partially_stocked` (or `stocked` when complete) after list refresh;
  - `GET /supplier-orders` must not force such orders back to `overdue` once receipt has started or the operator set `ordered` / `approved`;
  - `reconcileSupplierOrderStatuses()` on list fetch repairs legacy rows that already have received items but still show `overdue`.
  - See `ORDER_FLOW.md` § _Supplier Order Backdated Delivery and Status Persistence (2026-07-06)_.
- After partial receive/cancel progress, backend auto-sets:
  - `partially_stocked` — at least one item is `received` or `cancelled`, but some items remain `new`/`approved`
  - `partially_completed` — all items are terminal (`received` or `cancelled`) with a mixed outcome
  - `stocked` — all items are `received`
  - `cancelled` — all items are `cancelled` (pending payment only auto-cancels `paymentStatus`)
- `partially_stocked` and `partially_completed` are auto-only (not selectable manually in status window).
- Supplier Order list visibility rule (`filterSupplierOrders`):
  - hide order only when `paymentStatus = pending` and every `items[].receiptStatus = cancelled`
  - keep order visible for partial outcomes (`partially_stocked`, `partially_completed`) and for paid / `without_payment` orders even when all items are cancelled
  - when operator explicitly filters `Order status = Cancelled`, fully-cancelled unpaid orders remain visible
- Status filter matching (`matchesSupplierOrderStatusFilter`):
  - empty selection → no match (zero rows)
  - non-empty selection → exact allow-list match only (unchecking `partially_completed` / `partially_stocked` hides those orders even if open statuses remain selected)
- Take-on-charge and cancel-item from any entry point (`Warehouse -> Receipts`, `Orders -> Supplier Order`, linked sale card) must invalidate/refetch the shared `supplierOrders` query cache so both tabs stay synchronized.

### 6.3) Supplier Order Modal Item List Editing

- In `SupplierOrderModal` (`src/widgets/dashboard/ui/orders/modals/SupplierOrderModal.tsx`), active and already-added item rows use shared `NumberStepper` for **Price (UAH)** and **Qty** (`+`/`-` step by 1 UAH / 1 unit), matching sales-order line items.
- Already added item rows must allow editing **Qty** and **Price** while content is unlocked.
- Each already added item row must have remove action button `-` at row end.
- Remove action uses the same square toolbar visual style as add button `+`.
- Remove action deletes only selected row from current order item list.

### 7) Status/Cancel Projection

- Cancel action in receipt-linked supplier order must project receipt row status as `Cancelled`.
- Projection rule: if `status = cancelled` OR `status = unavailable` OR `paymentStatus = cancelled`, row state is `cancelled` regardless of previous `receiptStatus`.

### 8) Take-On-Charge and Cancel Availability

- `overdue` is auto-only on list fetch (from `request` + past `deliveryDate` only) and does **not** block take-on-charge or content editing.
- Multi-item take-on-charge from the Supplier Order table status badge `Stocked` or item-scoped modal passes `itemIndex`; success on one line shows partial-stocked feedback until all active lines are received.
- For open orders (`approved`, `partially_stocked`, `overdue`, etc.) that are not yet fully received:
  1. **Take-on-charge (`Оприбуткувати`)** — allowed for `pending`, `paid`, and `without_payment`; item-scoped via `itemIndex`.
  2. **Cancel item (`Скасувати позицію`)** — shown when the modal has one unreceived line (`receiptStatus` `new` or `approved`): a 1-line order, or an item-scoped child of a 2+ item order. Allowed for `approved` / `overdue` / other open statuses, including `paymentStatus = paid` / `without_payment`. Recalculates payable `total` from active items, preserves historical `paid` on paid orders, and renders cancelled product names in red. Blocked only when the line is `received`/`cancelled` or the order is `cancelled`/`unavailable`.
  3. **Cancel order (`Скасувати замовлення`)** — whole-order cancel; shown on the full-order modal (not item-scoped); allowed only for `paymentStatus = pending` and when not all items are received. Confirmation required. This is not a hard delete.
  4. **Status badge closure** — paid / `without_payment` orders may be moved manually to `cancelled` or `unavailable`; `paymentStatus` stays unchanged for paid orders.
- Take-on-charge locks:

1. `status = cancelled` or `unavailable`
2. selected item `receiptStatus = received` or `cancelled`
3. all items already `received`
4. `paymentStatus = cancelled`

- Modal Cancel order / `POST /supplier-orders/:supplierOrderId/cancel` locks:

1. `paymentStatus = paid` or `without_payment`
2. `status = cancelled` or `unavailable`
3. all items already `received`
4. `paymentStatus = cancelled`

- `paid` / `without_payment` must not block take-on-charge or item cancel while unreceived items remain.

### 9) New Receipt Order Initial State

- New supplier order created from `Warehouse -> Receipts` starts as `approved` (not auto-`stocked`) to allow later receiving.
- Creating this receipt order is a supplier-order mutation and requires `supplierOrders.manage`.
- Receipt rows linked to supplier orders show the same row star as `Orders -> Supplier Order`.
- The `Warehouse -> Receipts` toolbar star button toggles starred supplier-order receipts only; manual receipt rows are excluded while this filter is active.
- Changing a receipt row star updates the linked supplier order favorite state and requires `supplierOrders.manage`.

### 10) Per-Unit Materialization

- Take-on-charge creates one product row per unit (`quantity = 1` each), each with unique `serialNumber`.
- For one item/suborder (`...-N`) all created units must share the same `article`.

### 11) Warehouse/Location Required On Take-On-Charge

- Operator must select `warehouse` and `location`.
- API payload must include `warehouseId` and `locationId`.
- Successful take-on-charge must invalidate/refetch supplier orders and product stock data so receipt status and stock balances stay in sync.

### 11.1) Article Behavior and Local Preferences In Take-On-Charge Modal

- In `Оприбуткування` (`Stock receipt`) modal:
  - **Browser-wide local preferences**: Stored in `localStorage` under `project-goods.stock-receipt`. Shared across all logins on this browser profile; logout does not clear it; no server copy and no per-employee key. Read each time the dialog opens ("Receive to stock" click).
  - **Stored controls**:
    - `autoGenerateSerialNumbers` (boolean, default `true` when untouched)
    - `autoGenerateArticles` (boolean, stored when top or single-line checkbox is clicked)
    - `printSerialNumbers` (boolean, default `true` when untouched)
    - `warehouseId` (non-empty string)
    - `locationId` (string; `""` represents a stored warehouse with no locations)
  - **Articles rule**:
    - **Quantity-based default**: Applies only while `autoGenerateArticles` has never been stored in `project-goods.stock-receipt`. In this untouched state, each item line's checkbox defaults to **checked** if `quantity > 1`, and **unchecked** if `quantity = 1` (the top master checkbox is checked only if all lines are checked).
    - **Stored value on open**: Once stored, that boolean is applied uniformly to every line on modal open, including lines with `quantity = 1`.
    - **Per-line clicks**: On multi-line receipts, clicking individual line checkboxes modifies local dialog state for that receipt only and does not write to storage.
    - **One-line receipt**: The single Auto-generate article checkbox acts as the top-level control and writes the boolean to storage.
    - **Master toggle**: A top master checkbox `Auto-generate articles` toggles all lines simultaneously and writes the boolean to storage.
  - **Warehouse & Location fallback-without-write**:
    - Changing warehouse stores the warehouse id and the visible location (retained if valid in the new warehouse, otherwise first location, or `""` if none). Changing location stores `locationId`.
    - A missing or inactive stored warehouse id falls back to the first active warehouse and its first location without writing to storage.
    - If a stored warehouse has `locationId: ""` but later gains locations, the first location is selected without writing.
    - Manual article text and manual serial numbers are cleared on every open and never stored.
  - **When enabled for an item**: Backend generates one article for the item in sequence `A000001`, `A000002`, ... and applies this single article to all units of that item line. Helper hint displays `Leave blank to auto-generate`.
  - **When disabled for an item**: If manual input is empty, products are stored with empty article (`article: ''`). Helper hint displays `Leave blank for no article`.
  - **Manual override**: The manual input field is always accessible for every item; if a custom article is typed, it is applied as-is regardless of checkbox state.
  - Article is not required to be globally unique.
  - `SO-*` pattern is not used for article generation anymore (legacy branch removed).
  - **One-click status change**: Direct status transition to `stocked` (`Оприбутковано`) in the table row follows the same quantity-based rule: lines with `quantity > 1` receive auto-generated articles, lines with `quantity = 1` receive empty article (`''`).

### 11.2) Manual Status Change To `Оприбутковано` In `Warehouse -> Supplier Order`

- Scope: only manual status change in `Orders -> Supplier Order` list (`Status` badge/window in row).
- Status field in row must stay manually editable through the supplier-order status window for all supplier order statuses.
- Edit lock exception: when `paymentStatus = cancelled`, status control is disabled.
- If operator changes status to `stocked` (`Оприбутковано`) from that list:

1. UI must skip take-on-charge modals.
2. UI must call take-on-charge flow directly (not plain status update).
3. Target warehouse/location: default warehouse pair (first active warehouse and its first location).
4. Serial numbers: auto-generated (equivalent to modal flow where user keeps defaults and clicks `Оприбуткувати`).

- For all other flows and entry points, existing сценарий must stay unchanged (modals + explicit operator choices).
- Status window visual/scroll behavior is documented in `ORDER_FLOW.md` under `Supplier Order Row Status Window`.

## Transfers Requirements

### 12) Transfer Purpose

- `Warehouse -> Transfers` moves existing stock items between configured warehouses and locations.
- Target warehouse/location options are loaded from `Warehouse -> Settings -> Warehouses`.
- Locations created later in settings must become available in transfer target selectors without code changes.
- Warehouse settings are loaded through the TanStack Query `warehouseSettings` cache; the panel may mirror them into editable local form state while the operator is changing settings.

### 12.1) Transfer Item Selection

- `Transfers` header summary: `{n} movable rows`. The movable stock list uses the shared toolbar search ([Toolbar search](#toolbar-search)).
- Workspace shows session KPI cards: movable stock count, session transfer count, and distinct destinations from session history.
- Route strip shows `From` (current warehouse/location) → `To` (selected target) before submit.
- Opening the Transfers tab with no active batch displays the single-product dropdown and movable stock list.
- Batch Transfer mode:
  1. group row `⋮` -> Transfer opens the tab with a batch containing that group's visible checked units.
  2. unit row `⋮` -> Transfer loads that single unit as a unit batch.
  3. the single-product dropdown is hidden while a batch is on screen.
  4. the right-side list displays the active batch units: serial, current warehouse, current location, stays status, and a row-level `Remove` button.
  5. clicking `Remove` drops that unit and unchecks it. Units cannot be added from the Transfers tab.
  6. while a group batch is active, the list is live: checking another unit of the same model adds a row; checked units of other models do not join.
  7. if search/filters hide every member while checks remain: empty list, submit disabled, but destination and note stay preserved. Rows return when search displays them again.
  8. if checks are cleared, or the last member is removed, and nothing is merely hidden: leave batch mode, restore single-product dropdown, and clear destination and note.
  9. batch replacement: initiating Transfer from another group loads that group's checks and clears destination, location, and note. Initiating Transfer from the same group keeps destination, location, and note. A unit `⋮` loads only that unit and clears destination, location, and note.

### 12.2) Transfer Pagination

- `Transfers` uses the shared top page arrows from the warehouse toolbar.
- Page size for the right-side transfer stock list is fixed at `8` rows.
- Paging in `Transfers` must advance/return by 8 stock rows.
- This transfer page size does not change the user-selected page size for `Stock balances` or `Receipts`.

### 12.3) Transfer Validation & Stays

- Operator must choose target warehouse and target location.
- After a destination is chosen in batch mode, units already residing there are marked as stays.
- Submit button indicates the count of moving units: `Transfer {N}`.
- At zero movers (all units are stays or no units), submit button remains disabled.
- Single-transfer mode blocks transfer to the same current warehouse/location with an explicit error.
- Current location is displayed from product warehouse metadata.

### 12.4) Transfer Persistence & History

- Transfer saves to product warehouse metadata:

1. `product.warehouseId = target warehouse id`
2. `product.locationId = target location id`

- Transfer does not rewrite `purchasePlace`; it remains the original receipt/supplier context.
- Because `warehouseId` is set after transfer, all warehouse-scoped serial filters and stock-location display must treat `warehouseId` as authoritative and ignore `purchasePlace` for that product.
- Expected post-transfer behavior in order serial pickers:

1. serial is visible only in the target warehouse dropdown
2. serial must not remain visible in the source warehouse dropdown because of stale `purchasePlace`

- Batch execution:
  1. submit attempts transfer for every non-stay unit.
  2. successfully moved units uncheck; failures stay checked and are named in a single summary message (no toast per unit).
  3. no undo of moves that saved. Destination and note stay so the operator can submit again.
  4. note is appended to each moved unit's Note as `Transfer note: ...`. An empty note does not change notes. Stays are not touched.
  5. if all batch members move successfully and no checks remain, batch mode exits and destination/note clear.
  6. session transfer history records one row per moved unit (date, product/serial, source, target, operator, note).

### 12.5) Transfer Scroll Behavior

- The right-side transfer stock list may keep its own horizontal scrollbar if table width exceeds available space.
- `Transfers` stock list must opt out from the global fixed horizontal scrollbar to avoid a second parasitic scrollbar over the transfer history header.
- Transfer history must not render a horizontal scrollbar by default.

## Information Requirements

### 13) Information Tab Purpose

- `Warehouse -> Information` is a read-only stock analytics report over the same in-stock set as `Stock balances` (`quantity > 0` and not linked to an `issued` sale).
- Views: `Products`, `Locations`, `Suppliers`.
- Report builder: `src/widgets/dashboard/model/warehouse-information.ts` (`buildWarehouseInformationReport`).
- Filters and view are session UI state (not written to `localStorage`).

### 13.1) Information Filters And Export

- Filters: search, warehouse, location, supplier, warehouse status (`all` / `active` / `inactive`), purchase-date from/to, sort (`quantity` / `value` / `latest`) and direction.
- This search box is not the warehouse toolbar field. It filters the report on each character and is not restored from `localStorage`. Toolbar commit timing does not apply here ([Toolbar search](#toolbar-search)).
- Summary cards: stock units, unique positions, purchase value, active warehouses; secondary signals for inactive warehouses with stock and locations with stock.
- Charts show top share and top-three comparison for the active view metric.
- `Export to file` downloads the current view as `.xlsx` (SheetJS), including generated-at and active-filter metadata.

## Settings Requirements

### 14) Settings Workspace

- Tabs: `Service centers`, `Warehouses`, `Administrators`.
- KPI cards: service-center count, active/total warehouses, location count, administrator count.
- Warehouse list can filter `all` / `active` / `inactive`.
- Clicking a service-center or warehouse name/color opens the existing edit modal.
- Administrators keep a warehouse multi-select and default warehouse/location pair; defaults snap back to the first active assigned warehouse when the current default is missing or inactive.
- Persistence is server-backed (`warehouseSettings` query / `useUpdateWarehouseSettingsMutation`), not `localStorage`.

## Global UI Requirement

### 15) Horizontal Scrollbar Accessibility

- If horizontal overflow appears, one scrollbar must remain accessible at the bottom of the app window. The table wrapper must not show a second horizontal bar above pagination.
- Implemented via global shared component `GlobalHorizontalScrollbar`.
- The component is mounted once in `DashboardPage` and synchronizes with visible `.catalog-table-wrap`, `.orders-table-wrap`, and `.finance-table-wrap`.
- On desktop with a fine pointer (`min-width: 1025px` and not `pointer: coarse`), those wrappers hide the native scrollbar and keep `overflow-x: auto`. The fixed bottom bar is the only horizontal scrollbar. Trackpad and Shift+wheel on the table still scroll it.
- The fixed bar follows the table. It writes the table scroll position only when the user scrolls the fixed bar.
- Scroll echo guard: When the user scrolls the table directly (trackpad or Shift+wheel), the fixed bottom scrollbar's `scrollLeft` is updated and a "from table" guard is held across the animation frame (`requestAnimationFrame`). Echo `scroll` events dispatched by the fixed bar are ignored while this guard is held, preventing programmatic overwrites of `table.scrollLeft` that would abort an in-progress scroll in Chromium.
- Sync optimization: `scheduleSync` skips writing `scrollLeft` while any guard is active, and skips state updates (`setMetrics`) when `left`, `width`, `scrollWidth`, and `visible` match previous values to prevent redundant renders.
- Responsive and touch handling: The fixed bar hides on screens with `max-width: 1024px` or coarse pointer (`pointer: coarse`). The native table scrollbar stays visible in those cases.
- Wrappers may opt out with `data-global-scrollbar="off"` when the local view already provides an appropriate scrollbar and the fixed bar would overlap nearby content (e.g. `Transfers` stock list, see §12.5). Opted-out wrappers keep their native scrollbar.

## Device-Local Warehouse Layout

### 16) Per-Browser Keys

These keys stay on the current device/browser and are **not** part of the employee account:

| Key                                        | Contents                                                                                                  |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `project-goods.warehouse-filters`          | `activeTab`, `query` (committed toolbar text only; see [Toolbar search](#toolbar-search)), `searchMode`, `settingsTab`, `currentPage`, `pageSize`, `stockView`, `receiptsView` |
| `project-goods.warehouse-columns`          | visible stock/receipts column arrays                                                                      |
| `project-goods.warehouse-stock-name-width` | stock `Name` column width in px                                                                           |

Named saved filters are server-backed (`GET/POST/DELETE /api/saved-filters`, scope `warehouse`). Legacy local presets migrate only when the server list is empty. See [STATE_MANAGEMENT.md](./STATE_MANAGEMENT.md).

## Notes

- This document is normative for warehouse UI/UX and data mapping.
- Any warehouse behavior changes must update this file in the same task.

## Warehouse Information & Forecasting Upgrade (2026-11-11)

- `Warehouse Information` (`GET /reports/warehouse` & `/details`, permission `inventory.manage`) aggregates full filtered stock KPIs: on-hand quantity, manual reservations + uncommitted open-order occupancy (`reservedQuantity`), available quantity, purchase/available valuation, and supplier/location distributions. Stock detail drill-down uses the unified `PaginationPanel` with page sizes (`10 | 30 | 50 | 100 | 200`, default 30) stored in `project-goods.page-sizes` under key `warehouseInformationProducts`. Changing page size resets current page to 1. Reorder suggestions and summary tables remain without pagination. All 5 section cards in Warehouse Information (Inventory Aging Buckets, Supplier Distribution, Location Distribution, Forecast & Reorder Recommendations, and Stock Records Drill-Down) are independently collapsible with native accessible `h3 > button` headers (`aria-expanded`, `aria-controls`, right chevron). Default state is expanded on first visit; subsequent state is persisted per employee in `project-goods.analytics-collapsed-sections.<employeeId>`. In the collapsed state, subtitles and actions are concealed, and the body remains mounted in DOM (`hidden`) to preserve background report queries and filter states without layout animation.
- Stock aging classifies items using `purchaseDate` in `Europe/Kiev` into `0-30`, `31-60`, `61-90`, `90+` days, and explicitly surfaces items lacking `purchaseDate` under `unknown` age with coverage warnings.
- Observed trailing 90-day demand (`steady | sparse | zero` pattern), estimated coverage days, reorder suggestions (editable `leadTimeDays` default `14`, `safetyStockDays` default `7`, toggleable pending POs), and 30/60/90-day scenarios are persisted only as private per-employee scenarios (`GET/POST/PUT/DELETE /scenarios`, domain `warehouse`) and never create POs, payments, or reservations automatically.
- Filtered `.xlsx` exports include stock rows, aging/supplier/forecast sheets, and a `Metadata & Definitions` sheet.
