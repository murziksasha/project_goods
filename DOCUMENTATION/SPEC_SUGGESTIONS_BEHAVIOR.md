# Suggestions Behavior Spec

Related: [ORDER_FLOW.md](./ORDER_FLOW.md) · [SALE_FLOW.md](./SALE_FLOW.md) · [ORDER_CARD.md](./ORDER_CARD.md) · [SALE_CARD.md](./SALE_CARD.md) · [CLIENTS_RULES.md](./CLIENTS_RULES.md) · [SUPPLIER_ORDER_FLOW.md](./SUPPLIER_ORDER_FLOW.md) · [index](./README.md)

## Scope

Applies to all lookup/autocomplete suggestion lists in the project.

## Rule

When a user selects an entity from suggestions:

1. The selected entity data must be applied with existing business logic (unchanged).
2. The suggestion list must hide immediately in UI.
3. Suggestions may appear again only after user starts a new manual edit in the related input.

## Dismiss Without Select Rule

Canonical UI rule for every lookup/autocomplete list (clients, devices, products, services, suppliers, merge selectors).

Does **not** apply to always-visible chooser lists:

- `SerialBindModal` serial checklists
- `OrderDetailDeviceModal` device picker (`.order-device-options`)

When a suggestion list is open:

1. Pointer down outside that field’s **input and list** hides the list.
2. Escape hides the list and must not close the parent modal/page on that same keypress (window capture + `stopPropagation`).
3. The input value is unchanged; no suggestion is applied; no entity is bound.
4. Clicking the same field input does not hide the list.
5. After hide (dismiss **or** select), the list stays hidden until the operator adds or deletes at least one character in that field.
6. Focus-only does not re-open a dismissed list.
7. Debounce, min-length, ranking, and select-apply rules are unchanged.

When another modal is open above a lookup, its background suggestions must not intercept Escape. Only suggestions belonging to the topmost `.modal-backdrop` consume that keypress; otherwise the topmost modal handles it. This includes device lookups still loading behind create-order history's serial-purchase modal.

**Device #1 example:** operator types `Телевізор Samsung`, longer catalog names stay in the list (`… 32`, `… 55`). Click Issue / Paid / other form chrome (or Escape) -> list gone, field still `Телевізор Samsung`. Save uses that typed name. Typing or deleting one character re-opens lookup.

**Create new:** dismissing the list does **not** mean “no active matches”. `Create new` on Device #1 stays disabled while active catalog matches exist (see **Create Order Device Rule**).

Implementation: `frontend/src/shared/lib/useDismissibleSuggestions.ts`. Attach `rootRef` to the widget that contains the input; attach `panelRef` when the list is not a DOM child of that widget. Visibility is `isActive && dismissedQuery !== query`.

## Product Lookup Rule (Create Order Sales Tab)

For `Create order -> Sales order` product rows (not rapid sale):

1. Lookup uses `buildOrderDetailProductSuggestions` — see **Card And Create-Order Products Lookup Rule** below.
2. Rapid sale uses a separate builder and rules — see **Rapid Sale Product Lookup Rule**.

## Rapid Sale Product Lookup Rule

For `Rapid sale` (`RapidSaleModal` product search):

1. Builder: `buildRapidSaleStockSuggestions` in `frontend/src/widgets/dashboard/model/rapid-sale-line-items.ts` (wraps `buildCreateOrderProductSuggestions`).
2. **Stock only** — no catalog fallback; non-selectable rows are filtered out.
3. Warehouse-scoped via `filterProductsByWarehouse` on the selected warehouse.
4. Lookup matches normalized `name`, `article`, `serialNumber`, and stock `note`.
5. Minimum query length: 2 characters; debounce: 200 ms.
6. Order, applied before the result limit:
   1. name `sortOrder` (manual reorder)
   2. match rank: exact serial, exact article, partial serial, partial article, partial name
   3. name
   4. receipt age ascending (`purchaseDate`, else `createdAt`) — oldest unit at the top. Same-name serials share `sortOrder`, so they follow this age. Do not keep the `GET /products` `createdAt` descending order.
7. Suggestions render inline below the product entry row (`.rapid-sale-suggestions`), not as a floating overlay — fixed max-height with internal scroll.
8. Suggestions are hidden while `selectedProductId` is set **or** the list was dismissed without select; they return only after the operator edits the search input (which also clears the product binding). Dismiss without select keeps the typed query (see **Dismiss Without Select Rule**).
9. Selection is two-step: click suggestion → pre-fill entry row → operator clicks `Add product` to move line into draft.

## Rapid Sale Serial Dedup Rule

For `Rapid sale` product suggestions (`buildRapidSaleStockSuggestions`):

1. A row is eligible only when it would be visible in Stock balances for the selected warehouse: `quantity > 0`, and not linked to an issued sale (`getIssuedSaleProductIds` on the loaded sales). Active + `freeQuantity > 0` still applies.
2. Before calling `buildCreateOrderProductSuggestions`, collect occupied serial numbers from:
   - `draftItems[]` already confirmed with `Add product`
   - `pendingSerialNumbers[]` currently bound in the active product entry row
   - `GET /sales/occupied-serials` for the candidate serials of the current query (`getOccupiedSerialNumbers`). This is the occupancy source of truth. Do not treat the paged `GET /sales?limit=500` list as complete.
3. When that occupied set is non-empty, merge an in-memory pseudo-sale built by `buildInMemorySerialUsageSale` (`frontend/src/widgets/dashboard/model/order-line-serials.ts`) into the `sales` argument with `currentSaleId: ''`.
4. Reuse existing `getSaleSerialUsage` / `getProductSerialAvailability` rules; do not duplicate availability logic in the modal.
5. Occupied serials must not appear as selectable stock suggestions. Exclude them before the result limit.
6. If `GET /sales/occupied-serials` fails, omit every serialized candidate. Non-serialized in-stock rows may still appear. Do not fall back to the paged sales list.
7. Removing a draft line frees its serial for suggestions again. A serial still occupied on a saved sale/order stays hidden.
8. `validateRapidSaleDraft` and `Add product` must reject duplicate serial numbers inside the same rapid-sale draft (`orders.rapidSale.errors.duplicateSerial`).

## Card And Create-Order Products Lookup Rule

For `Create order -> Sales order`, opened **sale card**, and **repair order card** -> `Products` add-row input:

1. Lookup must **never** match `note` on stock or catalog rows.
2. Minimum query length is 2 characters; suggestions are debounced per field (250 ms).
3. Input placeholder: `orders.detail.lineItems.addProductPlaceholder` (`Name, serial or article` / `Назва, серійний номер або артикул`).
4. Mode split:
   - **Stock mode** (query matches at least one stock `serialNumber` or `article`, exact or partial): show selectable warehouse stock rows only.
   - **Catalog mode** (all other queries, including product name): show `catalog-products` matches by `name` only.
5. Stock mode ranking: exact serial, exact article, partial serial, partial article.
6. Stock suggestion rows must show warehouse name in bold, then `price / article / serial / availability`.
7. Frontend helper: `buildOrderDetailProductSuggestions` in `frontend/src/widgets/dashboard/model/create-order-products.ts`.
8. Selection behavior:
   - **Opened cards**:
     - Stock suggestion with a bound `serialNumber`: click immediately adds one atomic row (`quantity = 1`, `productId`, `serialNumbers[]`).
     - Stock suggestion without `serialNumber`: click pre-fills name/price only; operator confirms with `Add product`; serial binding uses the existing `Serials` modal flow.
     - Catalog suggestion: click pre-fills name/price and stores `catalogProductId`; operator confirms with `Add product`; serial binding uses the `Serials` modal flow.
     - Catalog suggestion with matching selectable warehouse stock by `name`: always pre-fills to stock (`selectedProductId`, retail price, `priceTier: retail`); operator confirms with `Add product`; serial binding uses the `Serials` modal flow (no immediate atomic add).
   - **Create order -> Sales order**:
     - Stock suggestion with `serialNumber`: pre-fills the active product row with `productId` and bound serial (`quantity = 1`).
     - Stock suggestion without `serialNumber`: pre-fills the active row with `productId`, name, and retail price (`getRetailSalePrice` / `formatRetailSalePrice`; fallback to purchase `product.price` when retail is missing or `<= 0`). The prefilled retail price stays the unit price when qty changes.
     - Catalog suggestion: pre-fills the active row with `catalogProductId`.
     - Catalog suggestion with matching selectable warehouse stock by `name`: pre-fills stock price hints (`productId` for R/W toggle, retail price via `getRetailSalePrice`) but does **not** bind `serialNumber`; the prefilled retail price stays the unit price when qty changes; operator may edit `qty > 1`; save omits `productId` when serialized stock is matched and `qty > 1` until serial binding in the opened card.
9. Stock eligibility (serial/article rows and `findSelectableStockProductByName`):
   - A unit is eligible only when it would be visible in Stock balances: `quantity > 0`, and not linked to an issued sale in the loaded sales (`getIssuedSaleProductIds`). Active + `freeQuantity > 0` still applies.
   - Serials returned by `GET /sales/occupied-serials` for the current query are excluded, including serials bound on a sale/order outside the loaded sales page. The paged sales list is not the occupancy source.
   - Unsaved serials already on the open card, or on other Create order rows, stay excluded.
   - If `GET /sales/occupied-serials` fails, omit every serialized candidate. A no-serial in-stock row may still appear. Do not fall back to the paged sales list.
   - Name resolution prefers a no-serial stock row among units that pass this gate. If occupancy failed, skip serialized namesakes.
10. Suggestions filter, then sort, then cut to the limit of 8. A cut before the sort is wrong.
    - **Catalog-name search keys**: `sortOrder` (manual reorder), then `name`.
    - **Stock search keys**: `sortOrder`, stock-mode rank (exact serial, exact article, partial serial, partial article), then `name`.
    - Same-name serials sit together; the card sorts them by match rank then name (Rapid sale stock splits them by receipt age). The lower serial jumping back up is not a bug; its drag handle stays, and the other names still move.
    - This rule does not use receipt age. Apply the eligibility filter before the limit of 8.

## Modal Layout Rule

In modal forms with lookup fields (supplier/client/product/service/device):

1. Suggestion dropdowns must be rendered out of document flow (overlay/absolute layer).
2. Dropdown must be visually attached to its input and open directly below the field.
3. Opening/closing suggestions must not change modal grid height or shift surrounding controls.
4. This is a presentation-only rule and must not alter existing search, debounce, or selection business logic.

**Exception — `Rapid sale`:** product/service suggestion lists stay in normal document flow below their entry rows (`.rapid-sale-suggestions`). Height is capped with internal scroll so the entry panel layout stays stable. Background page scroll is locked while the modal is open (`useLockBodyScroll`).

## Notes

- This rule applies uniformly for clients, products, devices, suppliers, services, and merge selectors.
- All merge selectors (Products, Services, Client devices, Clients, Suppliers) share `CatalogRecordMergeModal` from `features/catalog-duplicate-merge` for unified dismissible suggestions, keyboard handling, and scrolling.
- Debounce/min-symbol thresholds for loading suggestions are configured per field and do not change this rule.

## Create Order Device Rule

For `Create order` -> `Repair order` -> `Device #1`:

1. Candidate source is the full active Clients goods list (`queryKeys.clientDevices` cache, or `GET /client-devices` without `query` when cache is empty), filtered client-side by query tokens in `name`, `serialNumber`, and `note` (no `GET /client-devices?query` and no `searchText`). The 8-item limit for products does not apply here; all matching deduplicated rows are shown in the scrollable panel.
2. `Create new` must be disabled when an existing device is selected from suggestions.
3. `Create new` must be disabled when input has an exact existing device match (case-insensitive).
4. `Create new` must stay disabled while active catalog matches exist, even if the suggestion list was dismissed without a select.
5. This prevents accidental overwrite/update flows for existing catalog devices and avoids duplicate-creation confusion.
6. Repair Save still accepts the typed device name (≥ 2 characters) without selecting a suggestion.

## Reorderable Suggestions Behavior (Drag & Drop, Visual Arrows, Keyboard Navigation)

Unified interaction model for suggestion lists that support reordering, ranking, and rapid keyboard navigation.

### Scope & Supported Entry Points

Applies uniformly across all reorderable suggestion lists in the system:

1. **Create Order -> Sales Order**:
   - Products search input (`CreateOrderSaleSection`)
   - Services search input (`CreateOrderSaleServicesSection`)
2. **Rapid Sale Modal**:
   - Products search input (`RapidSaleModal`)
   - Services search input (`RapidSaleModal`)
3. **Order Detail Card (Repair & Sale Cards)**:
   - Products add-row input (`OrderDetailLineItemsPanel`)
   - Services add-row input (`OrderDetailLineItemsPanel`)
4. **Supplier Order Modal**:
   - Supplier search input (`SupplierOrderModal`)

### Keyboard Navigation & Shortcuts

When a suggestions dropdown is visible and has active suggestions:

- `ArrowDown`: Moves active highlight down by one suggestion (wraps from last to first item).
- `ArrowUp`: Moves active highlight up by one suggestion (wraps from first to last item).
- `Enter`: When a suggestion is active (`activeIndex >= 0`), selects and applies the active suggestion, then dismisses the suggestion list.
- `Alt + ArrowDown`: Moves the currently highlighted item down one position in the suggestion order, updating its rank.
- `Alt + ArrowUp`: Moves the currently highlighted item up one position in the suggestion order, updating its rank.
- Focus is preserved on the search input throughout keyboard interactions.

### Visual Reorder Controls (`ReorderableSuggestionItem`)

Each suggestion item row renders interactive reordering controls when reordering is permitted (`canReorder = true`):

1. **Drag Handle (`suggestion-drag-handle`)**:
   - Renders with grip icon (`⋮⋮`).
   - Draggable using HTML5 Drag and Drop API (`onDragStart`, `onDragOver`, `onDrop`, `onDragEnd`).
   - Moving or dropping an item updates list order immediately and applies visual states (`is-dragging`, `is-drag-over`).
2. **Shift Buttons (`suggestion-shift-buttons`)**:
   - **Move Up (`↑`)**: Moves the item one position upward in the suggestion list. Disabled for the first item (`isFirst = true`).
   - **Move Down (`↓`)**: Moves the item one position downward in the suggestion list. Disabled for the last item (`isLast = true`).
   - Clicking shift buttons stops propagation and prevents input blur.

### Persistence & Synchronization

When reordering occurs (via drag-and-drop, shift buttons, or `Alt+Arrow` shortcuts):

1. **Local State**: The visible list updates immediately in memory to provide instantaneous feedback.
2. **Backend Persistence**:
   - Products:
     - **Name rule & compact numbering**: One `sortOrder` per product name, case-insensitive, trimmed. The same number is stored on the catalog product and on every stock unit with that name. Renumber the open list by distinct names in first-seen order: `0, 1, 2…`. A repeated name keeps the upper row’s number and does not leave a gap (`Кабель`, `Оплата сервису ТВ`, repeated `Кабель`, `Блок` saves `0, 1, 2`). Names not on screen keep their old number; if still `0`, the next search may show a different 8 (successful save). Persist via `PATCH /products/reorder` with `{ items: Array<{ name: string, sortOrder: number }> }`.
     - **Page-list update & rebuild on success**: On success of the latest drop, write the new numbers onto the catalog and stock rows this page already holds (`setQueryData` for `queryKeys.catalogProducts` and `queryKeys.products`) without waiting for a refetch. If the dropdown is still showing the drop (search text unchanged), rebuild it immediately from the saved numbers (repeated names jump together immediately, and the list may display a different 8). If the search text already changed, only patch the page lists; the following search shows the new order.
     - **Latest-drop rule & stale-response prevention**: Track a generation so an earlier response cannot patch or snap back. Only the later drop may patch, rebuild, or snap back.
     - **Stale refetch overlay**: When a refetch lands without the latest saved numbers, overlay those numbers so an older poll or refresh cannot wipe the page lists. When the refetch already contains those numbers, take it. While that save is in flight, the open dropdown keeps the unsaved drop; a refresh must not rebuild it, but a new search shows the last stored order, not the unsaved drop.
     - **Snap-back on failure**: When the latest save fails, leave the page lists on the last success, snap the open list back to that order (rebuilt from unpatched lists), and show the existing reorder error without adding a new message.
   - Services: `PATCH /services/reorder` with `{ items: Array<{ id: string, sortOrder: number }> }`.
   - Suppliers: `PATCH /suppliers/reorder` with `{ items: Array<{ id: string, sortOrder: number }> }`.
3. **Cache Invalidation**: On successful API response, the relevant React Query cache is invalidated (`queryKeys.products`, `queryKeys.services`, or `queryKeys.suppliers`) to synchronize all application views.
