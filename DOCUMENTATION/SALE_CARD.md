# Sale Card Rules

Related: [SALE_FLOW.md](./SALE_FLOW.md) · [ORDER_CARD.md](./ORDER_CARD.md) · [WAREHOUSE_FLOW.md](./WAREHOUSE_FLOW.md) · [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md) · [index](./README.md)

## Main Information Hover Copy

- Phone dial-target formatting is defined in [UI_DESIGN_SYSTEM.md — Dial links in opened repair and sale cards](./UI_DESIGN_SYSTEM.md#dial-links-in-opened-repair-and-sale-cards).
- Hover copy is available on the header sale number and Client, Phone, Created order, and Issued order values. Phone text is a native `tel:` link. A click on the client name opens the client card over this sale. The page stays `orders`, `saleId` stays, and `clientCard` is added. The copy icon still only copies. Shared interaction, clipboard payloads, read-only behavior, and placeholders: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon). Overlay rules: [CLIENTS_RULES.md](./CLIENTS_RULES.md#client-card-tabs).

## Rapid Sale Display

- Rapid sales (`isRapidSale: true`) are created from the compact rapid-sale modal (full creation UX: [SALE_FLOW.md](./SALE_FLOW.md#rapid-sale-2026-06-24-ux-updates-2026-06-30)) and may still be opened later as a normal sale card from the sales list.
- Creation-time retail/wholesale selection happens in the **product entry row** (`ProductSalePriceField`, R/W badges in the Price label) and the **service entry row** (`ServiceSalePriceField`, R/W1/W2 when wholesale options are set). Post-add price edits use the pinned **draft items table** (plain `NumberStepper` per line before `Issued`). After the sale exists, line-item price rules follow the normal sale card sections below. Service wholesale on the opened card lives in the Services price column header (same pattern as product R/W).
- In the sales list client column only, rapid sales display `Rapid sale` instead of the linked system client name; phone shows `-`. Product labels, serials, and item search follow [SALE_FLOW.md → Sales List Columns](./SALE_FLOW.md#sales-list-columns-orders---sales).
- Client card link is disabled in the list for rapid sales (`isRapidSaleClientLinkDisabled`).
- Inside an opened sale card, client fields continue to use stored system-client snapshot data (not the `Rapid sale` list label). Clicking that client name opens the orders client-card overlay and does not switch to the Clients menu.
- Post-create edit from the sales list (including after **Accept to cashbox** without issue) follows normal sale-card field rules; see [SALE_FLOW.md → Opened Rapid Sale Card](./SALE_FLOW.md#opened-rapid-sale-card-post-create-edit).

## Service-Only Sales

- A sale may contain only service line items (no product rows). This is valid for both `Create order -> Sales order` and `Rapid sale`.
- Sales list labels and item search follow [SALE_FLOW.md → Sales List Columns](./SALE_FLOW.md#sales-list-columns-orders---sales). Opened-card product titles retain their existing `getSaleProductName` fallback to the first service when no product snapshot or product line exists.

## Sections And Defaults

- Sale card uses two collapsible line-item sections:
  - `Products`
  - `Services`
- Default state for sale card:
  - `Products`: open
  - `Services`: collapsed when there are no service lines
- **Services expand (all users):** ≥1 service line item → Services **expanded for every user** (overrides localStorage `servicesOpen: false`). Opens live when the first service is added.
- Manual expand/collapse still writes localStorage (`project-goods.order-detail-sections`); empty-section defaults use stored preference when no force-open rule applies.

## Collapse Headers

- Section headers use compact collapse indicators (`⌃` / `⌄`).
- Header interaction toggles only current section.
- `Products` / `Services` headers show `×N` + pre-discount line total when the section has lines (same rule as [ORDER_CARD.md](./ORDER_CARD.md#products-section)).

## Line Items Table

- Table columns:
  - Products: `Name | Serial | Price | Qty | Warranty | Action`
  - Services: `Name | Price | Qty | Warranty | Action`
- Track sizes match the opened repair card. Price stays `156px` for the header retail/wholesale toggle, the price stepper is capped at `120px` inside that column, and Qty is `96px`. See [ORDER_CARD.md → Products section](./ORDER_CARD.md#products-section). At `≤720px` the same panel stacks into cards.
- A sale created from `Sales order` shows that same unit price in the `Price` column (see [SALE_FLOW.md §Price Transfer From Create Form To Sale Card](./SALE_FLOW.md#price-transfer-from-create-form-to-sale-card-2026-05-20)).
- The `Products` header `×N` amount stays `sum(price × qty)`.
- Product and service rows use unified `Remove` action label.
- Exception: for `issued` sale with bound serials, product row action switches to `Return`.

## Add Line Item UX

- Entry controls stay in one fixed row.
- Search suggestions are shown below the row while the add-row lookup is active. Click outside the list / Escape hides them without applying a row; they return only after the operator edits the field ([SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md#dismiss-without-select-rule)).
- Suggestion list has fixed max height and internal vertical scroll.
- Long suggestion result sets must not shift `Price/Qty/Warranty/Add` controls.

## Product Entry

- Add-row product input placeholder: `Name, serial or article` (`orders.detail.lineItems.addProductPlaceholder`).
- Product suggestion selection pre-fills line values and stores selected `productId` or `catalogProductId`.
- Manual value entry is still allowed.
- Lookup in an existing sale card add-row input uses `buildOrderDetailProductSuggestions` (card-specific rules; see [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md)).
- Lookup must **never** match `note` on stock or catalog rows.
- Serial/article query (exact or partial) shows warehouse stock suggestions only; product-name query shows `catalog-products` by `name` only.
- Stock suggestion rows must show warehouse name in bold and whether the stock row is free, already linked to the current order, linked to another order, or unavailable because it has no free stock.
- Only active/free stock rows may be selected from stock suggestions.
- Stock suggestion click with a bound `serialNumber` auto-adds one atomic product row; catalog suggestion click or stock suggestion without `serialNumber` pre-fills the entry row and waits for `Add product`; serial binding uses the `Serials` modal.
- In create-order sales flow, clicking the name of an already selected product row opens the shared product model modal; suggestion clicks still only select products.
- In an existing sale card, clicking a product line item name opens the same exact-name product model modal for `lineItems[].name`.
- That modal's `Purchase by serial` table is `Serial # | Purchase | Receipt date | Supplier order | Client order`. `Latest` marks the newest receipt batch and red `Reserved` marks units bound on another order (not this card). This card's number is still shown. Serial #, supplier-order number, and client-order number have the hover copy icon; supplier-order click still opens the related supplier-order modal, and client-order click opens that card. Spec: [WAREHOUSE_FLOW.md §4.4](./WAREHOUSE_FLOW.md#44-product-model-detail-modal) and [Client order and issued stock (2026-11-15)](./WAREHOUSE_FLOW.md#client-order-and-issued-stock-2026-11-15).
- The modal updates matching stock `Product` rows only and never creates missing stock or updates `CatalogProduct`.

## Identical Product Grouping

- Display-only grouping in `Products` (same helper as repair cards: `groupProductLineItems`). Data rules below are unchanged.
- Group key: `catalogProductId` when present, else normalized `name`.
- 2+ matching rows start collapsed.
- **Expanded state**: Header shows product name on the left and a summary meta on the right mirroring section headers (`.order-detail-collapse-meta` with `.order-detail-section-summary`): `×N` quantity count, formatted group total amount (`sum(price × qty)`), and expand icon `⌃`.
- **Collapsed state**: Table row displays:
  - Name column: Product name + `×N`.
  - Serial column: Empty spacer.
  - Price column: Shared unit price when all items have identical unit prices; em dash `—` when unit prices differ.
  - Qty column: Total quantity (`totalQuantity`).
  - Warranty column: Empty spacer.
  - Action column: Group total amount formatted alongside the collapse icon `⌄` (`.order-line-item-group-total` + chevron).
- Serial / warranty / per-row actions stay hidden while collapsed. Expand to edit/bind/remove each line.
- Single distinct products stay as flat rows.
- Adding another matching line while the card is open auto-expands that group.
- `Services` is not grouped.
- Print forms group the same products **only when unit price also matches**; spec: [PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md#line-items-grouping-products).

## Serialized Product Rows

- Serialized warehouse products are atomic in sale card data:
  - one sold serial number = one `lineItems[]` product row
  - serialized row must have `quantity = 1`
  - serialized row must have exactly one `serialNumbers[]` value
  - `lineItems[].productId` must reference the stock `Product` with the same `serialNumber`
- Selecting a product suggestion by serial number must immediately add an atomic product row with `quantity = 1` and `serialNumbers = [serial]`.
- Direct `Qty` changes are blocked for product rows that already have a bound serial number.
- To sell two units of the same serialized model, the operator must bind/add two concrete serial numbers; data is persisted as two product rows, not as one row with `quantity = 2`.
- If a non-serialized product row has `quantity > 1` and the operator binds `k` serial numbers (`0 < k <= quantity`), the save flow splits it into `k` atomic rows (one per selected serial, preserving `catalogProductId`, price, and warranty) and preserves any unbound remainder (`quantity - k > 0`) as an unbound product row without `productId` or `serialNumbers`. Clearing all serials (`k = 0`) leaves the row unbound with its original `quantity` intact.
- Catalog/name pre-fill may keep `selectedProductId` for price hints, but `Add product` with `qty > 1` must persist the line without `productId` until serial binding completes.
- Backend workspace validation must reject serialized rows with `quantity > 1`, more than one serial, or a `productId`/`serialNumber` mismatch.
- `Serials x/y` opens the shared serial bind modal (warehouse dropdown + `Auto-select oldest`). Occupancy spec: [WAREHOUSE_FLOW.md §4.3.0](./WAREHOUSE_FLOW.md#430-bind-modal-occupancy-opened-repair-and-sale-cards). Candidate row (purchase price + supplier-order number): [WAREHOUSE_FLOW.md §4.3.2](./WAREHOUSE_FLOW.md#432-bind-modal-candidate-row-purchase-price--supplier-order).

## Service Entry

- Service suggestion selection pre-fills line values and stores selected `serviceId`.
- If no matching service exists, `Add service` action can open create-service flow.

## Payment Panel Position

- In desktop layout, payment panel is displayed in the right column beside line-item sections.
- In responsive layout, payment panel falls back to normal vertical flow.

## Print Dialog

- `Order card` and `Sale card` use the same print dialog behavior.
- Opening print from the payment modal must not close the payment modal.
- Opening the print dialog must not preselect any print form; all form checkboxes start unchecked.
- Print form selection is single-choice even though the UI uses checkboxes:
  - selecting a form checks only that form
  - selecting another form automatically clears the previous form
  - clicking the currently selected form clears the selection
- Print action stays disabled while no form is selected.

## Payment Discount

- `Payment` panel contains editable `Discount` row under `Repair cost`. The same control is used in `Accept payment`.
- Shared discount rules (modes, default `%`, toggle, `To pay`): [ORDER_CARD.md → Payment And Discount](./ORDER_CARD.md#payment-and-discount).
- `%` is percent of the sale Repair cost; `₴` is a fixed amount. Empty discount (value `0`) defaults to `%`.
- Discount mode can be switched from two places in both the sale card `Payment` panel and the `Accept payment` modal:
  - round badge next to the `Discount` label
  - mode button inside the discount input field (right side)
- Both controls use the same toggle behavior and current discount value.
- Discount edits in the card or modal affect `To pay` immediately.
- Discount value is stored in workspace state and reused across card and payment modal.
- After a successful payment modal action (`Accept to cashbox`, `Accept and mark paid`, `Accept and issue`, or allowed `Issue/Mark without payment`), the payment modal closes automatically.
- `Accept and issue` with target `issued` shows the unbound-serial confirm when any product line has no warehouse `serialNumbers`. **Cancel** stays in the payment modal. **Continue** issues. `Accept to cashbox` and `Issue without payment` do not show this alert.

## Product Purchase Cost Audit (2026-11-12)

- In the `Payment` panel, an `Audit` button renders immediately to the right of `Accept payment` (`Paid`) when the sale contains at least one `Products` line item added without a purchase price (`requiresCostAudit: true`, or legacy unknown-cost / previously audited product lines) AND the employee has BOTH `sales.manage` AND `finance.view`.
- `Audit` is available both before payment and after payment/issue (even in read-only `issued` state). Products added with a warehouse stock price (including `0`), explicit `0` cost, or services do not trigger `Audit`.
- `OrderCostAuditModal` opens in a full-page portal with pinned header/footer and an internally scrolling product list, displays only audit-eligible products, sends only modified rows via `PATCH /api/sales/:saleId/costs`, and requires a reason when correcting or clearing an already-known price.
- The yellow missing-cost banner, `Known Cost Total`, and `Draft Estimate` are not displayed in the sale card; incomplete-cost tracking remains active in financial reports.

## Notes

- Sale cards use the same collapsible `Notes` panel as repair order cards (`order-detail-note`). Full expand rules: [ORDER_CARD.md → Notes](./ORDER_CARD.md#notes).
- Default state: **collapsed** and **empty** (no system auto-text on sale creation).
- Non-empty `userNote` → Notes **expanded for all users** (overrides localStorage collapsed preference).
- `Notes` is **not** shown inside `Main information` (removed from that block).
- Only `userNote` is displayed in the sale card; legacy system `note` values from older records are hidden in UI.
- User note styling and edit flow match repair cards: light blue text, pencil button when expanded, inline Save / Cancel.
- Editable only when sale status is `new`, `reserved`, `paid`, or `away` and the card is not read-only.
- Empty placeholder: `No notes for this sale yet.`

## Live Feed

- System-generated messages keep system styling.
- Manually entered `Live feed` comments use green text.
- New timeline entries store explicit source: `manual` for composer comments and `system` for generated actions. Legacy entries without source keep the existing message-text fallback.
- **History is append-only (2026-12-03).** Live feed / order history is never overwritten: each action sends only its new entry, the server adds it with `$push`, and entries already stored are never removed or replaced, even when a window holds a stale card or a compact list row without the timeline. Comments sent at the same time from several windows are all kept (comment-only saves skip the version check). Spec: [STATE_MANAGEMENT.md → Sale write concurrency](./STATE_MANAGEMENT.md#sale-write-concurrency).
- Multi-window rules (409 reload, version-checked saves) are the same as for repair cards: [ORDER_CARD.md → Live Feed](./ORDER_CARD.md#live-feed).
- Adding items: Every add path in the line-items panel (the add row via **Add** / Enter, and the quick add of a serialized stock unit picked from a product suggestion) waits for the save: the input is cleared only after a successful save (`onAddLineItem` resolves `true`); on failure or 409 the typed name / price / search stay in the row; repeat clicks or Enter while the add is still saving are ignored (no duplicate lines).

## Sale Status Mapping

- In `Orders -> Sales` list and inside opened sale card, status label must stay consistent.
- If record has status `issued`, card status selector must show `Issued` (must not fallback to `New sale`).
- Sales status set includes:
  - `New sale`
  - `Reserved`
  - `Paid`
  - `Issued`
  - `Returned`
  - `Away`
- Backend/API status values are `new`, `reserved`, `paid`, `issued`, `returned`, and `away`; there is no separate `completed` sale-card status.

## Sale Status Change Rules

- Status `away` is a parking state shared with repair orders. Selecting it does not open the payment modal. Any employee who can view the sale may set it.
- Status `paid` is a payment state and may be selected from the list or sale card.
- If `paid` is selected while `To pay > 0`, the `Accept payment` modal is opened.
- Status `issued` is allowed only when `To pay = 0` (or final total is `0`).
- If `issued` or `paid` is selected on **Save changes** while `To pay > 0`, open the same **Accept payment** modal as the Sales list status dropdown. Do not persist `issued`/`paid` until a modal action. Accepting money without issuing leaves the status as `paid`.
- Before the sale card **Save changes** persists status `issued` when `To pay = 0`, if any product line has no warehouse `serialNumbers`, show the same unbound-serial confirm as repair cards (`orders.serialIssueWarning.*`). **Cancel** does not persist. **Continue** saves `issued`. Service-only sales skip the alert. When `To pay > 0`, the payment modal shows that confirm on **Accept and issue**.
- `Issue without payment` is blocked for `issued` sales while `To pay > 0`, except when final sale total is `0`.
- Status `returned` must not be set manually while any product line remains attached or while client payment is not fully refunded.
- While status is `paid` or `away`, the card stays editable. If a line-item or discount workspace update would leave **product** lines with `paidAmount < total`, a **`paid`** save **reopens** status to **`new`** (backend `resolveEditableSaleStatus`, frontend `getReopenedSaleStatusForLineItems`). Status `away` is not auto-reopened. Status `issued` is not auto-reopened.

## Read-Only Lock For Sales Card

- Sales card is editable only when status is one of:
  - `new`
  - `reserved`
  - `paid`
  - `away`

## Product Rows Removal (2026-05-24)

- In `Sales card -> Products`, removing the last product row is allowed in editable statuses.
- Clearing a product row `Price` input while editing must not remove the product row; explicit `Remove` remains the only row-removal action.
- After last-row removal, `lineItems` may remain empty; UI must not auto-inject a default product row back.
- When `lineItems` are explicitly empty after removal, order total and `To pay` must be calculated as `0` (no fallback to previous base sale price).
- For any other sales status (`issued`, `returned`, etc.) card becomes read-only.
- In read-only mode, block:
  - status change in card header
  - line item add/edit/remove
  - serial binding changes
  - comments add
  - payment actions
  - main info save actions
- Exception: for `issued` sale with `paidAmount > 0`, `Refund to client` action remains available.

## Product Remove/Return Rules (Money vs Stock)

- In sales card, line-item return/remove follows status and payment state:
  - **Editable cards (`new`, `reserved`, `paid`, `away`) with `paidAmount <= maxPaidAfterReturn` and unbound serials:** `Remove` deletes the row from the card only (no warehouse receive modal and no stock movement). It returns a completion promise, waits for queued saves (`await reloadSaleAfterConflict` on `409`), and does not open refund modal.
  - **`issued` sales with bound `serialNumbers`:** row action switches to `Return`.
    - When `paidAmount > 0` and `paidAmount > maxPaidAfterReturn` (positive selection cap), `Return` opens `ReturnSerialLineModal` (`PATCH /sales/:saleId/return-line-item-serials`): serial checkboxes (all checked by default, min 1), full-width warehouse select, cashbox select (`finance.transactions.withdraw` + `allowedCashboxIds`), and an **editable** refund amount capped by discounted selection share `(calculateLineItemRefundableAmount * selectedCount / quantity, min paidAmount)`, plus a `Max for selection` button. If all serials of the last product line are returned and `paidAmount` drops to `0`, the same request atomically sets `status: 'returned'` (`issuedBy`, `statusTransitions`).
    - When `paidAmount <= maxPaidAfterReturn` (already refunded / unpaid), `Return` opens `ReturnLineItemModal` (`PATCH /sales/:saleId/return-line-item-stock`, warehouse only; also auto-sets `returned` when last product removed at `paidAmount = 0`). Repair final statuses also remain on `ReturnLineItemModal`.
  - Required refund/removal validation remains discount-aware (`maxPaidAfterReturn`).
  - On `409` conflict, return modals close and await card reload; `RefundModal` (`Refund to client`) and `PaymentModal` reload fresh `Sale`, preserve entered amount, and stay open so retrying sends fresh `expectedUpdatedAt`.

## Service Remove Rules

- Service line `Remove` is enabled only when:
  - order is not paid (`paidAmount = 0`)
  - card status is editable (`new`, `reserved`, `paid`, `away`)
- In paid orders, service removal is blocked until refund is completed.

## Return Sale Modal Layout and Behavior

- When returning a sale via the `Return sale` modal (`ReturnSaleModal`):
  - Form layout uses a 2-row adaptive grid (`.return-sale-form`):
    - **Row 1:** `Receive to warehouse` dropdown menu spans full width (`.return-sale-warehouse-field`), populated dynamically with actual active warehouses configured in the app (fallback to default service center if none configured).
    - **Row 2:** `Refund from cashbox` dropdown and `Refund amount` read-only field display side-by-side (`minmax(0, 1fr)` each) on desktop/tablet.
  - Cashbox field uses a stacked label-above-select pattern (not inline 90px grid) to ensure full visibility of selected cashbox names.
  - **Refund Amount & Amount Presets:**
    - The `Refund amount` field is **editable** (`type="text"`, `inputMode="decimal"`).
    - Opening the modal pre-fills `Refund amount` with goods-only total (`goodsOnlyAmount = Math.max(0, Math.min(productTotal, paidAmount))`).
    - Both **`Goods only`** (shown when `goodsOnlyAmount !== paidAmount`) and **`Full amount`** preset buttons fill the corresponding number when clicked.
    - Submit is enabled whenever `0 < amount <= paidAmount` (arbitrary partial refund amounts between goods-only and `paidAmount` are allowed); cashbox tx notes `Full return` iff equal to `paidAmount`, otherwise `Return`.
    - Product lines return to stock, non-product service lines remain on the `returned` order (along with any unrefunded `paidAmount`), and `issuedBy` is recorded by the backend in the same request.
    - Both line-item return routes and full-sale return (`PATCH /sales/:saleId/return`) send mandatory `expectedUpdatedAt`; on `409` conflict the modal closes and reloads the card without leaving a dangling stock delta or cashbox transaction.
  - Responsive behavior (<= 720px): collapses to a single column where all fields stack vertically at full width; `.payment-cash-button` maintains a touch-friendly min-height of 38px.

