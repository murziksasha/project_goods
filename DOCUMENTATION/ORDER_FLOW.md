# Order Creation Rules

Related: [ORDER_CARD.md](./ORDER_CARD.md) · [SALE_FLOW.md](./SALE_FLOW.md) · [WAREHOUSE_FLOW.md](./WAREHOUSE_FLOW.md) · [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md) · [index](./README.md)

## Create Order Modal

- Clicking `Create order` opens the modal.
- Entry points:
  - Orders/Sales toolbar `Create order`;
  - Order/sale detail card header `Create order` (after status dropdown, before close).
- `Client phone` + `Client name` perform lookup in clients. Suggestion dismiss/re-open: [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md#dismiss-without-select-rule).
- On blur, client phone is masked (`+380 …`). For a **new** client draft (not found in DB), if digit length is not a full UA mobile (`+380` + 9 digits), the phone field shows a soft red border and hint. **Phone length alone does not block Save** (soft only).
- **Hard Save validation** (order is not created; error toast):
  - **Client required:** non-empty phone (not bare country code) + name ≥ 2 characters.
  - **Repair order:** device name ≥ 2 characters (in addition to client).
  - Manager required (existing rule).
- Soft length hint ≠ skipping required fields: empty client or missing device still rejects Save.
- If the entered phone or exact client name matches a client with status `blacklist`, the repair order form shows a non-blocking warning directly below the client fields.
- The blacklist warning must include the client name/phone and must not prevent saving the repair order.
- Clicking the blacklist warning opens the matched client card over Create order so the operator can read the client note/reason before continuing. The sidebar stays on Orders and the URL stays `page=orders` with `clientCard` added. It does not open the Clients menu. See [CLIENTS_RULES.md](./CLIENTS_RULES.md#client-card-tabs).
- If client is not found, phone+name remain draft fields until save. A new client is created only when the operator presses `Save order` (repair or sale) and hard validation passes.
- Focusing `Device #1` only looks up and applies an **existing** client (by phone); it must not call create-client.
- Mid-form `Create new` for a client device requires an already existing/selected client. For a brand-new client, the client device is created on save together with the order when needed.
- Client phone is the primary unique client key and is normalized before save (for example `063...` and `+38063...` resolve to the same client phone). If uniqueness fails, order creation is rejected.
- In right sidebar block `Client requests`, request number (`recordNumber`) is a link to the exact order/sale card.
- Display the request or sale date (`saleDate`) immediately after the number as plain text in the application's date format.
- Clicking request number opens a new browser tab/window (`target="_blank"`).
- The opened URL must include `page=orders`, proper `ordersTab` (`orders` for repair, `sales` for sale), and `saleId=<id>` so the exact card opens immediately.

## In-App Navigation and Browser History (2026-06-22)

- Left-click navigation inside the dashboard (sidebar, orders tabs, open/close cards) uses client-side History API (`pushState`) and does **not** reload the page.
- Browser **Back** / **Forward** restore the previous in-app view (page, tab, open card) from the URL query string.
- Opening an order/sale card from the orders workspace or the warehouse stock table updates `saleId` in the URL and pushes a history entry; closing the card clears `saleId` so Back can reopen the card.
- Opening a client from the Orders or Sales list, or from an order/sale card, pushes `clientCard` on the current orders URL and does not change `page`. Back closes only that modal. See [BROWSER_NAVIGATION.md](./BROWSER_NAVIGATION.md) · [CLIENTS_RULES.md](./CLIENTS_RULES.md).
- Client card `Orders` / `Sales` numbers are real `getOrderLink()` hrefs. A plain left click opens that card in a remembered browser tab and leaves the client modal open, in the Clients menu and on the orders overlay, including Create order. Right-click / middle-click / Ctrl+click stay native. Spec: [BROWSER_NAVIGATION.md](./BROWSER_NAVIGATION.md) · [CLIENTS_RULES.md](./CLIENTS_RULES.md).
- Create-order `Client requests` links remain `target="_blank"` (new tab) — they are intentionally outside the in-app history stack.
- URL helpers: `getOrderLink()` / `buildDashboardHref()` in `frontend/src/pages/dashboard/model/dashboard-navigation.ts`.
- See [BROWSER_NAVIGATION.md](./BROWSER_NAVIGATION.md).

## Create Order Sidebar: Client Devices / Client Requests Tabs (2026-05-24)

- In right sidebar block `Client devices`, show devices only from `Repair order` history (`sale.kind = repair`).
- Sales history entries must not be shown in `Client devices`.
- In right sidebar block `Client requests`, two tabs are available:
  - `Orders` (repair requests only),
  - `Sales` (sales requests only).
- `Client requests` tab auto-activates based on current create tab:
  - `Create order -> Repair order` activates `Orders`,
  - `Create order -> Sales order` activates `Sales`.
- User can still switch `Client requests` tab manually after auto-selection.

### Expandable request contents (2026-11-14)

- Applies to both history tabs while creating either a repair or a sale. Every row immediately shows the linked request number and `saleDate`.
- Repair summaries use the saved customer device name (`sale.product.name`), never the first replacement part/service. Missing names and technical repair placeholders show `Device not specified` (localized). Sales keep their existing first-product/name fallback summary.
- A separate chevron button immediately beside the request number expands/collapses contents inline. Clicking the number still opens the exact card in a new tab without changing the draft.
- All requests start collapsed; several can be expanded independently. Changing the selected client or history tab resets expansion. Reopening Create order starts collapsed. There is no persistent expansion preference.
- Expanded contents show all saved `lineItems` in Products/Services groups, preserving separate rows and order within each group. Each row shows name, quantity, unit price, and line total (`price * quantity`, before order-level discounts); product rows show every non-empty bound serial. Empty orders show an explicit empty message, without inventing snapshot line items.
- Clicking a product serial opens the shared read-only product model modal above Create order. Closing it preserves the draft and expanded history. Selected-unit purchase details, including sold units, follow [WAREHOUSE_FLOW.md §4.4](./WAREHOUSE_FLOW.md#44-product-model-detail-modal).
- Serial lookups use the existing product/warehouse/supplier-order queries. Supplier orders are loaded only with their existing view/manage permission; missing product records have an explicit unavailable message, and load failures offer Retry.
- History keeps its existing vertical scroll at four or more requests. Headings, names, serials, and numeric details wrap within the sidebar/mobile width; buttons support touch, Enter/Space, visible focus, `aria-expanded`, and `aria-controls` in both themes.
- The Products/Services block is the shared `RequestLineItemsContents` component (`frontend/src/widgets/dashboard/ui/shared/RequestLineItemsContents.tsx`). The client card `Orders` and `Sales` tabs reuse it. Card rules: [CLIENTS_RULES.md](./CLIENTS_RULES.md#client-card-tabs).
- The chevron is the existing button immediately beside the number. It stays 32px on desktop and 40px for touch and coarse pointers. The glyph is centered on the number's vertical middle, and the button keeps `aria-expanded` and `aria-controls`.
- Each product serial in the expanded block has a hover-copy icon. The icon copies the trimmed serial only, without an `S/N:` prefix. The serial text still opens the shared read-only product model modal (`HistorySerialModal`, context `{ name, serialNumber, saleId }`). Service rows have no serials. Hover-copy matrix: [UI_DESIGN_SYSTEM.md](./UI_DESIGN_SYSTEM.md#hover-copy-icon).

## Repair Order Device Behavior

- `Device #1` searches in `Products & Services -> Clients goods` (client devices), globally across all clients (no `clientId` filter).
- `Device #1` filters the already-loaded full Clients goods list (`queryKeys.clientDevices` cache, or `GET /client-devices` without `query` if cache is empty) by current `name` (plus serial number and note tokens). It does not use `GET /client-devices?query` and does not use `searchText`. Keeping `searchText` and `nameKey` current is for `?query=` consumers, including order-card device search ([ORDER_CARD.md](./ORDER_CARD.md)).
- Matching: every query token appears in `name`, `serialNumber`, or `note`. Client name and phone do not participate.
- Search returns only active client devices.
- No row count limit applies to device suggestions (the 8-item product limit does not apply here); the dropdown list scrolls within the existing panel.
- Device suggestions in `Create order` are deduplicated by canonical device name (case-insensitive).
- If current `Device #1` value already exactly matches a suggested device name, that suggestion is hidden (no repeated selected item in dropdown), and `Create new` stays disabled while such an active name exists in the full list.
- Prefix matches stay in the list (example: typed `Телевізор Samsung` still lists `Телевізор Samsung 32`). Operator may keep the typed prefix: click outside the list or Escape hides suggestions without changing the field; lookup returns only after an edit. Rule: [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md#dismiss-without-select-rule).
- `Create new` button is visible but disabled until:
  - tab is `Repair order`
  - a client is selected from suggestions (required only for creating a new device card)
  - device name has at least 2 chars
  - no active matches are found
- Dismissing the suggestion list does **not** enable `Create new`. Active catalog matches still block it. Save still accepts the typed device name.
- New device is created in `client-devices` collection, not in warehouse products.

## Device kit (2026-11-18)

- `Create order → Repair` has a **Kit** field: an input with a `+` button on the
  right; Enter also adds. Added items show as chips with `×`. Typed text is
  trimmed and split by commas; empty items and case-insensitive duplicates are
  ignored. Limits: 20 items, 80 characters each.
- After `+` or Enter the caret returns to the kit input when the input is usable and focus is still inside the control, including after a failed card save (restored text). `×` does not move focus.
- On **Save order**, text left in the input (not added with `+` / Enter) becomes
  the last item(s).
- Selecting an existing client device pre-fills the chips from the device note
  (split by commas).
- The kit is sent as `kit: string[]` and is no longer written into the system
  note as `(kits: …)`.
- Old orders keep `(kits: …)` in `note`, and kits saved as one comma string are
  split by commas for display; the card and print forms fall back to them.
- Backend (`POST /sales`, `PUT /sales/:id`, `PATCH /sales/:id/workspace`):
  `kit` must be an array of strings, otherwise 400; more than 20 unique items
  or an item over 80 characters → 400. Omitted `kit` on update keeps the stored
  value.
- Editing in the order card: [ORDER_CARD.md → Kit](./ORDER_CARD.md#kit-2026-11-18).
- Printing: `{{kit}}` (comma-joined) and `{{kitLabel}}` (slash-joined, New Barcode
  labels) — [PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md#new-barcode-label-2026-11-18).

## Urgent Term

- If `Urgent repair` flag is selected during repair order creation, order term is shown as `Urgent` in light red.
- Otherwise term is `Non-urgent`.

## Repair vs Stock Product Separation

- Repair order creation no longer creates warehouse products from customer devices.
- Customer device name is stored in `Clients goods`; serial is stored only in order context/history.
- Field `Kit` from `Create order` is order-scoped and must not be written to `Clients goods.note`.
- On **repair** order creation, `Kit` is prepended to system order `note` in format `(kits: ...)` as the first line (together with other create-order fields: issue text, external view, service, flags, manager, master, `Type: repair`).
- **Sales** created from `Create order -> Sales order` persist `note: ''` and `userNote: ''` (no auto note lines). Operator notes are added later in the sale card `Notes` panel. Non-empty `userNote` auto-expands Notes for all users (see [ORDER_CARD.md](./ORDER_CARD.md#notes)).
- No automatic `Repair` service line item is injected into new repair orders.
- Removing service line items from order card is allowed and persisted.

## Prepayment

- Prepayment logic is fully removed from `Create order`.
- There is no prepayment input block in the create-order modal.
- New orders are created with `paidAmount = 0` and empty `paymentHistory`.

## Toolbar Record Count Chip (2026-10-28)

The Orders, Sales, and Supplier Order tabs show the same count chip as the Kanban toolbar (`orders-kanban-count`), placed after the compact pager (`‹ 1/1 ›`) and immediately to the **left of Filter**:

| Tab | EN | UK | `N` |
| --- | --- | --- | --- |
| Kanban | `Orders: N` | `Замовлень: N` | Cards on the board ([REPAIR_KANBAN_SPEC.md](./REPAIR_KANBAN_SPEC.md#toolbar-kanban-only)) |
| Orders | `Orders: N` | `Замовлень: N` | `total` from `GET /sales` for the tab with search + applied filters + starred (all pages, not just the current page) |
| Sales | `Sales: N` | `Продажів: N` | Same as Orders, for the Sales tab |
| Supplier Order | `Orders: N` | `Замовлень: N` | Supplier orders after search + applied filters + starred (all pages) |
| Information (supplier) | `Orders: N` | `Замовлень: N` | Unchanged: chip replaces the pager |

- i18n keys: `orders.kanban.ordersCount`, `orders.kanban.salesCount` (`en.json` / `uk.json`). Supplier Order reuses `orders.kanban.ordersCount`.
- The chip is a static label. When the search field is non-empty and `N === 1`, it becomes a button that opens the single match, and the pager is hidden (same as before). Orders and Sales `N` uses the same phone and text rules as the rows, so the chip opens the row the list shows.
- Components: `OrdersWorkspaceListHeader.tsx` (Orders / Kanban / Sales), `SupplierOrdersToolbar` in `SupplierOrdersWorkspaceSections.tsx` (Supplier Order / Information).
- Filter panel close button `×` (`.orders-filter-panel-close`) on Orders and Sales hides the gray panel without applying, clearing, or resetting draft filters. Escape closes Save filter sheet first, then status menu, then panel. Reopening the save drawer during an in-flight save preserves the reopened drawer on completion.

## Orders List Columns (`Orders` tab)

- Toolbar search placeholder: `Order, client, phone, note or device`. `q` matches the order number, client name, notes, snapshot device name/serial/article, current line names/serials, and snapshot phones. The client filter matches client name, record number, and those phones. Both check the primary phone, additional phones, and legacy snapshots that only store `phone`.
- Phone matching follows [CLIENTS_RULES.md — Search Rule](./CLIENTS_RULES.md#search-rule). Status stays on the dedicated filter.
- Server rows, pagination `total`, and the browser filter use that phone rule. When an additional phone matches, the primary phone stays visible and the first matched additional number is shown beside it with the existing copy control. A matching note stays in the card. Kanban cards still show only the primary phone. Kanban `q` uses the repair search above and does not search manager names.
- Column `Received` is renamed to `Issued`.
- Column `Master` is added.
- `Issued` displays only the employee who performed the status change to one of handoff repair statuses:
  - `issued`
  - `client rejected`
  - `issued without repair`
  - (`notPickedUp` / «Не забирають» and `away` / «Відсутній» are **not** handoff statuses and do not fill `Issued`)
- If no such status transition happened yet, `Issued` shows `-`.
- Every status change action is recorded in `Live feed` with author and timestamp.
- `Ready date` in the orders list is treated as completion date and is set from the timestamp of transition to one of:
  - `issued`
  - `client rejected`
  - `issued without repair`
  - (not from `notPickedUp` or `away`)
- Repair Kanban board (Orders tab `Kanban` only) mirrors repair statuses as columns. The column after `diagnostics` is `pendingApproval` (EN Pending approval / UK На Узгодженні), then `clientApproved`, then `waitingParts`. The last column is `away`. The Kanban toolbar master filter (All, Without master, several coworkers) is Kanban-only and is sent on the sales list query. The Orders list assignee filter stays a single choice. See [REPAIR_KANBAN_SPEC.md](./REPAIR_KANBAN_SPEC.md#master-filter-kanban-toolbar-only).
- List-menu permission for `pendingApproval` matches `diagnostics`: `orders.manage` or `kanban.use`. Board drag uses `kanban.use`, the same gate as dropping a card onto Diagnostics.
- Repair orders support status `away` in the `Orders` tab status dropdown and filters. Any employee who can view the order may set `away`; other statuses stay gated by `orders.manage` / `kanban.use`.
- Completion timestamp source is the corresponding status-change entry in `Live feed` (timeline).
- Filters include `Payment method` dropdown: `All`, `Cash`, `Non-cash`.
- If order has paid amount and latest deposit method is `non-cash`, columns `Price` and `Paid` are shown in red.
- Status dropdown in list is rendered in overlay (portal) above table/content.
- Status dropdown opens **below or above** the row badge depending on available viewport space; `max-height` is clamped to the free space on the chosen side.
- When the status dropdown is open, background scroll is locked: `body`/page scroll and `orders-table-wrap` scroll are disabled until the menu closes.
- Mouse-wheel scrolling moves only the status list (`overscroll-behavior: contain` plus wheel guard); the parent page and orders table must not scroll.
- Status dropdown must not affect row height and must not create additional scroll inside orders table container.
- Employees without `orders.manage` / `kanban.use` may still pick `away`; other statuses stay disabled in the menu.
- For repair orders with attached warehouse products, status change to `issued` is allowed only after the attached products are fully paid.
- When a paid repair order changes to `issued`, bound warehouse serials stay attached to the order and stock is shipped by the workspace save flow.
- For repair orders, status change to `client rejected` or `issued without repair` is blocked when any product line has a warehouse serial number bound through the `Serials x/y` action.
- To unlock `client rejected` / `issued without repair`, refund the client at least the refundable amount for the product serials that will be unbound, then return those serials back to stock through the line-item return flow.
- Product line items without bound warehouse serial numbers do not trigger this refusal-status stock lock.
- Orders list defaults to 30 rows per page.

## Payment Method In Accept Payment Modal

- `Cash` badge in payment modal is clickable and toggles payment method: `Cash` <-> `Non-cash`.
- In `Non-cash` mode, badge background changes to light red.
- Selected method is saved into `paymentHistory` deposit entries as `paymentMethod`.
- `Amount` stepper 1 UAH step with kopiyka preservation and live remainder display rules follow [SALE_FLOW.md §Price Stepper](./SALE_FLOW.md#price-stepper-2026-07-11) and [ORDER_CARD.md §Payment And Discount](./ORDER_CARD.md#payment-and-discount).
- `Discount` in the payment modal is the same editable control as the order card `Payment` panel (default `%`). Spec: [ORDER_CARD.md → Payment And Discount](./ORDER_CARD.md#payment-and-discount).
- Partial deposits are allowed for repair orders while the order remains in its current non-final status.
- A repair order may receive several payments at different times and into different cashboxes.
- `Accept to cashbox` records only the deposit and must not require full remaining payment.
- `Accept to cashbox` must not issue the repair order while `To pay > 0`; it only closes the payment modal and refreshes the payment state.
- Successful payment modal actions close the modal. `Print` opens print preview only and does not close the payment modal.
- Repair orders support status `paid` in the `Orders` tab status dropdown and filters.
- When repair order status is changed to `paid`, the system opens `Accept payment` modal if `To pay > 0`.
- Repair **order card** **Save changes** to `issued` or `paid` uses the same rule as the list/Kanban status dropdown: if `To pay > 0`, open `Accept payment` (do not persist `issued`/`paid` until a modal action). If `To pay = 0`, persist the status.
- In repair order card, the `Payment -> Accept payment` button opens the same modal with target status `issued`.
- For repair order card issue target, payment modal actions follow the same issue behavior as sale card:
  - `Accept to cashbox` adds a deposit without issuing.
  - `Accept and issue` adds a deposit and changes the order status to `issued`. If any product line has no warehouse serial, a confirm alert lists those product names first (`orders.serialIssueWarning.*`). **Cancel** stays in the payment modal. **Continue** runs Accept and issue. `Issue without payment`, `Accept to cashbox`, and target `paid` do not show this alert.
  - `Issue without payment` changes only the status to `issued` when allowed by product/payment guards.
- Repair order `paid` behavior remains available only through explicit `paid` status selection from the Orders list/status dropdown:
  - `Accept to cashbox` adds a deposit and marks the order `paid`.
  - `Accept and mark paid` adds a deposit and marks the order `paid`.
  - `Mark paid without payment` changes only the status to `paid`.
- Repair status `paid` is a payment state, not a final issue/close state: it does not fill `Issued`, does not set completion date, and does not trigger final repair stock-lock behavior.
- For `Repair order`, action `Issue without payment` is allowed even when `To pay > 0` if the order has no attached product line items.
- For `Repair order`, `Issue without payment` changes order status to selected payment target status (normally `issued`) and writes status change to timeline.
- Exception for `Repair order`: if order has attached product line items and `To pay > 0`, `Issue without payment` is blocked until the attached products are fully paid.
- For `Sales`, `Issue without payment` remains blocked for target status `issued` while `To pay > 0`.

## Shared Status Away (2026-09-15)

- Repair orders and product sales support parking status `away`:
  - key: `away`
  - EN label: `Away`
  - UK label: `Відсутній`
- Kanban column: last, after `paid`.
- Badge color: muted slate (`#6b7280`).
- `away` is a non-final working status:
  - available in Orders and Sales list status dropdowns, order/sale-card status select, and `Order status` filter checkboxes,
  - editable in the order/sale card,
  - does not fill `Issued`, does not set `Ready date`, does not trigger payment modal on selection,
  - does not commit stock and does not block refunds,
  - any employee who can view the sale may set status to `away`; changing from `away` to another status keeps the usual `orders.manage` / `sales.manage` / `kanban.use` rules.

## Repair Status Refinement (2026-07-03)

- Repair orders support intermediate status `refinement`:
  - key: `refinement`
  - EN label: `Refinement`
  - UK label: `Опрацювання`
- Status position in workflow/list: after `in repair`, before `waiting parts`.
- Badge color: pale red (`#ebb4b4`).
- `refinement` is a non-final working status:
  - available in `Orders` list status dropdown, order-card status select, and `Order status` filter checkboxes,
  - editable in order card while the order remains in a non-final status,
  - does not fill `Issued`, does not set `Ready date`, does not trigger payment modal on selection,
  - does not block `client rejected` / `issued without repair` by itself (same stock-lock rules as other non-final statuses),
  - `Refund to client` remains allowed.

## Repair Order Refund Guard

- For repair orders, `Refund to client` is blocked in statuses:
  - `issued`
  - `client rejected`
  - `issued without repair`
- In all other repair statuses, refund action is allowed and refund modal may open.

## Order Card Editing Rules

- In order card `Main information`, `Device` opens a change modal for repair orders.
- The device change modal shows active `Clients goods` records for the current client and can create a new client device.
- In order card `Main information`, `S/N` is editable.
- `S/N` must remain editable at any time, including empty value.
- Empty `S/N` must be accepted by backend validation and must not prevent saving order-card changes.
- `Save changes` from order card persists the selected device name to the order snapshot.
- `Master` is editable in order card via dropdown list of active employees with role `master` (or users with repair execution rights). Inactive employees are excluded from the dropdown on both create-order and order-card flows. The Kanban card uses that same select. The Kanban toolbar filter is a separate multi-choice menu and does not change the card. Spec: [REPAIR_KANBAN_SPEC.md](./REPAIR_KANBAN_SPEC.md#master-filter-kanban-toolbar-only).
- In `Employees -> Employees` list, inactive team members show an inline `Inactive` badge (`catalog-inactive-badge`) after the employee name. See [EMPLOYEES_SPEC.md](./EMPLOYEES_SPEC.md).
- `Manager` remains informational.
- `Article` is removed from order card main information.
- `Save changes` button appears only when main information or status was modified (dirty state), and persists changes atomically.
- Status in order card is applied on `Save changes` (not immediately on select).
- In order card `Save changes`, status change follows the same rules as in Orders list:
  - `issued` is blocked while attached product line items have unpaid balance.
  - `client rejected` and `issued without repair` are blocked while any product line has a bound warehouse serial number.
- In order card product lines, `Serials x/y` is disabled while the product block is read-only (non-editable/final statuses block all product/serial movements; issued bound stock uses the `Return` flow). Bind-modal candidate row: [WAREHOUSE_FLOW.md §4.3.2](./WAREHOUSE_FLOW.md#432-bind-modal-candidate-row-purchase-price--supplier-order).
- Identical product lines in `Products` (same `catalogProductId` or normalized name) collapse into a UI group; persistence stays one row per serial. Spec: [ORDER_CARD.md](./ORDER_CARD.md) / [SALE_CARD.md](./SALE_CARD.md).
- Print tables (`{{products_table}}`, `{{invoice_items_table}}`) also collapse identical products, but **only when unit price matches**. Same name / different serials / different price stay separate print rows. Spec: [PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md#line-items-grouping-products).
- If saved status is NOT one of final issued statuses:
  - `issued`
  - `client rejected`
  - `issued without repair`
  then `Issued` worker is cleared in both orders list and order card.
- Existing device editing remains in `Clients goods`; the order-card modal only selects or creates a client device.
- `S/N` in order card remains order-specific and must not be written to `Clients goods`.
- In order card device modal, if no exact device-name match is found in `Clients goods`, the create-new flow remains available.
- The modal must not auto-select the first available client device as fallback.
- `Live feed` composer (comment input + `Add` button) is fixed at the bottom of the live feed panel and must not shrink.
- Manual `Live feed` composer comments are rendered green; generated timeline messages keep system styling.

## Clients Goods (`Products & Services` first tab)

- First tab is named `Clients goods`.
- Fields shown: `ID`, `Name`, `Activity`, `Date`.
- Device `Name` must be unique in `Clients goods` list view (case-insensitive).
- When creating an order, if a device with the same canonical name already exists in `Clients goods`, it must be reused from suggestions and no duplicate record is created.
- Serial numbers are not stored or edited in `Clients goods`; they are handled in order card context/history only.
- Clicking `Name` opens edit modal. Hover on `Name` shows a copy icon (icon-only copy). Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon).
- Create/Edit modals for `Clients goods` include only device name, note and activity.
- Modal allows toggling `active/inactive`.
- Inactive devices are excluded from order device lookup.
- A device is considered "used" if it appears in at least one order/sale history entry for the same client (including order snapshot and line items).
- If a device is used in orders/sales, `Remove` is forbidden; only deactivation is allowed.
- `Remove` is enabled only when device is not used in orders/sales.
- `Remove` action asks for confirmation.
- The same unbind rules are also available outside `Clients goods`:
  - `Order card -> Change device` modal: each active client device row has `Unbind`;
  - `Clients & suppliers -> Client card -> Client devices` header tab: each active client device row has `Unbind`.
- In both entry points, `Unbind` means delete when unused and deactivate when used; confirmation is required in both cases.

## Sales Flow: Product Add Action

- In sale create/card product entry, Shipping status action is removed.
- Product add flow uses explicit add action only.
- No supplier-order modal is triggered from product entry row.

## Sales Card: Serials Modal -> Supplier Order (2026-05-20)

- In sale card product line, `Serials x/y` action opens serial binding modal.
- In serial binding modal, warehouse dropdown filters available serials; `Auto-select oldest` must respect that warehouse filter. Occupancy spec: [WAREHOUSE_FLOW.md §4.3.0](./WAREHOUSE_FLOW.md#430-bind-modal-occupancy-opened-repair-and-sale-cards).
- In serial binding modal, `Order` action opens existing `SupplierOrderModal`.
- Before that create-flow `SupplierOrderModal` opens, the serial binding modal is closed first so nested background scroll locks cannot leave `.orders-table-wrap` / page scroll stuck.
- Clicking a supplier-order **number on a candidate row** is a different path: open the existing item-scoped supplier-order modal and keep bind open. Spec: [WAREHOUSE_FLOW.md §4.3.2](./WAREHOUSE_FLOW.md#432-bind-modal-candidate-row-purchase-price--supplier-order). Hover copy: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon).
- Shared `useModalBackgroundScrollLock` uses reference counting: nested modals only restore body/document/table overflow when the **last** active lock releases (base overflow captured on first lock).
- Product name is prefilled from current product line item.
- On submit, system creates supplier order with:
  - order status `request` (new request),
  - payment status `pending`,
  - selected supplier/date/line items from modal.
- Created request appears in `Orders -> Supplier Order` and in the source card related tab when the sale link markers are present.

## Sales Card: Related Supplier Orders Link (2026-05-23)

- Supplier orders created from `Sales` card serials modal are now explicitly linked to the source sale.
- Link is persisted in supplier order note using technical markers:
  - `[LINKED_SALE_ID:<saleReference>]`
  - `[LINKED_CLIENT_ID:<clientId>]`
- `saleReference` is stored as `recordNumber` when available, otherwise `sale.id`.
- In order/sale card bottom related block, tab `Supplier Order` shows only supplier orders explicitly linked to the current sale/order card.
- Matching rule:
  - supplier order is visible only when `LINKED_SALE_ID` matches the opened card by `recordNumber` or `sale.id` (case-insensitive),
  - product-name or client-only matches without `LINKED_SALE_ID` must not appear in this tab.
- Purpose:
  - quick jump context for receiving (`Оприбуткувати`) from same workflow window,
  - historical visibility of supplier procurement done for a specific client sale,
  - status changes and cancel/delete/take-on-charge without leaving the order/sale card.

### Related row actions (2026-07-16)

- Each linked line is a two-control row (plus payment marker after the status badge):
  - main open control (number / product / amount / date) opens `SupplierOrderModal` for that item,
  - status badge uses the same interactive control as `Orders -> Supplier Order` (manual statuses only),
  - a dollar pay icon is rendered after the status badge when the order is payable,
  - a green check icon occupies the same slot when `paymentStatus = paid`.
- Status badge rules match **Supplier Order Row Status Window**:
  - requires `supplierOrders.manage`,
  - disabled when `paymentStatus = cancelled` or `status` is `cancelled` / `unavailable`,
  - menu lists manual statuses only (`request`, `ordered`, `approved`, `stocked`, `cancelled`, `unavailable`),
  - selecting `stocked` runs item-scoped take-on-charge via shared `applySupplierOrderStatusChange` (default warehouse/location pair),
  - other status values call `updateSupplierOrder` with the selected status.
- Clicking the main open control:
  - loads suppliers and warehouse settings,
  - opens `SupplierOrderModal` in item-scoped context (`<orderNumber>-<itemIndex+1>`),
  - exposes cancel order / cancel item / take-on-charge when locks and permissions allow (same `resolveSupplierOrderModalLocks` + `SupplierOrderModal` rules as SO list and Warehouse),
  - sets `forceReadOnly` when the employee lacks `supplierOrders.manage`.
- After take-on-charge, cancel, or status change, the card refreshes linked supplier orders (`onSupplierOrderCreated`); reopening a received/cancelled/unavailable locked order follows content lock / read-only modal behavior from Supplier Order Lock Rules.
- Item-scoped take-on-charge passes `itemIndex` so only the selected product line is received.
- Pay icon / modal (linked sale/order card `Supplier Order` tab):
  - dollar icon requires `finance.supplierOrders.pay`,
  - same queue rules as Accounting: `paymentStatus = pending`, `total > 0`, `status in [approved, overdue, partially_stocked, partially_completed, stocked]`,
  - hidden for `request` / `ordered` / `cancelled` / `unavailable`, paid / without_payment, and zero-total orders,
  - click loads cashboxes and opens `SupplierOrderPayModal` (cashbox select + Pay),
  - payment is order-level (`POST /finance/supplier-orders/:id/pay` for full `order.total`, even on item-scoped rows),
  - `Issue without payment` appears in the same modal only with `finance.supplierOrders.issueWithoutPayment` and uses the Accounting confirm copy,
  - success dispatches `project-goods:finance-updated` and refreshes linked supplier orders so the dollar is replaced by the paid check,
  - `paymentStatus = paid` shows a non-interactive green check in the same slot (visible to anyone who can see the tab; not gated by `finance.supplierOrders.pay`),
  - `without_payment` does not show the dollar or the check,
  - status + icon stay on one row; compact / phone layouts keep a fixed 36–40px slot so the marker does not jump or overflow.

## Products Suggestions Source (2026-05-09)

- `Products & Services` now contains a dedicated tab `Products` (suggestion catalog in DB).
- This list is used as a persistent suggestion source for product name lookup scenarios.
- Records are auto-populated from:
  - `Order card -> Products`
  - `Sales card -> Products`
  - `Create order (Sales flow) -> Products`
- `Client device` names must never be auto-added to `Products` catalog.
- Device name from repair context (`Device #1` / order-card main device) is stored only in `Clients goods` (`client-devices`) and order snapshots/history.
- Only explicit product line items (`lineItems.kind = product`) participate in `Products` catalog upsert.
- The list supports activity status (`active`/`inactive`) and editing via modal.

> Supplier-order specifics are maintained in [SUPPLIER_ORDER_FLOW.md](./SUPPLIER_ORDER_FLOW.md). The sections below remain the canonical detailed spec.

## Supplier Order Toolbar and Date Panel (2026-05-26)

- `Orders -> Supplier Order` toolbar follows `Order Flow` visual pattern:
  - left: `Data` button, columns settings (gear), persistent `Search`, `Order status`, `Payment status`,
  - right: `Order from supplier`.
- `Supplier Order` and `Information` tabs are visible only to `owner` or employees with `supplierOrders.view` / `supplierOrders.manage`.
- `Order from supplier` is visible only with `supplierOrders.manage`.
- In `Supplier Order`, the date-panel toggle is named `Data` (instead of `Filter`) because it controls date range fields.
- `Data` toggles a smooth expandable panel using the same animated filter-panel behavior as order-flow tabs.
- The panel includes:
  - `Date from`
  - `Date to`
  - `Clear dates`
- `Order status` and `Payment status` dropdown menus are overlay controls and must open over content without reflow or layout shifts.
- Date filter behavior is inclusive range:
  - only `Date from`: include records with `deliveryDate >= dateFrom`,
  - only `Date to`: include records with `deliveryDate <= dateTo`,
  - both: include records with `dateFrom <= deliveryDate <= dateTo`.
- Supplier-order column visibility can be changed from the gear menu and is persisted in local storage.
- Supplier orders can be starred from the row number cell. The star state is persisted on the supplier order and is shown as yellow when active.
- The toolbar star button after the columns settings gear toggles `Starred only`; this filter is persisted with the supplier-order filters and also affects the `Information` tab working set.
- `Orders` and `Sales` rows use the same star pattern in the row number cell. The star state is persisted on the sale/order record.
- The `Orders` / `Sales` toolbar star button after the columns settings gear toggles `Starred only` for the active tab. Repair-order star changes require `orders.manage`; product-sale star changes require `sales.manage`.

## Supplier Order Row Status Window (2026-06-03)

- In `Orders -> Supplier Order`, each row `Status` value is an interactive badge-style button, not a native select.
- Status badge editing requires `supplierOrders.manage`; employees with only `supplierOrders.view` see supplier orders read-only.
- Clicking the row status button opens the available **manual** supplier-order statuses:
  - `Purchase request`
  - `Ordered`
  - `Approved`
  - `Stocked`
  - `Cancelled`
  - `Unavailable`
- Auto-only statuses (not selectable in status window):
  - `Overdue`
  - `Partially stocked` (`partially_stocked`)
  - `Partially completed` (`partially_completed`)
- `Overdue` is **auto-only**: backend promotes only `request` orders (unreceived, no received line items) to `overdue` when `deliveryDate` is before the current business day (`Europe/Kiev`) during `GET /supplier-orders`.
- Auto-`overdue` must not overwrite workflow progress:
  - manual statuses `ordered` and `approved` stay after operator selection (including transitions from `overdue`),
  - `partially_stocked` / `partially_completed` stay after partial take-on-charge,
  - orders with any received line item are reconciled to the resolved item-based status instead of being forced back to `overdue`.
- See **Supplier Order Backdated Delivery and Status Persistence (2026-07-06)** below for the full backdated-order workflow.
- Supplier Order table list visibility:
  - an order disappears from the default working set only when `paymentStatus = pending` and all line items are `cancelled`
  - status multi-select is an exact allow-list: `partially_stocked` / `partially_completed` show only when those statuses are selected (or the filter is empty)
  - paid and `without_payment` orders stay visible even if every line item is `cancelled`
- `Overdue` does not block take-on-charge, content editing, or payment actions.
- `Cancelled` and `Unavailable` are manual closure statuses. They block take-on-charge and content editing.
- Paid / `without_payment` orders may still be moved to `Cancelled` or `Unavailable` through the status badge; `paymentStatus` stays unchanged for paid orders.
- The status window is rendered in a portal attached to `document.body`, using fixed viewport coordinates measured from the clicked status button.
- Portal rendering is required because the supplier-order table has horizontal scrolling; the status window must not be clipped by the table wrapper.
- Opening the status window must not change row height, table height, pagination position, or horizontal scrollbar position.
- Multi-item supplier orders (2+ line items) render as one collapsed parent row by default; the status window opens only from the parent row badge and is keyed by the parent order number.
- Expanded child item rows do not expose a status badge; status changes remain parent-scoped.
- The status window has internal vertical scroll with fixed maximum height.
- Mouse-wheel scrolling inside the status window must keep the window open and scroll only the status list.
- Wheel momentum from the status window must not scroll the page/table behind it.
- While the status window is open, background scrolling is fully blocked (page, document root, and supplier-order table horizontal scroll), matching `Orders -> Orders/Sales` status menu behavior:
  - `body` and `documentElement` overflow hidden;
  - `.orders-table-wrap` overflow hidden;
  - `wheel` / `touchmove` outside `.supplier-order-status-menu-portal` are prevented.
- Clicking outside the status button/window closes the status window.
- Page/table scrolling outside the status window closes it.
- Browser resize closes it, because the measured fixed position may no longer match the clicked badge.
- Selecting the current status closes the window without sending an update request.
- Selecting another status:
  - closes the status window,
  - updates the supplier order status,
  - refreshes the supplier-order list,
  - shows success or error feedback.
- If the selected status is `Stocked`, the UI must call the take-on-charge flow directly using the default warehouse/location pair.
  - Single-item rows and item-scoped modals pass the selected `itemIndex`.
  - Collapsed multi-item parent rows pass no `itemIndex` and take on charge all remaining non-cancelled line items in one bulk request when none are received yet; partially received multi-item orders take on charge each remaining line sequentially.
- Item-scoped actions from `SupplierOrderModal`:
  - take-on-charge must pass `itemIndex` for the opened row/suborder
  - `Cancel item` calls `POST /supplier-orders/:supplierOrderId/cancel-item`
  - item cancel recalculates order `total` from non-cancelled lines; on paid orders `paid` stays at the amount actually paid
  - cancelled item product names render in red in Supplier Order and Warehouse Receipts
  - whole-order `Cancel order` stays available only outside item-scoped multi-item view and only while `paymentStatus = pending`
  - `Cancel item` is shown whenever the modal has one unreceived line (1-line order or item-scoped child), including `approved` + `paid` / `without_payment`
- If `paymentStatus = cancelled`, or `status = cancelled`, or `status = unavailable`, the row status button is disabled and the status window cannot be opened.
- Clicking a supplier order number must always open the supplier order modal when the employee has supplier-order read access.
- If the order is locked by receipt/final status (`stocked`, `receiptStatus = received`, `cancelled`, or `unavailable`), the opened modal is read-only instead of blocked.
- For `status = approved` that is not yet stocked/received, the modal must allow take-on-charge (`Оприбуткувати`) regardless of `paymentStatus` (`pending`, `paid`, `without_payment`) when the employee has `supplierOrders.manage`.
- Cancel order (`Скасувати замовлення`) in `SupplierOrderModal` is allowed only while `paymentStatus = pending`.
- If `paymentStatus = paid` or `without_payment`, the Cancel order button in `SupplierOrderModal` must not be rendered, and `POST /supplier-orders/:supplierOrderId/cancel` must be rejected by backend with `Оплачений заказ не можна скасувати.`
- On `approved` orders, `paid` / `without_payment` lock order content fields (supplier, items, prices) and whole-order cancel, but must not hide take-on-charge or **Cancel item** while the line is unreceived.
- Editable content fields remain available only when the employee has `supplierOrders.manage` and the order is not locked by the supplier-order content lock rules.

## Supplier Order Modal Price/Qty Steppers (2026-07-12)

- Scope: `Orders -> Supplier Order -> Order from supplier` (`SupplierOrderModal`).
- Active product row and already-added basket rows use shared `NumberStepper` with vertical `+`/`-` controls, matching sales-order line-item behavior (`OrderDetailLineItemsPanel`).
- **Price (UAH):** step `1`, min `0`, integer precision (`PRICE_STEPPER_STEP` / `PRICE_STEPPER_PRECISION`).
- **Qty:** step `1`, min `1`.
- **Amount** and **Total** remain read-only calculated fields; no steppers.
- Steppers are disabled when supplier-order content is locked (`isFormDisabled`) or the modal is opened read-only (`forceReadOnly`).
- Layout: steppers reuse `.line-item-inline-input` inside the existing `supplier-order-product-row` grid; mobile breakpoint keeps single-column stack.

## Supplier Choose Picker in SupplierOrderModal (2026-07-06)

- Scope: `Supplier` field in `SupplierOrderModal` (`Orders -> Supplier Order`, Warehouse receipts, linked sale/order card flows).
- The inline supplier input keeps existing behavior:
  - type-to-search autocomplete suggestions;
  - `+` opens create-supplier nested modal.
- A `Choose` button is rendered inside the supplier input, to the left of `+`.
- Clicking `Choose` opens a nested picker modal above the main supplier-order modal.
- Picker modal contract:
  - search field at the top;
  - debounce **300ms**;
  - search matches supplier **name** or **phone** (including extra phones);
  - list shows only **active** suppliers;
  - pagination at the bottom, **10** suppliers per page (`CompactPaginationPanel`);
  - list viewport shows **5 visible rows**; rows 6-10 on the same page scroll inside the list;
  - empty state when no active suppliers match the query.
- Selecting a supplier row fills the `Supplier` input with the supplier name, marks the field touched, and closes the picker.
- `Choose` and the picker are disabled when supplier-order content is locked (`isFormDisabled`).
- While `SupplierOrderModal` or nested supplier picker is open, background scrolling is fully blocked (page, document root, supplier-order table horizontal scroll, wheel/touch guard outside modal regions), matching supplier-order status menu behavior.
- Nested picker uses `supplier-order-inline-backdrop` with `overflow: hidden`; parent modal backdrop uses `modal-backdrop-scroll-locked`.

## Supplier Order Backdated Delivery and Status Persistence (2026-07-06)

This section documents supplier orders created with a **past `deliveryDate`** («задним числом») and how status / take-on-charge must behave after list refresh.

### Business intent

- A backdated delivery date is allowed on create/update; it is **not** rejected by validation.
- `overdue` is a **signal** that an unreceived `request` missed its planned delivery date.
- Once the operator advances the order manually (`ordered`, `approved`) or starts receipt (`partially_stocked`), the system must **not** roll the saved `status` back to `overdue` on the next list fetch.
- `Information` tab overdue analytics still use date-based rules and may count late open orders even when the row badge shows `ordered` / `approved`.

### `GET /supplier-orders` side effects (list refresh)

On every list fetch, backend runs in order:

1. `autoMarkZeroTotalOrdersWithoutPayment()`
2. `reconcileSupplierOrderStatuses()` — repairs open orders that already have `items[].receiptStatus = received` but still show a stale header status such as `overdue` or `approved`; applies item-based resolver (`partially_stocked`, `partially_completed`, `stocked`).
3. `autoMarkOverdueSupplierOrders()` — promotes only matching `request` rows to `overdue`.

`autoMarkOverdueSupplierOrders` candidates must satisfy **all** of:

- `status = request`
- `receiptStatus != received`
- no line item has `receiptStatus = received`
- `deliveryDate` (business day, `Europe/Kiev`) is before today

`autoMarkOverdueSupplierOrders` must **never** downgrade or overwrite:

- `ordered`, `approved`, `overdue` (manual or prior auto state after operator action)
- `partially_stocked`, `partially_completed`, `stocked`
- any order with at least one received line item

### Manual status changes on backdated orders

| Current badge | Operator selects | Expected result after refresh |
|---------------|------------------|-------------------------------|
| `overdue` | `ordered` | stays `ordered` |
| `overdue` | `approved` | stays `approved` |
| `request` (future date) | `ordered` | stays `ordered` |
| `request` (past date, untouched) | — | becomes `overdue` on next list fetch |
| any open | `stocked` on one row | `partially_stocked` until all lines are received |

- `PUT /supplier-orders/:id` with a manual status must persist; a success toast must not be followed by a silent revert on refetch.
- If the selected status equals the current status, the status window closes without an API call.

### Multi-item orders (2+ positions) — grouped table view (2026-07-06)

Scope: `Orders -> Supplier Order` table only. Warehouse receipts, Accounting payment queue, and linked sale/order card flows keep the existing item-scoped behavior.

#### Collapsed parent row (default)

- Supplier orders with **2 or more** line items render as **one collapsed parent row**.
- Parent row shows:
  - clean order number (`order.number || order.orderBaseId`) without `-1/-2` suffixes,
  - product summary (`N items` / localized equivalent),
  - aggregated quantity,
  - order `total`, `paid`, supplier, delivery date,
  - header `order.status` badge,
  - `paymentStatus`.
- Parent row includes an expand/collapse control; pagination still counts supplier orders, not visual table rows.

#### Parent interactions

- Clicking the parent order number opens `SupplierOrderModal` with **all line items** (`isItemScopedView = false`).
- Modal editability follows existing supplier-order lock rules:
  - editable while `paymentStatus = pending` and content is not receipt-locked (`request`, `ordered`, `approved`, `overdue`, etc.),
  - read-only after actual payment (`paid`, `without_payment`) or receipt/final closure.
- Clicking the parent status badge opens the manual status window for the whole order.
- Selecting `Stocked` on the parent row take-on-charges **all remaining** non-cancelled lines:
  - if no line is received yet and 2+ active lines remain -> one bulk `take-on-charge` call without `itemIndex`,
  - if the order is already partially received -> sequential `take-on-charge` per remaining active line.

#### Expanded child rows

- Expanding the parent reveals one row per line item.
- Child rows keep the current per-item behavior for product/qty/price/total and catalog navigation.
- Child number cells show the line position only (`1`, `2`, `3`, matching `SupplierOrderModal` item index labels).
- Item-scoped `SupplierOrderModal` still uses suffixed order numbers (`<orderNumber>-<itemIndex+1>`) internally.
- Child rows do **not** show status or payment badges (parent owns order-level state).
- Child order-level columns (`paid`, `supplier`, `deliveryDate`) render as `—`.
- Clicking a child order number opens the existing item-scoped `SupplierOrderModal` (`items: [selectedLine]`, `itemIndex` passed); take-on-charge / cancel-item behavior is unchanged.

#### Single-item orders

- Orders with exactly one line item keep the existing flat single-row layout (no expand control, no parent/child nesting).

#### Status and receipt workflow

- Header `order.status` remains order-scoped and is shown only on the parent/single row.
- Receiving one line on a multi-item order still sets `partially_stocked` (auto-only) until every active line is `received` or terminal.
- Cancelled lines are skipped by take-on-charge.
- UI success feedback:
  - full order received -> `orders.supplier.messages.success.stocked`
  - partial receipt on a multi-item order -> `orders.supplier.messages.success.partiallyStocked`

### Payment and finance on `overdue`

- `overdue` does **not** block take-on-charge, content editing (while still pending), or payment actions.
- Accounting payment queue and pay/issue-without-payment actions treat `overdue` the same as other open receipt-ready statuses (`approved`, `partially_stocked`, `partially_completed`, `stocked`).

### Implementation references

- Backend: `backend/src/domain/supplier-order/service.ts`
  - `reconcileSupplierOrderStatuses`
  - `autoMarkOverdueSupplierOrders`
  - `listSupplierOrders`
- Frontend status badge / partial stocked toast: `frontend/src/widgets/dashboard/ui/supplier-orders/SupplierOrdersWorkspace.tsx`
- Item-scoped modal take-on-charge: `frontend/src/widgets/dashboard/ui/orders/modals/SupplierOrderModal.tsx`

## Truncated Text Hover Tooltip

- Any visible value that is truncated with ellipsis because of limited column/card width must expose the full text on hover/focus.
- The tooltip must be a custom interactive tooltip, not only the native browser `title`, when the text is expected to be copied.
- The tooltip must remain open while the pointer moves from the truncated value into the tooltip.
- Tooltip text must be selectable so the operator can copy names, order numbers, serial numbers, notes, and other clipped values.
- The same behavior should be reusable across orders, sales, supplier orders, warehouse tables, accounting tables, and compact cards.
- Order number, client name, and client phone in the `Orders` / `Sales` tables expose a hover copy icon. The Orders device name does too; the S/N line and the Sales product name do not. Icon-only copy. A normal client-name click opens the client card over the current list (`page` stays `orders`). A rapid-sale row is not a client link. Number, phone, and device clicks stay unchanged. Kanban cards are unchanged. Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon) · [CLIENTS_RULES.md](./CLIENTS_RULES.md#client-card-tabs). Kanban cards: [REPAIR_KANBAN_SPEC.md — Card hover copy](./REPAIR_KANBAN_SPEC.md#card-hover-copy).

## Supplier Order Information Tab (2026-05-29)

- `Orders` has a fourth tab after `Supplier Order` named `Information`.
- `Information` is rendered by the same supplier-order workspace as `Supplier Order`.
- Access to `Information` follows supplier-order read access: `supplierOrders.view` or `supplierOrders.manage`.
- The `Information` tab reuses the supplier-order working set after current filters are applied:
  - search by number, product, supplier,
  - order status,
  - payment status,
  - inclusive delivery date range from the `Data` panel.
- The `Data`, `Search`, `Order status`, `Payment status`, and `Order from supplier` controls remain available on `Information`.
- The table column settings gear is hidden on `Information` because the analytics dashboard has no configurable table columns.
- The normal supplier-order table and pagination are shown only on `Supplier Order`.
- `Orders Information` (`ordersTab=supplierInformation`) provides permission-isolated **Repairs**, **Sales**, and **Procurement** analytics (`GET /reports/orders/{repairs,sales,procurement}` + `/details`), defaulting to trailing `last30` days (`Europe/Kiev`) with immediately preceding equal-length comparison deltas (disabled for `whole` all-time), clickable chart filtering, paginated drill-down to order/PO cards, and `.xlsx` export with a `Metadata & Definitions` sheet. It renders inside `.orders-workspace.orders-page` so the tab row sits flush on the card's top edge at the exact same distance under the topbar as Orders, Kanban, Sales, and Supplier Order without moving when switching tabs. Detail drill-downs use the unified `PaginationPanel` with page sizes (`10 | 30 | 50 | 100 | 200`, default 30) stored independently per subview in `project-goods.page-sizes` (`ordersInformationRepairs`, `ordersInformationSales`, `ordersInformationProcurement`). Changing page size resets current page to 1. All 14 analytical section cards across Repairs (5), Sales (4), and Procurement (5) are independently collapsible via accessible `h3 > button` headers (`aria-expanded`, `aria-controls`, right chevron). Initial visit defaults to expanded, with subsequent collapse states persisted per employee in `project-goods.analytics-collapsed-sections.<employeeId>`. In the collapsed state, subtitles and actions are concealed, and the body remains mounted in DOM (`hidden`) to preserve active queries and pagination state without layout animation.
- **Repairs** tracks open workload by status and technician, unassigned backlog, open aging (`0-3`, `4-7`, `8-14`, `15-30`, `30+`), structured completion counts & turnaround trends using `completedAt` / `statusTransitions` only (never `updatedAt` or localized text; legacy closures without `completedAt` are explicitly surfaced as untracked).
- **Sales** tracks gross/net revenue, discounts, units sold, AOV, structured `returnEvents` + returns, product/service mix, payment methods, and daily trends.
- **Procurement** tracks ordered/received/pending/cancelled units, spend, paid/outstanding, overdue orders, supplier comparison, product price min/max/avg/variation %, and structured receipt performance (`items[].receivedAt` / `stockedAt`).
- Orders capture immutable `costSnapshot` on first entry into stock-committed status (`repair`: `issued`, `issuedWithoutRepair`; `sale`: `paid`, `issued`). Product lines added without a purchase price persist `requiresCostAudit: true` (empty price is unknown; warehouse stock price or explicit `0` is known), and legacy orders infer eligibility from saved unknown-cost markers or `costAuditLog` entries.
- Product purchase cost audit via `PATCH /api/sales/:saleId/costs` (`(orders.manage | sales.manage) + finance.view`) works both before payment and after closure; `requiresCostAudit` remains `true` after completion so prices can be corrected with a reason. The API rejects audit requests for services or products outside the `requiresCostAudit` set, while service cost snapshots and report calculations remain intact.


## Orders Reports Tab (2026-11-12)

- `Orders` has a `Reports` tab (`ordersTab=ordersReports`, labels `Reports` / `Звіти`) immediately after `Information` (`supplierInformation`) in the canonical `ordersTabs` order. Deep link: `/?page=orders&ordersTab=ordersReports`. The Create-order card is not offered on this tab (same as Information). Renders in the `.orders-workspace.orders-page` shell with the tab row flush with the card border.
- Tab visibility matches Information: the employee can see it with repair/sales order read access (`orders.view`, `orders.manage`, `repairs.execute`, or `kanban.use`) **or** supplier-order read access (`supplierOrders.view` or `supplierOrders.manage`). No new permission is introduced. Per-subview isolation is identical to Information (Repairs / Sales / Procurement): a kind switcher only lists subviews the employee may see.
- Kind switcher: **Repairs** / **Sales** / **Supplier orders**. Mode switcher: **Register** / **Summary**. Copy lives under `orders.reports.*` (and `orders.tabs.ordersReports`) with EN+UK key parity, Ukrainian plural forms, and `грн` via `formatMoney` / `displayCurrencyCode`.
- Register is a wide, filterable, paginated table from `GET /api/reports/orders/table/{repairs|sales|procurement}`. Default period is trailing `last30` (`Europe/Kiev`); other periods are `last7`, `day`, `week`, `month`, `year`, `whole`, `custom`. Period bounds are applied in Mongo (`saleDate` for repairs/sales, `createdAt` for procurement) except `whole`, which has no date bound. Filters: `period` / custom `dateFrom`–`dateTo`, `status`, `masterId` (including `unassigned`), `managerId`, `clientId`, `q`, `lineName`, `supplierId`, `lineKind` (`product` | `service`), `paymentMethod` (`cash` | `non-cash` | `unpaid`), `unpaidOnly`, `overdueOnly` (procurement), `sort`, `page`/`pageSize` (default 30, UI options 10/30/50/100/200). Default sort is `intakeDate` / `saleDate` / `createdAt` descending. In register mode, the unified `PaginationPanel` is rendered below the table, followed by Grand Total. Changing page size resets current page to 1.
- Repair rows include intake, completed, and issued dates. `issuedAt` is the first `statusTransitions` entry whose `toStatus` is `issued` or `issuedWithoutRepair`. Sales rows include cash/non-cash payment breakdown from `paymentHistory` and returns count/amount. Procurement rows match Information procurement details (`displayNumber`, supplier, dates, status, payment/receipt status, overdue, units, totals, `stockedAt`).
- Register column ids (picker order; `defaultVisible` starred):
  - Repairs: `recordNumber*`, `clientName*`, `clientPhone`, `deviceName*`, `serialNumber`, `masterName*`, `managerName`, `status*`, `intakeDate*`, `completedAt`, `issuedAt`, `turnaroundHours`, `total*`, `discount`, `paid*`, `debt*`, `servicesCount`, `productsCount`.
  - Sales: `recordNumber*`, `clientName*`, `managerName`, `status*`, `saleDate*`, `units*`, `gross`, `discount`, `net*`, `paid*`, `paidCash`, `paidNonCash`, `returnCount`, `returnAmount`.
  - Procurement: `displayNumber*`, `supplierName*`, `createdAt*`, `deliveryDate*`, `status*`, `paymentStatus`, `receiptStatus`, `isOverdue*`, `orderedUnits`, `receivedUnits`, `total*`, `paid*`, `outstanding*`, `stockedAt`.
- Finance columns (`knownCost`, `knownProfit`, `marginPct`, `isIncomplete`, `missingCostCount`) apply to **repairs and sales only**. The server includes them only when the employee has `finance.view`; otherwise those keys are omitted entirely. Procurement never has finance fields, even with `finance.view`. In the UI they appear in the column picker only with `finance.view`, off by default, and are user-toggleable.
- Summary mode supports one or two `groupBy` levels with server-computed aggregates (count, totals, paid, debt, average turnaround, plus cost/profit with `finance.view` on repairs/sales) and a grand-total row. Summary tables have no pagination; Grand Total is rendered directly beneath the summary table. An empty `groupBy` defaults to `status`. Kind-sensible options: repairs `master, status, manager, client, day, week, month, product, service`; sales `status, manager, client, day, week, month, product, service`; procurement `supplier, status, day, week, month, product`. Clicking a group drills into the register using the group's `filters` (ids, status, custom period for day/week/month, and exact `lineName`+`lineKind` for product/service — not the free-text search box). An active `lineName` is shown as a clearable chip.
- Export: `GET /api/reports/orders/table/{kind}/export` returns all matching register rows in batches of 1000 via `cursor` (no row cap), including when the UI is in summary mode (`/export` still pages items; the frontend requests `mode=register` for those batches and builds the Summary sheet from the current groups tree). The frontend loops every batch with a progress indicator and Cancel, then builds a workbook via shared `report-excel.ts` (visible columns in the user's order, a Summary sheet in summary mode, a Metadata sheet with filters, template name, generated-at, and coverage warnings). Filenames are ASCII (`orders-reports-{kind}-{mode}-YYYY-MM-DD.xlsx`, using the report `generatedAt` date).
- Presets reuse `ScenarioManagerBar` with scenario domain `ordersReport` (permission = the same tab permissions, 50-cap, private per employee, `horizonDays` default 30) storing kind, mode, filters (including `lineName`), columns and order, `columnsByKind`, groupBy, and sort. Last-used settings persist in `localStorage` (`project-goods.orders-reports-settings`); **Reset** clears that key and returns to defaults without wiping stored page-size preferences in `project-goods.page-sizes` (`ordersReportsRepairs`, `ordersReportsSales`, `ordersReportsProcurement`).

