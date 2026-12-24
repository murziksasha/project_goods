# Order Card Rules

Related: [ORDER_FLOW.md](./ORDER_FLOW.md) · [SALE_CARD.md](./SALE_CARD.md) · [WAREHOUSE_FLOW.md](./WAREHOUSE_FLOW.md) · [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md) · [index](./README.md)

## Header

- Repair order cards and sale cards share the same header shell (`order-detail-header`).
- Header actions order: `Status` dropdown, `Create order`, close (`x`).
- `Create order` reuses the toolbar entry flow:
  - repair card opens `Create order -> Repair order`;
  - sale card opens `Create order -> Sales order`;
  - requires `orders.manage`; without permission the control stays visible but disabled with the denial tooltip.
- Clicking `Create order` closes the current detail card and opens the create-order page (`createOrder` query param, `saleId` cleared).

### Header Layout (Responsive)

- Desktop: title block on the left; actions stay on one row (`Status` + `Create order` + close).
- `<=1024px`: header wraps; actions row spans available width; status select and button group shrink before overflowing.
- `<=720px`: header stacks vertically; status select becomes full width; `Create order` and close share one row (`Create order` grows, close stays fixed `32px`).
- `<=480px`: same stack as `720px` with tighter title/action spacing; long `Create order` labels may wrap inside the button.
- Breakpoint family matches `create-order-header-actions` / `SALE_FLOW.md` rapid-sale header rules so order and sale surfaces behave consistently on tablet and phone.

## Main Information

- Phone dial-target formatting is defined in [UI_DESIGN_SYSTEM.md — Dial links in opened repair and sale cards](./UI_DESIGN_SYSTEM.md#dial-links-in-opened-repair-and-sale-cards).
- Hover copy is available on the header order number and Client, Device, Phone, S/N, Manager, and Issued values. Phone text is a native `tel:` link. A click on the client name opens the client card over this order. The page stays `orders`, `saleId` stays, and `clientCard` is added. The copy icon still only copies. Saving that client updates the name, phone, and status shown here and does not reset an unsaved Device, S/N, or master. Shared interaction, clipboard payloads, draft/read-only behavior, and placeholders: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon). Overlay rules: [CLIENTS_RULES.md](./CLIENTS_RULES.md#client-card-tabs).
- Accepted device is stored and displayed only in `Main information` (`Device` + `S/N`).
- Accepted device must not be auto-added to `Products`.
- `Device` is shown as a compact change control in repair order cards.
- `Change` near `Device` opens a modal based on active `Clients goods` (`client-devices`) for current client.
- Empty device search lists the current client's active `Clients goods` rows from the loaded collection.
- A typed device query (2+ characters) uses global `GET /client-devices?query=` (`searchText`). `PUT` and merge refresh `searchText`, so a device renamed in `Clients goods` is found by its new name. Rows last written before that refresh need `npm run backfill:client-device-search-text --prefix backend` before the new name matches. This is not the `Device #1` lookup: that field filters the full list by current `name` and does not read `searchText`.
- Modal allows selecting an existing client device or creating a new one, then applying it to the order-card draft.
- Each listed client device also has an `Unbind` action:
  - if the device is not used in orders/sales (`canRemove = true`), unbind deletes the `client-devices` record after confirmation;
  - if the device is used in orders/sales, unbind deactivates it (`isActive = false`) after confirmation;
  - unbind does not apply the device name to the order-card draft.
- Existing client-device editing remains in `Clients goods`; the order-card modal does not update existing device records.
- Applying a device can optionally clear the order-specific `S/N`; preserving `S/N` is the default.
- `Clients goods` stores unique device names per client (case-insensitive).
- Uniqueness is enforced by canonical `nameKey` (trim + collapsed spaces + lowercase). `PUT` persists that key with the rename, so the stored key matches the name on screen.
- Different clients may have the same device name.
- `Clients goods` does not store or bind `S/N`.
- On `Save changes`, selected `Device` is persisted to the order snapshot/history.
- If a device with the same canonical name already exists for this client, system reuses that record (no duplicates).
- `S/N` may be empty and can be added later.
- `S/N` is stored in order card snapshot/history and used as suggestion for repeat requests of the same client/device.
- Empty `S/N` is a valid value and must not block `Save changes` (including status-only updates).

### Kit (2026-11-18)

Updated 2026-11-18 (chips UX; the earlier pencil / Cancel / Save editor is removed).

- Repair cards show a **Kit** row under `S/N`: one chip per item. Editable cards
  show `×` on each chip and a small input with a `+` button at the end of the row;
  Enter in the input also adds. Chips wrap onto new lines; the row stays inside
  the two-column card grid (the markup has no nested `<div>`, because
  `.order-detail-list div` turns every nested div into a 120 px / 1fr grid —
  that was the cause of the squashed Save button and missing `+` / `×`).
- Adding: typed text is trimmed and split by commas; empty items and
  case-insensitive duplicates are ignored. Max 20 items × 80 characters; the
  input and `+` are disabled at the limit or when the input is empty.
- After `+` or Enter the caret returns to the kit input when the input is usable and focus is still inside the control, including after a failed card save (restored text). `×` does not move focus.
- **Each add / remove saves immediately**: `PATCH /sales/:id/workspace` with the
  whole `kit` list plus ONE system timeline entry (Live feed / order history):
  - add: `"{author} added to kit: X."` (uk: `"{author} додав комплект: X."`; several
    items typed at once → `X, Y` in one entry);
  - remove: `"{author} removed from kit: X."` (uk: `"{author} видалив з комплекту: X."`).
- The change is optimistic. While the request runs the controls are disabled; on
  failure the chips revert, typed text returns to the input and the error toast
  is shown (`orders.messages.errors.failedSaveKit` or the server message).
- Read-only cards (`isContentLocked`: not editable status or read-only access)
  show chips without `×` and without the input, or `No kit` (uk:
  `Без комплекту`). Hover copy copies the comma-joined text.
- Legacy data, display only (no migration): kit items containing commas (one
  string such as `"ЗП, сумка"`) and, when the `kit` field is empty, `(kits: …)`
  from the system note are split by commas into chips. The list is stored in
  `kit` only after the user adds or removes an item.
- Kit changes need the normal order-manage permission; kanban, away-status and
  chat-only shortcuts reject patches that change `kit`.

## Status And Issued

- Status in card is draft-only until `Save changes`.
- Repair status set includes shared parking status `away` (`Away` / `Відсутній`), last Kanban column after `paid`. Spec: [ORDER_FLOW.md](./ORDER_FLOW.md#shared-status-away-2026-09-15) · [REPAIR_KANBAN_SPEC.md](./REPAIR_KANBAN_SPEC.md#status-away).
- `Issued` employee is set only when saved status is one of:
  - `issued`
  - `client rejected`
  - `issued without repair`
- For any other saved status (including `away` and `paid`), `Issued` employee is cleared.
- **Save changes** to `away` does not open the payment modal and does not commit stock. The card stays editable.
- **Save changes** to `issued` or `paid` while `To pay > 0` opens the same **Accept payment** modal as the Orders list / Kanban status dropdown. Device / S/N / master are persisted first if dirty; status stays unchanged until a modal issue/paid action. `Issue without payment` still requires attached products to be fully paid.
- If `To pay = 0`, **Save changes** persists `issued`/`paid` without the payment modal.
- If product line items still have bound warehouse serials, saving status `client rejected` or `issued without repair` is blocked until the client is refunded for those serials and the serials are returned/unbound to stock.
- Before **Save changes** persists status `issued` when `To pay = 0`, if any product line (not the repair device placeholder) has no warehouse `serialNumbers`, show a confirm alert (`orders.serialIssueWarning.*`) listing those product names. **Cancel** does not persist. **Continue** saves `issued` as today. Service-only cards skip the alert. When `To pay > 0`, skip this card alert — the payment modal shows it on **Accept and issue**. List / Kanban status `Issued` already open the payment modal.

## Live Feed

- Status changes and system actions are logged to `Live feed`.
- `Live feed` composer (`Comment` + `Add`) is fixed at the bottom of the panel and requires `orders.chat`.
- System-generated messages use gray text.
- Manually entered comments use green text and are allowed only for employees with `orders.chat`.
- New timeline entries store explicit source: `manual` for composer comments and `system` for generated actions. Legacy entries without source keep the existing message-text fallback.
- Messages are grouped by date with separator lines in the format `-------------- DD/MM/YYYY-------` (e.g. `-------------- 28/06/2026-------`) shown above each day's entries in the live feed.
- **History is append-only (2026-12-03).** Live feed / order history is never overwritten: each action sends only its new entry, the server adds it with `$push`, and entries already stored are never removed or replaced, even when a window holds a stale card or a compact list row without the timeline. Comments sent at the same time from several windows are all kept (manual `kind: 'manual'` comment-only saves skip the version check; `userNote` changes and `system` entries are version-checked). Spec: [STATE_MANAGEMENT.md → Sale write concurrency](./STATE_MANAGEMENT.md#sale-write-concurrency).
- **Multi-window edits.** Every other card save (line items, status, master, note, kit, payment) is version-checked. When another window changed the order first, the save is rejected (409), the card reloads the latest version and shows the conflict message; the user repeats the action. The add-item row keeps the typed name/price until the save succeeds. Open cards refresh on live events from other windows.
- **Adding items (2026-12-03).** Every add path in the line-items panel (the add row via **Add** / Enter, and the quick add of a serialized stock unit picked from a product suggestion) waits for the save: the input is cleared only after a successful save (`onAddLineItem` resolves `true`); on failure or 409 the typed name / price / search stay in the row; repeat clicks or Enter while the add is still saving are ignored (no duplicate lines). Spec: [STATE_MANAGEMENT.md → Frontend rules](./STATE_MANAGEMENT.md#frontend-rules-multi-window).

## Products Section

- `Products` section contains only attached products/parts/services used for the order work.
- **Expand rules (repair order card, all users):**
  - No product line items → **collapsed** by default (localStorage `productsOpen` may open when empty).
  - ≥1 product line item → **expanded for every user** (overrides localStorage `productsOpen: false`).
  - When the first product line is added while the card is open, Products opens immediately.
- **Section header summary (`Products` and `Services`):** when the section has line items, the collapse header shows collapsed quantity (`×N` = sum of `quantity`) and the pre-discount line total (`sum(price × qty)`, `formatCurrency`). Empty sections keep title + chevron only. Amounts are **not** reduced by order discount; they sum to Payment `Repair cost` (`getOrderBaseTotal`). Discount stays only in Payment.
- Sale cards keep Products open by default (see [SALE_CARD.md](./SALE_CARD.md)).
- Add-row product input placeholder: `Name, serial or article` (`orders.detail.lineItems.addProductPlaceholder`).
- Product search in the add-row input uses `buildOrderDetailProductSuggestions` (card-specific rules; see [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md)). A serial/article row is offered only when that unit would be visible in Stock balances and `GET /sales/occupied-serials` does not list its serial. If that request fails, serialized suggestions are omitted. Dismiss without select applies to product and service add-row lists.
- Lookup must **never** match `note` on stock or catalog rows.
- Serial/article query (exact or partial) shows warehouse stock suggestions only (`serialNumber`, `article`); all other queries show `catalog-products` by `name` only.
- Stock suggestion rows show **warehouse name in bold**, then `price / article / serial / availability`; catalog rows show `price / Product List`.
- Selecting a stock suggestion that has a `serialNumber` immediately adds one atomic row (`quantity = 1`, `productId`, bound `serialNumbers[]`).
- Selecting a catalog suggestion or a stock suggestion without `serialNumber` pre-fills the entry row; operator confirms with `Add product`; serial binding uses the `Serials` modal.
- Product add-row grid matches the line-items table columns (`Name | Serial | Price | Qty | Warranty | Action`); the name input stretches to the full Name column; Serial column is a spacer in the add-row.
- Desktop line-item grid (above `720px`, including the `721–1024px` table that scrolls horizontally):
  - Products (`.order-detail-table-wide-product`, and the collapsed group-header fallback `.order-line-item-group-header-collapsed`): `Name minmax(0, 1fr) | Serial 150px | Price 156px | Qty 96px | Warranty 120px | Action minmax(124px, auto)`.
  - Services (`.order-detail-table-wide-service`, no Serial column): `Name minmax(0, 1fr) | Price 156px | Qty 96px | Warranty 120px | Action minmax(124px, auto)`.
  - Price stays `156px` so the column header keeps the retail/wholesale toggle on one line beside the Price label (product R/W, service R/W1/W2). The price stepper on existing rows and the add row is left-aligned in that cell and capped at `120px`. Qty cells use `6px` horizontal padding, so the qty stepper is about `84px`. Collapsed group unit price and quantity stay in those columns, left-aligned with the steppers, and the currency string is not max-width capped.
  - At `≤720px` the table stacks into cards. Price and qty inputs are the full width of the card.
- Price entry uses `ProductSalePriceField` in `compact` mode (R/W above stepper, no duplicate **Price** label under the table header). Price `+/-` buttons use the global 1 UAH step (`PRICE_STEPPER_STEP`); see `SALE_FLOW.md` §Price Stepper.
- Service add-row and focused existing service lines use the Services price **column header** for **R / W1 / W2** when the catalog service has wholesale options. See [SALE_FLOW.md](./SALE_FLOW.md#service-wholesale-price-toggle).
- Catalog suggestion selection with matching selectable warehouse stock by `name` resolves to stock pre-fill (`selectedProductId` for retail price and R/W when wholesale is configured) via `findSelectableStockProductByName`, using the same Stock balances and `GET /sales/occupied-serials` gate as serial search. Catalog-only rows stay unchanged when no stock match exists. When the operator confirms `Add product` with `qty > 1`, the saved line item omits `productId` until serial binding; after bind/split each row becomes atomic.
- Accepted repair device is not a product line item.
- Clearing a product row `Price` input while editing must not remove the product line item; explicit `Remove` remains the only row-removal action.
- Serialized warehouse products attached to an order follow the same atomic row rule as sales: one bound stock serial is stored as one product line item with `quantity = 1`, one `serialNumbers[]` value, and matching `productId`.
- If `k` serials (`0 < k <= quantity`) are bound to a multi-quantity product line, the card splits them into `k` atomic product rows (one per serial, preserving `catalogProductId`, price, and warranty) and keeps any unbound remainder (`quantity - k > 0`) as an unbound product row without `productId` or `serialNumbers`. Clearing all serials (`k = 0`) keeps the row unbound with its original `quantity` intact.
- **Identical product grouping (repair and sale cards):**
  - Persistence stays atomic: 2+ of the same product remain separate `lineItems[]` rows (especially one serial per row).
  - UI groups rows that share `catalogProductId`, or the same normalized name when catalog id is missing (`groupProductLineItems`).
  - Groups of 2+ start **collapsed**.
  - **Expanded state**: Group header displays product name on the left and a summary meta on the right mirroring section headers (`.order-detail-collapse-meta` with `.order-detail-section-summary`): `×N` quantity count, formatted group total amount (`sum(price × qty)`), and expand icon `⌃`.
  - **Collapsed state**: Table row displays:
    - Name column: Product name + `×N`.
    - Serial column: Empty spacer.
    - Price column: Shared unit price when all items have identical unit prices; em dash `—` when unit prices differ.
    - Qty column: Total quantity (`totalQuantity`).
    - Warranty column: Empty spacer.
    - Action column: Group total amount formatted alongside the collapse icon `⌄` (`.order-line-item-group-total` + chevron).
  - Serial / warranty / per-row actions stay hidden while collapsed. Expand to edit/bind/remove each line.
  - Singles stay as flat rows (no group header).
  - Adding a new matching line to an already-open card auto-expands that group. Switching to another card resets groups to collapsed.
  - Services are not grouped.
  - Print forms group the same products **only when unit price also matches**; spec: [PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md#line-items-grouping-products).
- Clicking a product line item name opens the shared product model modal for `lineItems[].name`.
- The product model modal is exact-name only, shows warehouse stock summary, and saves shared stock-row fields to matching `Product` rows only.
- In that modal's `Purchase by serial` table, columns are `Serial # | Purchase | Receipt date | Supplier order | Client order`. `Latest` marks the newest receipt batch and red `Reserved` marks units already bound on another order. Serials bound only on the opened card stay unmarked, and that card's number is still shown. Serial #, supplier-order number, and client-order number have the hover copy icon; supplier-order click still opens the related supplier-order modal, and client-order click opens that card. Same rules: [WAREHOUSE_FLOW.md §4.4](./WAREHOUSE_FLOW.md#44-product-model-detail-modal) and [Client order and issued stock (2026-11-15)](./WAREHOUSE_FLOW.md#client-order-and-issued-stock-2026-11-15).
- Serial binding/removal controls keep their existing behavior and are separate from opening the product model modal.
- **Serial bind modal** (Products action column → `Serials`): warehouse dropdown + `Auto-select oldest` (oldest `purchaseDate`, fallback `createdAt`, selected warehouse only, up to line qty). Occupancy spec: [WAREHOUSE_FLOW.md §4.3.0](./WAREHOUSE_FLOW.md#430-bind-modal-occupancy-opened-repair-and-sale-cards). Changing warehouse clears selections not visible in the new warehouse. Candidate row (purchase price + supplier-order number, hover copy, click opens existing supplier-order modal): [WAREHOUSE_FLOW.md §4.3.2](./WAREHOUSE_FLOW.md#432-bind-modal-candidate-row-purchase-price--supplier-order).

## Payment And Discount

- `Payment` block in order card contains:
  - `Repair cost`
  - `Discount`
  - `Paid`
  - `To pay`
- `Discount` is editable in the right `Payment` panel of the card **and** in the `Accept payment` modal. Both use the same control.
- After a successful modal action (`Accept to cashbox`, `Accept and issue`, or `Issue without payment` / paid equivalent), the payment modal closes automatically.
- `Print` from the payment modal opens the print flow only and keeps the payment modal open.
- `Discount` supports two modes:
  - `%` (percentage from Repair cost) — **default** when discount value is `0` or mode is missing/invalid
  - `₴` (fixed amount in currency)
- Discount mode toggle is available from both controls (card and modal):
  - round badge next to the `Discount` label
  - mode button inside the discount input field (right side)
- Both controls call the same toggle logic and stay in sync.
- Discount reduces final order amount before `To pay` calculation.
- `To pay` formula:
  - `max((Repair cost - Discount) - Paid, 0)`
- Discount is persisted in sale/order workspace and reused across card and payment modal views. Changing discount in the modal updates `To pay` and the payment amount immediately.
- In `Accept payment` modal, `Amount` stepper uses a 1 UAH step that preserves kopiykas (`step={1}`, `precision={2}`, trailing zeros kept). From `888.30`, minus steps to `887.30` and plus returns to `888.30`.
- The live remainder next to `Amount` (`To pay`): calculates `roundMoney(remaining) - roundMoney(entered amount)`, floored at 0, and displays as two digits and a comma without currency suffix (`0,30`, `1,00`, `0,00`). Empty or unfinished input counts as 0, showing the full balance.
- `Refund to client` availability for repair orders:
  - NOT allowed when status is `issued`, `client rejected`, or `issued without repair`.
  - For all other repair statuses, refund modal can be opened.

## Notes

- Repair order cards and sale cards share the same collapsible `Notes` panel (`order-detail-note`).
- **Default expand rules (all users, data-driven):**
  - Empty `userNote` → **collapsed** by default (system `note` alone does **not** force open).
  - Non-empty `userNote` (any operator wrote text) → **expanded for every user** who opens the card. Overrides localStorage `noteOpen: false`.
  - When `userNote` becomes non-empty while the card is open (save/sync), the panel opens immediately.
  - Manual toggle still works; with empty `userNote`, later opens may restore `noteOpen` from localStorage key `project-goods.order-detail-sections`.
- Section header uses compact collapse indicators (`⌃` / `⌄`), same as `Products` / `Services`.
- When expanded, a pencil button (`toolbar-square-button`) appears on the right; it is shown only when the card is editable (`isOrderEditableStatus` and not `isReadOnly`).

### System note (`note`)

- Written automatically on repair order creation from `Create order` fields. Typical lines (non-empty only):
  - `(kits: …)` — legacy only: orders created before 2026-11-18 stored the kit here; new orders store it in the `kit` field ([Kit](#kit-2026-11-18))
  - free-text issue from client
  - external view (repair only)
  - `Service: …`
  - `Flags: …` (e.g. urgent repair)
  - `Manager: …`
  - `Master: …` (repair only)
  - `Type: repair`
- Rendered in **gray** (`#5e7188`), read-only in the card.
- Must not be edited from the card UI.
- Presence of system note alone never auto-expands the Notes panel.

### User note (`userNote`)

- Operator-added text, stored separately from system `note`.
- Rendered in **light blue** (`#2d8ae3`).
- Editable via pencil → inline textarea → `Save note` / `Cancel`.
- Max length: 500 characters.
- Persisted with `PATCH /sales/:saleId/workspace` (`userNote` plus one `system` timeline entry `{{author}} updated note.`); version-checked via `expectedUpdatedAt`. On failure or `409` conflict, the edit textarea and entered draft stay open so the operator can retry after the card reloads.
- Editable only in repair statuses allowed by `isOrderEditableStatus` (same rule as other card edits).
- Any non-empty value forces Notes open globally (shared sale field; not per-browser preference).

### Empty state

- If both system `note` and `userNote` are empty, show `No notes for this order yet.`

## Loading, Error, And Mobile States

### Loading skeleton

- When `saleId` is selected but the sale record is not yet in the workspace list, render `OrderDetailCardSkeleton` instead of an empty gap.
- Skeleton mirrors header (title, status, action) and two main panels; `aria-busy="true"` with `orders.detail.loadingCard`.
- Shimmer uses design tokens (`--bg-panel-muted`, `--bg-panel-elevated`).

### Save failure

- `Save changes` failures show **both** a toast (existing `onError`) and an inline `.inline-field-error` under the save button.
- Status validation blocks show inline hint under the status `<select>` via `aria-describedby` + `role="alert"`.
- Inline text clears when the operator edits main-info draft fields.

### Mobile QA breakpoints

- **1024px:** collapse toggles for Main information and Live feed; `aria-expanded` on section headers.
- **720px:** header stacks; status select full width; Create order + close share one row.
- **480px:** tighter spacing; long action labels may wrap inside buttons.
- Reference capture list: [`frontend/screenshots/README.md`](../frontend/screenshots/README.md).

### Accessibility

- Status `<select>`: `aria-label`, `aria-describedby` when blocked.
- Collapse section buttons: `aria-expanded`; icon marked `aria-hidden`.
- Tier toggle (`ProductSalePriceTierToggle`): `aria-pressed`; Arrow Left/Right switches R/W inside the group.
- Design tokens and component catalog: [`UI_DESIGN_SYSTEM.md`](./UI_DESIGN_SYSTEM.md).

### Line-item costing & product purchase cost audit (2026-11-12)

- Service items with `costMethod = time_rate` expose an inline `Minutes` (`recordedMinutes`) input inside the line item name cell (operational input allowed without `finance.view`, locked after cost snapshot commit unless authorized). Service costing remains active in financial reports and is not edited via the card `Audit` modal.
- In the `Payment` panel, an `Audit` button renders immediately to the right of `Accept payment` (`Paid`) when the repair order contains at least one `Products` line item added without a purchase price (`requiresCostAudit: true`, or legacy unknown-cost / previously audited product lines) AND the employee has BOTH `orders.manage` AND `finance.view`.
- `Audit` is available both before payment/closure and after payment/issue (even when the rest of the card is read-only). `requiresCostAudit` remains `true` after cost completion so recorded prices can still be corrected with a reason.
- The yellow missing-cost warning banner, `Known Cost Total`, and `Draft Estimate` / `Committed Snapshot` badges are not shown inside the order card; incomplete-cost tracking remains active in financial reports.
- `OrderCostAuditModal` opens in a full-page portal above the sidebar/topbar with pinned header and footer and internal scroll for the product list; it displays only audit-eligible products, sends only modified rows via `PATCH /api/sales/:saleId/costs`, accepts explicit `0` as a known zero cost, and requires an audit reason (`>= 2` chars) when correcting or clearing an already recorded price.
- Catalog service costing defaults (`costMethod`, `fixedCost`, `hourlyCost`, `defaultDurationMinutes`) are configurable in `ServiceCatalogForm`, `CatalogServiceModal`, and `OrderDetailCatalogServiceEditorModal`.
