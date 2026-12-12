# Sale Flow Rules

Related: [SALE_CARD.md](./SALE_CARD.md) · [ORDER_FLOW.md](./ORDER_FLOW.md) · [WAREHOUSE_FLOW.md](./WAREHOUSE_FLOW.md) · [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md) · [index](./README.md)

## Create Order Modal (Sale Tab)

- Tab `Sales order` is used to create sale requests.
- Sale detail card header also exposes `Create order` (same permission and navigation rules as the toolbar button; responsive layout is documented in `ORDER_CARD.md` -> `Header`).
- Client lookup is performed by `Client phone` + `Client name`.
- The shared `Client requests` history keeps the current sales summary and supports inline contents and clickable serial purchase information. Source of truth: [ORDER_FLOW.md — Expandable request contents](./ORDER_FLOW.md#expandable-request-contents-2026-11-14).
- Soft phone-length hint for **new** client drafts matches repair create-order (red border + hint; length alone does not block Save).
- **Hard Save validation** for sales order:
  - **Client required:** non-empty phone + name ≥ 2 characters.
  - **At least one product or one service** line (`saleLineItemsRequired`).
  - Manager required (existing rule).
- Soft length hint does not skip client or line-item requirements.
- If the entered phone or exact client name matches a client with status `blacklist`, the sales order form shows a non-blocking warning directly below the client fields.
- The blacklist warning must include the client name/phone and must not prevent saving the sales order.
- Clicking the blacklist warning opens the matched client card over Create order so the operator can read the client note/reason before continuing. The sidebar stays on Orders. See [CLIENTS_RULES.md](./CLIENTS_RULES.md#client-card-tabs).
- If client does not exist and phone+name are provided, a new client is created only when the operator presses `Save order` and hard validation passes (same rule as repair orders). Lookup/suggestions for existing clients are unchanged.
- Client card `Sales` numbers use the same `getOrderLink(saleId, 'sale')` pattern as Orders. A plain left click opens the sale in a remembered browser tab and leaves the client modal open. Right-click / middle-click / Ctrl+click stay native. Spec: [BROWSER_NAVIGATION.md](./BROWSER_NAVIGATION.md) · [CLIENTS_RULES.md](./CLIENTS_RULES.md).

## Sales Toolbar Count (2026-10-28)

- The Sales tab toolbar shows `Sales: N` / `Продажів: N` after the pager and left of **Filter**. `N` is the total number of sales matching search, applied filters, and starred (all pages). Shared rules: [ORDER_FLOW.md](./ORDER_FLOW.md#toolbar-record-count-chip-2026-10-28).

## Rapid Sale (2026-06-24, UX updates 2026-06-30)

Compact counter-sale flow for walk-in customers: no client form, warehouse stock products + services only, immediate issue path.

### Entry And Visibility

- Entry point: `Create order -> Sales order` tab, header button `Rapid sale` (`orders.rapidSale.openButton`).
- Button is shown only on the **Sales order** tab when `onRapidSale` handler is wired (dashboard `saveRapidSale`).
- Button sits in `create-order-header-actions` next to the close control; layout wraps on tablet/phone and must not break the create-order header.
- Opens `RapidSaleModal` — smaller than the full create-order page, reuses `catalog-edit-modal` shell classes for header/footer styling.

### Modal Shell And Scroll

- Modal grid rows: `header | entry panel | draft list | footer` (`.rapid-sale-modal`).
- Width `min(640px, 100vw - 28px)`; max-height `calc(100vh - 32px)`; outer shell uses `overflow: hidden`.
- While the modal is open, background page scroll is locked via `useLockBodyScroll()` (`document.body.style.overflow = hidden`; restored on close/unmount).
- Only the entry panel scrolls vertically; footer and draft block stay visible in the modal viewport.

### Modal Layout (Responsive)

- Scrollable entry panel (`.rapid-sale-body`) contains **only** Products and Services sections (no `catalog-edit-body` class on the scroll container).
- Draft items table (`.rapid-sale-items`) is a **sibling** between `.rapid-sale-body` and footer — always visible without scrolling the entry forms.
- Long draft lists scroll inside `.rapid-sale-items` (`max-height: min(220px, 32vh)`); horizontal scroll on narrow screens when needed.
- Product/service entry rows (`.rapid-sale-entry-row`) use the same breakpoint family as `sale-item-row`:
  - **wide:** search + price + qty + warranty + add action on one row
  - **`<=1024px`:** two columns; search and add action span full width
  - **`<=480px`:** single column stack; footer buttons full width
- Price grid column: `minmax(120px, 1.15fr)` so the stepper stays readable on desktop/tablet.
- Product suggestion lists (`.rapid-sale-suggestions`) keep fixed max height with internal scroll (no layout jump in the entry panel). Dismiss without select still applies (click outside the list / Escape; re-open on edit): [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md#dismiss-without-select-rule).

### Product Entry (Stock Only)

- Product section includes a **Warehouse** dropdown (`WarehouseSelectField`, active warehouses from `warehouse-settings`).
- Default warehouse: first created active warehouse (`getDefaultWarehouseId`).
- Product search and stock suggestions are scoped to the selected warehouse (`filterProductsByWarehouse`: `product.warehouseId`, with `purchasePlace` name fallback for legacy rows).
- Changing warehouse clears the in-progress product entry row (search, price, tier, qty, warranty, selected product/serials).
- Product search: min 2 characters, 200 ms debounce.
- Suggestions: `buildRapidSaleStockSuggestions` — **warehouse stock only** (`source: stock`, `selectable: true` rows). No catalog fallback.
- Suggestion order, before the 8-row limit: name `sortOrder`, then match rank (exact serial, exact article, partial serial, partial article, partial name), then name, then receipt age ascending (`purchaseDate`, else `createdAt`). Oldest unit is at the top. Same-name serials follow that age; the `createdAt` descending product list must not put the newer serial first.
- A suggested unit must be visible in Stock balances: `quantity > 0` and not linked to an issued sale. Serials returned by `GET /sales/occupied-serials` are excluded, including serials bound on a sale/order outside the loaded sales page. If that request fails, serialized suggestions are omitted. See [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md#rapid-sale-serial-dedup-rule).
- Catalog-only rows and manual product text are rejected on save (`orders.rapidSale.errors.stockOnly`).

#### Suggestion selection

- Clicking a stock suggestion pre-fills the active product entry row; operator confirms with `Add product` (two-step, not immediate draft insert).
- Pre-fill applies: `productId`, name, retail price (`salePriceOptions[0]`), `priceTier: retail`, qty `1`, warranty from product.
- If the suggestion has a serial, it binds in the entry row (`selectedSerialNumbers`) and locks qty stepper to `1` until add or search reset.
- Suggestions hide while `selectedProductId` is set; they reappear only after the operator edits the search field (which clears the product binding).
- Suggestion row format: `name / article / serial / availabilityLabel`.

See also [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md) -> Rapid Sale Serial Dedup Rule.

#### Serial numbers in draft

- Serial numbers already in the draft table, or currently bound in the active entry row (`pendingSerialNumbers`), are treated as occupied and **excluded** from stock suggestions (`orders.serialAvailability.alreadyInThisOrder`).
- Implementation: `getRapidSaleOccupiedSerialNumbers` + in-memory pseudo-sale `buildInMemorySerialUsageSale` merged into `sales` for `getSaleSerialUsage`.
- One serial maps to one draft line. Duplicate binding is blocked:
  - on `Add product` → `orders.rapidSale.errors.duplicateSerial`
  - on `Issued` → `validateRapidSaleDraft` returns the same error key
- Removing a draft line frees its serial for suggestions again.

#### Price and Retail / Wholesale toggle

- Entry price uses `ProductSalePriceField` with `tierTogglePlacement: label` and `fieldClassName: field rapid-sale-price-field`.
- Price `+/-` buttons use the global 1 UAH step (`PRICE_STEPPER_STEP`); see §Price Stepper below.
- When `salePriceOptions[1] > 0`, compact **R** / **W** badges render in the **Price label row** (next to the label text), not below the stepper — entry row height stays stable across stock selections.
- Stepper occupies the full price column width; label row keeps `min-height: 22px`.
- Default tier on stock selection: **retail**. Wholesale fills `salePriceOptions[1]`; manual edits allowed.
- Wholesale toggle is **not** shown in the draft items table (plain `NumberStepper` for post-add price override).

### Service Entry

- Service search: `getServiceCatalogItems`, min 2 characters, 350 ms debounce.
- Missing service names may be auto-created on add (same `missingService` helpers as create-order).
- Operator confirms with `Add service`.

### Draft Items List (Pinned Section)

- Added products and services appear in a pinned table between entry panel and footer: `Name`, `Price`, `Qty`, `Remove`.
- Product names show bound serials inline: `Name (S000003)`.
- **Price is editable** in the draft table via `NumberStepper` (manual override after add). Running total updates immediately (`orders.rapidSale.total`).
- `Qty` is display-only in the draft table (change qty before add, or remove and re-add).
- `Issued` stays disabled until `validateRapidSaleDraft` passes (at least one line, valid stock products when product lines exist, no duplicate serials, finite total). Product lines are optional; a draft with only services is valid.

### Draft Validation Errors (i18n)

| Key | When |
|-----|------|
| `orders.rapidSale.errors.noItems` | Empty draft on `Issued` |
| `orders.rapidSale.errors.stockOnly` | Product line without `productId` |
| `orders.rapidSale.errors.duplicateSerial` | Same serial in multiple draft lines or re-add attempt |
| `orders.rapidSale.errors.invalidTotal` | Non-finite or negative total |
| `orders.rapidSale.errors.serviceName` | Service name shorter than 2 chars |

### Issue And Payment Handoff

- Footer actions: `Cancel` (left) and green `Issued` (right).
- `Issued` validates draft, calls `saveRapidSale` → `POST /sales` with `isRapidSale: true`, `kind: sale`, `status: new`, mixed `lineItems`, `clientId: ''`.
- Backend resolves a dedicated system client via `getOrCreateRapidSaleClient()` (`note: __rapid_sale_system__`); operator never sees client fields.
- On success:
  1. Create-order view closes (`createOrder` cleared from URL).
  2. App navigates to `Orders -> Sales` list (`saleId` stays unset — no sale card opens).
  3. `pendingPaymentSale` opens the existing **Accept payment** modal with `targetStatus: issued`.
- After payment/issue/refusal, operator remains on the sales list; sale card opens only if chosen manually later.
- Payment modal actions after rapid-sale create:
  - **Accept to cashbox** — deposit only; if remaining becomes `0`, status may auto-change to **`paid`** (sale is not issued).
  - **Accept and issue** / allowed issue path — status becomes **`issued`** (card becomes read-only per normal sale rules). Warehouse stock is taken from `lineItems[].productId` (Rapid Sale has no top-level `product`). If any product line has no warehouse serial, the payment modal shows the unbound-serial confirm first (same as sale/repair cards). **Cancel** stays in payment. **Continue** issues. Rapid Sale footer **Issued** (create) does not show this alert.
  - Closing or partial deposit without full pay leaves a non-final editable status (`new` / partial pay) as for any sale.

### Opened Rapid Sale Card (Post-Create Edit)

After the rapid-sale modal and payment handoff, opening the record from **`Orders -> Sales`** must use the **standard sale card** rules ([SALE_CARD.md](./SALE_CARD.md)). Creation-time rapid-sale constraints (stock-only products, no client form, draft table UX) apply **only** inside `RapidSaleModal`, not on the opened card.

- List label **`Rapid sale`** does not apply inside the card (system-client snapshot is shown).
- Line-item sections, product/service entry, qty, serials, payment, discount, notes, and live feed behave like any other sale card.
- Editable statuses remain `new`, `reserved`, `paid`, `away` (same as normal sales).
- **`issued` / `returned`** → card read-only (same as normal sales).

#### Paid after Accept to cashbox + adding products

Typical path: rapid sale created (often service-only or already paid lines) → operator uses **Accept to cashbox** for the full amount → status becomes **`paid`** without issue → later opens the card from the sales list and adds product lines (e.g. name search + qty `2`).

Rules:

- Sale card UI must allow product/service add/edit in status **`paid`** (editable set above).
- Backend must **not** keep status **`paid`** when the update would leave **product** lines with unpaid balance (`paidAmount < order total` after discount). That combination is invalid (“product shipped but payment has not been received”) because `paid` is stock-committed for sales.
- On workspace (and full sale) update, if `kind = sale`, status would be **`paid`**, line items include at least one **product**, and `paidAmount < total`, the server **reopens** status to **`new`** (`resolveEditableSaleStatus`) and then applies stock/assert rules for `new`.
- Frontend mirrors the same when queueing line-item or discount workspace patches (`getReopenedSaleStatusForLineItems`) so the status badge and payload stay aligned.
- **`issued` is never auto-reopened** this way; unpaid products under `issued` still reject. Issue/return flows stay unchanged.
- After reopen to `new`, `To pay` reflects the new balance; stock for product lines is not committed until the sale is paid/issued again.
- The same reopen rule applies to **any** sale card (not only `isRapidSale`); rapid sale is the common path that lands on `paid` via deposit-only after create.

### Sales List Display And Search

- Client column shows label **`Rapid sale`** (`orders.rapidSale.clientLabel`) instead of the system client name.
- Client card link is disabled for rapid sales; phone column shows `-`.
- Top search and client filter match aliases: `Rapid sale`, `rapid sale` (see `getSaleClientSearchValues`).
- Opened sale card later behaves like a normal sale card (see [SALE_CARD.md](./SALE_CARD.md) and **Opened Rapid Sale Card** above); list label override does not apply inside the card.

### Backend Validation (`isRapidSale: true`)

- `kind` must be `sale`.
- At least one `lineItems[]` entry required.
- Product lines must have `productId` linked to warehouse stock; `catalogProductId`-only lines are rejected.
- Manual product lines without `productId` are rejected.
- `clientId` in request body is ignored; system rapid-sale client is assigned server-side.
- Formatted API responses include `isRapidSale: boolean` on the sale snapshot.
- Frontend duplicate-serial protection applies to the draft, and product suggestions also exclude serials from `GET /sales/occupied-serials`. Backend `assertSerialNumbersNotBoundToOtherSales` checks other **saved** sales.

### Key Implementation Files

| Layer | Path | Role |
|-------|------|------|
| Modal UI | `frontend/src/widgets/dashboard/ui/orders/create-order/RapidSaleModal.tsx` | Layout, entry rows, draft table, scroll lock |
| Draft helpers | `frontend/src/widgets/dashboard/model/rapid-sale-line-items.ts` | Suggestions, validation, line-item builder |
| Serial occupancy | `frontend/src/widgets/dashboard/model/order-line-serials.ts` | `buildInMemorySerialUsageSale`, `collectOccupiedSerialNumbers` |
| Warehouse filter | `frontend/src/widgets/dashboard/model/warehouse-serial-filter.ts` | Scoped products, default warehouse |
| Shared price UI | `frontend/src/shared/ui/ProductSalePriceField.tsx` | Retail/wholesale stepper + `tierTogglePlacement` |
| Scroll lock | `frontend/src/widgets/dashboard/ui/product-catalog/product-catalog-shared.ts` | `useLockBodyScroll` |
| Styles | `frontend/src/shared/styles/layout.css`, `responsive.css` | `.rapid-sale-*`, `.rapid-sale-price-field` |
| List client label | `frontend/src/widgets/dashboard/model/sale-client-display.ts` | `Rapid sale` list label and search aliases |
| Entry button | `frontend/src/widgets/dashboard/ui/orders/create-order/CreateOrderCard.tsx` | Opens modal (sales tab only) |
| Create + payment | `frontend/src/pages/dashboard/ui/DashboardPage.tsx` | `handleRapidSaleCreated`, `pendingPaymentSale` |
| Save action | `frontend/src/pages/dashboard/model/dashboard-actions.ts` | `saveRapidSale` |
| System client | `backend/src/domain/client/rapid-sale-client.ts` | `getOrCreateRapidSaleClient()` |
| Create rules | `backend/src/domain/sale/service.ts` / `create.ts` | `assertRapidSaleLineItems` |
| Paid reopen on edit | `backend/src/domain/sale/internal.ts` | `resolveEditableSaleStatus` (`paid` + unpaid products → `new`) |
| Workspace update | `backend/src/domain/sale/update.ts` | Applies reopen before assert/stock |
| FE status mirror | `frontend/.../orders-workspace-shared.ts` | `getReopenedSaleStatusForLineItems` |
| FE line-item patches | `frontend/.../OrdersWorkspace.tsx` | Sends `status: new` when reopen applies |

Related: [BROWSER_NAVIGATION.md](./BROWSER_NAVIGATION.md) (URL behavior), [API.md](./API.md) (`POST /sales` payload), [SALE_CARD.md](./SALE_CARD.md) (opened card rules), [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md) (lookup + serial dedup).

## Sale Items Input Behavior

- Product entry row is always shown as a single stable line:
  - `Product search`
  - `Price`
  - `Qty`
  - `Warranty`
  - `Add product`
- `Shipping status` control is removed from `Create order -> Sales order`.
- Search suggestions are rendered in a separate block below the entry row. Click outside the list / Escape hides them without applying a row; they return only after the operator edits the field ([SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md#dismiss-without-select-rule)).
- Suggestions must not push controls inside the entry row (no layout jump).
- Suggestions list has internal scroll with fixed max height.
- In `Sales order`, `Product search` uses the same split lookup rules as opened sale/repair cards (see [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md)):
  - serial/article query -> warehouse stock suggestions with bold warehouse name
  - name query -> `catalog-products` by `name` only
  - `note` is never matched
- Operator may type a product by:
  - product name
  - serial number
  - article

## Services During Create (Sales order)

- Below grouped `Products`, `Create order -> Sales order` shows a collapsible `Services` section.
- Default state: `Services` collapsed; `Products` always expanded.
- Expanded `Services` reuses existing service-catalog lookup (`getServiceCatalogItems`, debounce 350 ms, min 2 chars) and missing-service creation rules (`missingService` helpers).
- Operator may add multiple service rows before `Save order`; saved sale persists them as `lineItems[]` with `kind: service`.
- **Product lines are optional.** A sales order may contain only services (one or more). Empty product entry rows are ignored on save.
- Save validation requires at least one normalized line item: product **or** service (`dashboard.actions.errors.saleLineItemsRequired`). The legacy repair-oriented `deviceNameMinLength` check does not apply to the sales tab.
- When only services are present at creation, the sale title / `productSnapshot.name` comes from the first service line. Subsequent list display follows [Sales List Columns](#sales-list-columns-orders---sales), using the current composition rather than that creation-time snapshot.
- Operators may remove the last empty product row after at least one service has been added.

## Product Suggestions

- Product search starts from 2+ characters.
- `Create order -> Sales order` and opened sale/repair card `Products` use `buildOrderDetailProductSuggestions`. A suggested stock unit must be visible in Stock balances (`quantity > 0`, not linked to an issued sale in the loaded sales) and its serial must be absent from `GET /sales/occupied-serials`. If that request fails, serialized suggestions are omitted. See [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md#card-and-create-order-products-lookup-rule).
- `Rapid sale` keeps `buildRapidSaleStockSuggestions` / warehouse-scoped stock lookup.
- Clicking a suggestion fills:
  - product name into search input
  - suggested price from product sale price (fallback to base price)
  - quantity to `1`
  - warranty to `None`
- Selected catalog suggestion binds `catalog-products.id` and sends that value to backend as `catalogProductId` for the sale line item.
- Selected stock suggestion binds warehouse `products.id` and sends that value to backend as `productId` for the sale line item.
- If the selected stock suggestion has a serial number, the sale line auto-binds that serial immediately:
  - `lineItems[].productId = products.id`
  - `lineItems[].serialNumbers = [products.serialNumber]`
  - `lineItems[].quantity = 1`
- Manual item text is allowed and sends neither `productId` nor `catalogProductId` at creation time.
- `productId` and `catalogProductId` must stay separate; empty strings must not be persisted into ObjectId fields.

## Wholesale Price Toggle (2026-06-30)

When a stock product is linked in a sale product entry row and `salePriceOptions[1] > 0`, the price field shows a compact **Retail / Wholesale** toggle (`ProductSalePriceTierToggle`: badges **R** / **W**).

| Surface | Toggle placement | Notes |
|---------|------------------|-------|
| `Create order -> Sales order` product rows | In the **Price** label row (`tierTogglePlacement: label`) | Class `sale-item-price-field sale-price-field-labeled`; price column ~130px |
| Opened sale/repair card add-row | Above the stepper (`tierTogglePlacement: compact`) | No duplicate **Price** label — table header provides the column title; entry row grid matches `.order-detail-table-wide-product` |
| Opened sale/repair card line-item table | Above the stepper (`tierTogglePlacement: compact`) | Shown only when line has `productId` and wholesale price is configured |
| `Rapid sale` entry row | In the **Price** label row (`tierTogglePlacement: label`) | Stepper full width below; column `minmax(120px, 1.15fr)`; class `sale-price-field-labeled rapid-sale-price-field` |
| Legacy `SaleForm` | In the **Sale price** label row (`tierTogglePlacement: label`) | Class `sale-price-field-labeled` |

### Behavior

- Default tier on stock selection: **retail** (`getRetailSalePrice`: `salePriceOptions[0]` when `> 0`, otherwise `product.price`).
- Clicking **Wholesale** fills the entry price with `salePriceOptions[1]`.
- Clicking **Retail** restores the retail price.
- Manual edits in the price stepper remain allowed; if the entered value no longer matches either tier, neither toggle button stays highlighted.
- Toggle is shown only when a concrete stock `productId` / `selectedProductId` is known and wholesale price is configured.
- Catalog-only or manual text rows keep the plain price stepper without toggle.

### Scope

1. `Create order -> Sales order` product rows (`CreateOrderSaleSection`)
2. Opened sale/repair card product entry row (`OrderDetailLineItemsPanel`)
3. Opened sale/repair card product line-item price cells when wholesale is configured (`OrderDetailLineItemsPanel`, `tierTogglePlacement: compact`)
4. `Rapid sale` product entry row (`RapidSaleModal`)
5. Legacy dashboard `SaleForm`

### Retail price pre-fill fix (bulk stock, 2026-06-30)

When selecting a warehouse stock suggestion **without** a bound serial in `Create order -> Sales order`, the active row must bind `productId` and pre-fill price via `formatRetailSalePrice` / `getRetailSalePrice`. Previously `productId` was cleared and price stayed empty when `suggestion.price` was `0`.

### Catalog name lookup with stock resolve (2026-06-30)

`Create order -> Sales order` name queries still use catalog suggestions (`buildOrderDetailProductSuggestions` catalog mode). On selection, `findSelectableStockProductByName` checks for a warehouse product with the same normalized `name` that passes the Stock balances and `GET /sales/occupied-serials` gate (same rule as serial search; occupancy failure skips serialized namesakes):

- **Match found (bulk stock):** apply stock row (`productId`, retail/purchase price, optional R/W toggle).
- **Match found (serialized-only stock, e.g. AAA Etron batteries):** pre-fill name/price/`productId` for R/W toggle, leave `serialNumber` empty, allow `qty > 1`; on save omit `productId` when `qty > 1`; serial binding happens later in the opened sale card (`Serials x/y`). Occupancy: [WAREHOUSE_FLOW.md §4.3.0](./WAREHOUSE_FLOW.md#430-bind-modal-occupancy-opened-repair-and-sale-cards). Bind-modal candidate row: [WAREHOUSE_FLOW.md §4.3.2](./WAREHOUSE_FLOW.md#432-bind-modal-candidate-row-purchase-price--supplier-order).
- **No match:** keep catalog-only row (`catalogProductId`, price `0`).

### Price Stepper (2026-07-11)

- Default price `+/-` step across the project is **1 UAH** (`PRICE_STEPPER_STEP` / `PRICE_STEPPER_PRECISION` in `frontend/src/shared/lib/price-stepper.ts`).
- Applies to create-order sales, `Rapid sale`, opened cards, catalog/product forms, payments, accounting cashboxes, and legacy `SaleForm` via `ProductSalePriceField` defaults and shared `NumberStepper` price fields.
- Manual decimal typing may still be entered in the input; only the `+/-` buttons use the configured step.
- **Payment `Amount` exception:** In the `Accept payment` modal, the `Amount` stepper is an exception to `PRICE_STEPPER_PRECISION = 0`: it uses `step={1}`, `precision={2}`, and opts into keeping trailing zeros (`keepTrailingZeros`). Stepping `-1` or `+1` from a decimal balance (e.g. `888.30` -> `887.30` -> `888.30`) preserves kopiykas and trailing zeros without snapping to an integer. Manual decimal typing remains allowed. Refund and return modals stay on the standard whole-hryvnia stepper (`PRICE_STEPPER_PRECISION = 0`).

Suggestion rows may show the resolved retail price before click when matching stock exists.

### Implementation References

- price helpers: `frontend/src/entities/product/lib/sale-prices.ts`
- shared UI: `frontend/src/shared/ui/ProductSalePriceField.tsx`
- styles: `frontend/src/shared/styles/layout.css` (`.sale-price-field-labeled`, `.product-sale-price-field-compact`, `.product-sale-price-tier-toggle`)

## Service Wholesale Price Toggle

Service catalog stores three prices: retail (`service.price`), wholesale 1 (`salePriceOptions[0]`), wholesale 2 (`salePriceOptions[1]`). When a catalog service is selected in a service entry row and at least one wholesale option is `> 0`, the price field shows **R / W1 / W2** badges (`ServiceSalePriceTierToggle`). W1 / W2 appear only when that option is configured.

| Surface | Toggle placement | Notes |
|---------|------------------|-------|
| `Create order -> Sales order` service entry | In the **Price** label row (`tierTogglePlacement: label`) | Class `sale-item-price-field sale-price-field-labeled`; price column `minmax(120px, 1.15fr)` |
| `Rapid sale` service entry | In the **Price** label row (`tierTogglePlacement: label`) | Class `sale-price-field-labeled rapid-sale-price-field` |
| Opened sale/repair card Services add-row and focused existing service line | Price **column header** (cell stepper has no inline badges) | Shown when the line has `serviceId` and a wholesale option is configured |

### Behavior

- Default tier on catalog select: **retail** (`service.price`).
- Clicking **W1** fills `salePriceOptions[0]`; **W2** fills `salePriceOptions[1]`; **R** restores retail.
- Manual edits in the price stepper remain allowed; if the entered value no longer matches a tier, no badge stays highlighted.
- Toggle is shown only when a concrete catalog `serviceId` is known (or an exact catalog suggestion match) and a wholesale option is configured.
- Manual / missing-service rows keep the plain price stepper without toggle.
- Create-order service items table and rapid-sale draft table stay without the toggle (pick the tier before **Add**). Line items persist the numeric price only.

### Scope

1. `Create order -> Sales order` service entry (`CreateOrderSaleServicesSection`)
2. `Rapid sale` service entry (`RapidSaleModal`)
3. Opened sale/repair card service entry row and existing service line price cells (`OrderDetailLineItemsPanel`)

### Implementation References

- price helpers: `frontend/src/entities/service-catalog/lib/sale-prices.ts`
- shared UI: `frontend/src/shared/ui/ServiceSalePriceField.tsx`, `frontend/src/shared/ui/ServiceSalePriceTierToggle.tsx`

## Sale Creation: Product/Device Linking Rules

- Creating a `Sales order` from a typed product name is allowed even if there is no stock match.
- If a typed/manual product is not linked to existing stock, it must be treated as a catalog/procurement item, not as stock already on hand.
- On save/update of a sale/order, product row names are upserted into `catalog-products`; this may create a new catalog product record for future suggestions.
- Creating a `Sales order` must not auto-create warehouse stock product cards when a catalog match is absent.
- Sales line items may be saved without `productId` (manual item text), to avoid fake stock entries before receipt.
- Sales line items with `catalogProductId` are catalog-only and must not affect warehouse stock quantity.
- Sales line items with `productId` are linked to exact warehouse stock products and follow normal stock commit rules when status changes.
- If the item is not yet in stock, the existing supplier-order/procurement and warehouse receipt flow is used later to order and receive the product.
- Receipt/take-on-charge remains the only flow that creates warehouse `products` rows and assigns warehouse serial numbers for new stock.
- After receipt, subsequent serial binding/stock linking follows the existing sale-card and warehouse rules; this document does not change those downstream flows.
- Creating a `Sales order` must not auto-create entries in `Clients goods` (`client-devices`).
- `Clients goods` auto-link/create behavior is applied only for `Repair order` flows.

## Price Transfer From Create Form To Sale Card (2026-05-20)

- For `Create order -> Sales order` product rows, the Price field is the price of **one** item (the unit price). Quantity changes never rewrite the Price field. The line amount is `unit price × qty`.
- **Battery example:** AAA Panasonic Alkaline at retail 50 and qty 4 costs 200:
  - Form Price field stays **50** when qty becomes **4**.
  - Form Products total reads **200 UAH** (`saleItemsTotal = price × qty`).
  - Saved payload is `{ price: 50, quantity: 4 }`.
  - Opened sale card displays: card Price column **50**, Qty **4**, Products header total **200**, and To pay **200**.
  - Saving 200 as the unit price is the defect (leading to card Price 200 × Qty 4 → To pay 800).
- Manual price edits and R/W tier fills are unit prices and are stored directly without dividing by quantity.
- Bound warehouse serials strictly stay at `quantity = 1` (attempting to change qty keeps 1 and shows the serialized-one-per-line error).
- Price normalization must accept user decimal formats with spaces/comma and convert to numeric value before save.
- On save:
  - each sale line item receives normalized unit `price`,
  - sale header `salePrice` is calculated from the sum of line items (`price × qty`).
- Opened sale card must display the same effective item price values that were entered during creation.

## Services In Sale Card

- Services are optional for sale card.
- Service entry row follows the same UI pattern as product row:
  - stable controls on top
  - suggestions below
  - suggestions list with internal scroll

## Default Expansion In Sale Card

- In sale order card:
  - `Products` section is open by default.
  - `Services` section is hidden by default.
- On switching to another sale, defaults are reapplied.

## Payment Context

- Sale totals are based on current line items (`Products` + optional `Services`).
- `Paid` and `To pay` are recalculated from line items total and payment history.
- Payment modal supports method toggle: `Cash` <-> `Non-cash` (clickable badge near `To pay`).
- `Non-cash` state is highlighted with light-red badge background in modal.
- Deposit entries persist `paymentMethod` (`cash` or `non-cash`) in `paymentHistory`.
- Partial deposits are allowed while the sale/order remains in its current non-final status.
- A user may accept several partial deposits at different times and into different cashboxes until `To pay = 0`.
- `Accept to cashbox` must never require the entered amount to cover the full remaining balance.
- `Accept to cashbox` records only the deposit and must not implicitly issue shipped products when `To pay > 0`.
- Successful payment modal actions close the modal. `Print` opens print preview only and does not close the payment modal.
- Printed product tables collapse identical products **only when unit price matches** (`groupPrintProductLineItems`). Same name with different prices stay separate rows. Card accordion grouping (no price in the key) is documented in [SALE_CARD.md](./SALE_CARD.md). Print spec: [PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md#line-items-grouping-products).
- In `Orders -> Sales` list, if sale has paid amount and latest deposit method is `non-cash`, columns `Price` and `Paid` are shown in red.
- If remaining to pay is greater than `0` and the latest deposit is not non-cash, `Paid` uses unpaid styling (amber), so unpaid new sales stay visible next to fully paid issued rows.
- Filters include `Payment method` dropdown: `All`, `Cash`, `Non-cash`.

## Sales List Columns (`Orders -> Sales`)

- Default visible columns: `Order #`, `Client`, `Product`, `Status`, `Price`, `Paid`, `Manager`, `Created`.
- Column picker extras: `Issued` (`issuedBy`). Repair-only columns stay off this tab: `Term`, `Master`, `Warehouse`, `Ready date`.
- Saved 6-column sales layouts (`Order #`, `Client`, `Status`, `Price`, `Paid`, `Created`) migrate to the default set; `Reset columns` restores defaults.
- `Product` describes the current `lineItems[]`: the first product in stored order, otherwise the first service. The original `product` snapshot name is not a display fallback. Empty or missing line items, including legacy snapshot-only sales, show the localized, clickable `No items` label and still open the sale card.
- The `S/N:` subtitle uses only the selected line's trimmed `serialNumbers` in stored order, separated by `, ` after one shared prefix; hide it when empty. Each serial is an independent clickable/copyable value, and the row may wrap on narrow screens. Never fall back to the snapshot serial. Name, serial, extra-lines menu, and search update from the current sale after a card save without a page reload. These rules apply to both Regular and Rapid sale; repair Device labels and stored stock references retain their existing rules.
- Extra lines show `+N` when more than one line item exists. Clicking `+N` opens a dropdown of every current `lineItems[]` row (name, serial, price) — see **Product extra-lines dropdown** below. Clicking the product name still opens the sale card.
- Rapid sales keep the Client label **`Rapid sale`** (see Rapid Sale → Sales List Display And Search). The Product column still shows the sold item.
- Toolbar search placeholder: `Order, client, phone, product, note or manager`.
- Item search on the server (`kind=sale`) and in the browser (`getSaleListSearchValues`) uses **every current** `lineItems.name` / `lineItems.serialNumbers`, including extra rows. Original snapshot names and serials do not match. Snapshot article search is allowed only while a current product line's `productId` matches the snapshot product ID.
- `q` and the client filter match primary and additional phones, including legacy snapshots with only `phone`, by [CLIENTS_RULES.md — Search Rule](./CLIENTS_RULES.md#search-rule). The Rapid sale label also matches through the server query, including partial English and Ukrainian text.
- Notes (`note`, `userNote`) and manager / issued-by names match on the server and in the browser list. Repair and Kanban `q` do not search manager names.
- When an additional phone matches, the row keeps the primary phone and shows the first matched additional number beside it, with the same copy control. A matching note stays in the card.
- The server uses the same filter for rows and `total`. The single-result chip uses that `total`.
- Filters on this tab:
  - hide `Repair type`
  - assignee is **Manager**, a single select (active managers/owners/`sales.manage`/`orders.manage`), sent as `assigneeId`. This is not the Kanban master menu. Spec: [REPAIR_KANBAN_SPEC.md](./REPAIR_KANBAN_SPEC.md#master-filter-kanban-toolbar-only).
  - **Sale type**: `All` / `Rapid sale` / `Regular` (wired to `GET /sales?isRapidSale=`)
  - Product and Service match only current line names of the corresponding kind; empty sales do not restore a snapshot/default row for filtering
  - payment method and dates stay available

### Product extra-lines dropdown

Shown only on **Orders → Sales** (not the repair Orders tab) when `lineItems.length > 1`. Visible label is `+N` (`orders.toolbar.extraLines`); `N` is `lineItems.length - 1`. Count stored rows, not distinct names or total quantity: separate serial rows count separately and a row with `quantity > 1` still counts once.

- Product **name** and each serial are separate controls and still open the sale card. Their copy icons are separate from `+N`.
- **`+N` is its own control.** Click toggles the dropdown and must not open the sale card (or fire the row click).
- Dropdown lists **every** `lineItems[]` row in stored order (products and services), not only the extras.
- Each row shows three fields, using the project suggestion-list chrome (`.create-suggestions` / `.create-suggestion-item`):
  - **Name** — `lineItems[].name`
  - **Serial** — only the current row's trimmed `serialNumbers`, joined with `, `. Empty → `—`. No snapshot fallback.
  - **Price** — unit `formatCurrency(lineItems[].price)`. If `quantity > 1`, append ` × {quantity}`.
- Rows are informational (not links). Clicking a row does not open the sale card or product model.
- Close on: second `+N` click, outside click, Escape, tab change, table scroll, window resize, opening the status menu, or opening a sale card.
- Only one extra-lines menu is open at a time.
- The menu is a `document.body` portal (table cells clip overflow). Place it **below** the `+N` when there is more space below than above. Near the bottom of the viewport, place it **above** and grow the list **up from the trigger** (`bottom` anchored to `+N`). Do not reserve a tall empty block (status-menu max height) that would float the short list several rows higher than the control.

## Status Change: Away

- Sales (and repair orders) support shared parking status `away` (`Away` / `Відсутній`).
- Selecting `away` does not open the payment modal and does not commit stock.
- Any employee who can view the sale may set `away` from the Sales list status dropdown. Leaving `away` for another status still requires `sales.manage` (or, for repairs, `orders.manage` / `kanban.use`).
- Sale card remains editable while status is `away`.

## Status Change: Paid

- For `Sales` flow, when status is changed to `paid`, system opens `Accept payment` modal (if `To pay > 0`).
- The same paid-status payment behavior is reused by repair orders only when `paid` is explicitly selected in `Orders` tab; repair-card `Accept payment` issues the order instead. Repair-specific rules are documented in `ORDER_FLOW.md`.
- Payment modal is the working path for these status transitions:
  - `Accept to cashbox` (deposit only)
  - `Accept and mark paid` (deposit + status change)
  - `Mark paid without payment` (status change without deposit)
- Modal summary includes the same editable `Discount` control as the sale card (default `%`). Spec: [SALE_CARD.md → Payment Discount](./SALE_CARD.md#payment-discount).

## Status Change: Issued In Sales List

- In `Orders -> Sales` list, when user selects status `issued`, `Accept payment` modal is opened if `To pay > 0`.
- Sale **card** **Save changes** to `issued` or `paid` uses the same rule: if `To pay > 0`, open `Accept payment` and do not persist `issued`/`paid` until a modal action.
- If in this modal user clicks `Accept to cashbox` and enters full or partial payment:
  - payment is added to cashbox
  - if `To pay` becomes `0`, sale status may be auto-changed to `paid`
  - if `To pay` remains greater than `0`, sale status must stay unchanged and the modal closes successfully
- If user selected status `paid` and accepts payment, resulting status is `paid`.
- Strict rule for sales:
  - `issued` is not allowed when `To pay > 0`
  - exception: `issued` is allowed when final order total is `0`
- Backend validation mirrors this rule: sale cannot be persisted in `issued`/`paid` with unpaid product amount.
- Exception for **workspace/line-item edits** on an already-`paid` sale: if the new total leaves product lines underpaid, status is auto-reopened to **`new`** instead of rejecting the edit (see Rapid Sale → **Opened Rapid Sale Card** / `resolveEditableSaleStatus`). Explicit issue paths and `issued` status still reject unpaid products.

## Sales list copy

- In `Orders -> Sales`, the sale number, client name, client phone, current product/service name, and each current serial have independent hover copy targets. Product name and serial text clicks open the sale card; `No items` stays a sale-card link with no icon. Number click still opens the sale card. A normal client name click opens the client card over the sales list (`page` stays `orders`). A rapid-sale row copies the rapid-sale label and is not a client link. Copy payloads, hover/focus/touch behavior, and interaction rules: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon). The `+N` informational menu is unchanged. Overlay rules: [CLIENTS_RULES.md](./CLIENTS_RULES.md#client-card-tabs).

## Status Dropdown UX

- Status dropdown includes shared parking status `away` (`Away` / `Відсутній`) after the other sale statuses. Selecting it does not open the payment modal.
- Employees without `sales.manage` may still pick `away`; other statuses stay disabled in the menu.
- Status dropdown in list is closed when user clicks outside the dropdown menu area.
- Status dropdown in list is rendered in overlay (portal) above table/content.
- Status dropdown opens **below or above** the row badge depending on available viewport space; `max-height` is clamped to the free space on the chosen side.
- When the status dropdown is open, background scroll is locked: `body`/page scroll and `orders-table-wrap` scroll are disabled until the menu closes.
- Mouse-wheel scrolling moves only the status list (`overscroll-behavior: contain` plus wheel guard); the parent page and sales table must not scroll.
- Opening dropdown must not change table row height and must not introduce extra scroll inside orders table block.

## Suggestion Catalog Source (2026-05-09)

- Product suggestions are now backed by dedicated `catalog-products` storage.
- `Products & Services -> Products` tab acts as managed DB list for suggestions.
- On save/update of sales/orders, product row names are upserted into this list automatically.
- Upsert source is restricted to explicit product row names (`lineItems.kind = product`) only.
- Manual product names entered in `Create order -> Sales order` are catalogized through this upsert rule, so they can be selected from product catalog later.
- Device names from `Clients goods` (`client-devices`) must not be copied/synced into `Products` catalog.
- This catalog is separate from:
  - warehouse `products` (stock cards)
  - `Clients goods` (`client-devices`)

## Sales Card Return Workflow Baseline (2026-05-18)

- This section is normative for `Orders -> Sales -> opened sale card`.
- Status in sale card must match list status (including `issued`).
- Editing is allowed only in statuses:
  - `new`
  - `reserved`
  - `paid`
  - `away`
- For non-editable statuses (`issued`, `returned`, etc.), card is read-only.
- Exception for `issued` sale: `Refund to client` action stays available to unblock return workflow.

### Return Sequence

- Product removal/return depends on status, payment state, and bound serials (full rules: [SALE_CARD.md §Product Remove/Return Rules](./SALE_CARD.md#product-removereturn-rules-money-vs-stock)):
  - On `issued` sales with bound serials, `Return` opens `ReturnSerialLineModal` (`PATCH /sales/:saleId/return-line-item-serials`) when `paidAmount > maxPaidAfterReturn > 0` (combining serial selection, warehouse receive, and cashbox refund up to discounted selection share in one request), or `ReturnLineItemModal` (`PATCH /sales/:saleId/return-line-item-stock`, warehouse only) when refund is already completed / unpaid.
  - On editable cards (`new`, `reserved`, `paid`, `away`), `Remove` requires unbound serials and `paidAmount <= maxPaidAfterReturn`; otherwise `Remove` is blocked with toast/tooltip until `Refund to client` reduces `paidAmount`.
  - Required refund validation is discount-aware (based on line-item share in discounted order total).

### Remove Availability Rules

- `Remove` for product line is enabled only when:
  - remaining payment after removal is not exceeded (`paidAmount <= maxPaidAfterReturn`, e.g. `paidAmount = 0`)
  - status is editable (`new`, `reserved`, `paid`, `away`)
  - no serial number is bound to that line item
- When enabled, `Remove` awaits the queued card update and removes the line without a warehouse receive modal (no stock movement).
- `Remove` for service line is enabled only when `paidAmount <= maxPaidAfterReturn` and status is editable (`new`, `reserved`, `paid`, `away`).
- If action is blocked, UI keeps `Remove` disabled and shows tooltip with exact reason.
- For `issued` sale:
  - product row action is `Return` (requires bound sold serial), routing to `ReturnSerialLineModal` when money refund is needed or `ReturnLineItemModal` when already refunded.

## Sales Card Return Workflow Update (2026-05-20)

- For `issued` sale, when receiving serialized products back to warehouse via either `ReturnSerialLineModal` (`return-line-item-serials`) or `ReturnLineItemModal` (`return-line-item-stock`):
  - if no product line items remain in the order and `paidAmount = 0` after the operation,
  - the server atomically sets sale status to `returned` (with `issuedBy` and `statusTransitions`); on `409` stale version the modal closes and reloads the card before stock or cashbox changes (rolling back any finance tx if the Sale write itself conflicts).
- Practical sequences for `issued` return:
  - Paid serialized line: click `Return` directly -> select serials, warehouse, cashbox, and refund amount in `ReturnSerialLineModal` (or refund via `Refund to client` first and then use `ReturnLineItemModal` for stock).
  - Unpaid/already-refunded line: click `Return` -> stock receive modal (`ReturnLineItemModal`).
  - Status auto-switches to `returned` once all products are returned and `paidAmount = 0`.

## Returned Status Guard (2026-05-26)

- Sale status `returned` must not be set manually while any product line remains attached to the sale.
- Sale status `returned` must not be set while `paidAmount > 0`; the client payment must be refunded first.
- In sale card status dropdown, `Returned` is blocked until:
  - all product lines were returned/unbound from the sale,
  - client paid amount is fully refunded (`paidAmount = 0`).
- Backend workspace update mirrors this guard and rejects direct `returned` saves that bypass the UI.

## Return Sale Modal Layout and Adaptive Behavior

- When returning a sale via `Return sale` modal (`ReturnSaleModal`):
  - Form layout uses a 2-row adaptive grid (`.return-sale-form`):
    - Row 1: `Receive to warehouse` dropdown menu spans full width (`.return-sale-warehouse-field`), presenting actual active warehouses in the app.
    - Row 2: `Refund from cashbox` select and `Refund amount` read-only field display side-by-side (`minmax(0, 1fr)` each) on desktop/tablet.
  - Cashbox field uses a stacked label-above-select pattern, eliminating horizontal squeezing so the selected cashbox name remains clearly visible.
  - The `Refund amount` field is editable (`type="text"`, `inputMode="decimal"`).
  - **Goods-Only Default & Preset Buttons:**
    - Opening the modal pre-fills `Refund amount` with `goodsOnlyAmount = Math.max(0, Math.min(productTotal, paidAmount))`.
    - **`Goods only`** (shown when `goodsOnlyAmount !== paidAmount`) and **`Full amount`** buttons prefill those numbers on click.
  - **Validation & Return Handling:**
    - Submit is enabled for any valid amount `0 < refundAmount <= paidAmount`.
    - Full-sale return with partial refund returns product lines to stock, refunds the entered amount, reduces `paidAmount`, and leaves non-product services on the `returned` order (with cashbox note `Return`; note is `Full return` iff equal to `paidAmount`).
    - All line-item return routes and full-sale return require `expectedUpdatedAt`; on `409` conflict the modal closes and reloads the card without orphaned stock or finance entries.
  - On mobile/small screens (<= 720px), all fields collapse into a single vertical column (`grid-template-columns: 1fr`); `.payment-cash-button` maintains a touch-friendly min-height of 38px.

## Historical Cost Snapshots & Audited Product Costs (2026-11-12)

- First transition into a stock-committed status (`sale`: `paid` or `issued`; `repair`: `issued` or `issuedWithoutRepair`) freezes immutable `costSnapshot` per line item and `firstStockCommittedAt` so later catalog edits do not rewrite historical margins.
- Product costs resolve from linked stock/unit cost; service costs resolve from catalog `costMethod` (`fixed` vs `time_rate` using `recordedMinutes * hourlyCost / 60`) plus optional line `directExpenses`. Explicit `0` is marked `known`; missing cost records raise `costWarnings` for reporting without blocking closure.
- Structured transitions (`statusTransitions`), `completedAt`, and `returnEvents` are captured on mutations.
- Product lines added without a purchase price persist `requiresCostAudit: true` (legacy orders derive eligibility from saved unknown-cost markers or `costAuditLog` entries) and retain `requiresCostAudit: true` after completion. Pre-payment and post-closure audited purchase cost completion and reason-logged corrections go through `PATCH /sales/:saleId/costs` (`(orders.manage | sales.manage) + finance.view`), which restricts audit to eligible `product` lines and rejects services or already-priced products.


