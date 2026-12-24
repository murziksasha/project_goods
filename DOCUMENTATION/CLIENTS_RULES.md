# CLIENTS RULES

Related: [ORDER_FLOW.md](./ORDER_FLOW.md) · [SALE_FLOW.md](./SALE_FLOW.md) · [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md) · [index](./README.md)

## Client Status Localization Rule

- Keep client status values in original English.
- Do not translate client status enums in UI labels, API payloads, or documentation.

## Automatic Status (Effective Status) Rule

- Stored `status` on a Client can be empty (`''`, UI label `-`) or one of: `new`, `ok`, `opt`, `vip`, `blacklist`.
- Auto-managed stored values: `''` and legacy/default `new` (created before manual override).
- Manual overrides (automation never changes these): `ok`, `opt`, `vip`, `blacklist`.
- `getEffectiveClientStatusLogic(storedStatus, visitCount)` determines what to display:
  - If stored === 'blacklist' → always 'blacklist'.
  - If stored is a manual override (`ok`, `opt`, `vip`) → use stored as-is.
  - If stored is auto-managed (`''` or `new`) → derive:
    - visits >= 10 → 'vip'
    - visits >= 5 → 'opt'
    - visits >= 3 → 'ok'
    - otherwise → 'new'
- New clients are created with stored status `''` (auto mode). Employee sets `ok` / `opt` / `vip` / `blacklist` to pin a status; set back to `-` (`''`) to resume automation.
- The effective value (not raw stored) is used for badges in lists/tables, status filters, and sale `clientSnapshot.status` at order create/update time.
- Visit count is derived from the number of sales/repairs linked to the client.

## Client Profit / Revenue (Total for Concrete Client)

- Per-client totals use the same order-total logic as dashboard analytics: sum of `getSaleTotal(sale)` per linked sale (line items when present, otherwise `salePrice * quantity`, minus discounts).
- "Client income" column in the clients list uses the aggregate from all known sales for that client.
- When viewing a concrete client's history/card, a total Revenue / profit summary must be shown for the visible rows (in addition to per-row amounts).
- The server-side `/clients/:id/history` returns `stats.totalRevenue` for the full lifetime; the UI may filter by period and recompute for the selection.

## Client Card Tabs

- In `Clients & suppliers -> Clients`, opening a client card shows **5 header tabs** (always visible under the title row):
  1. `Main` — editable client form (name, phones, status, IBAN, note). Save/Cancel live in a sticky footer.
  2. `Orders` — repair orders for this client (`sale.kind === 'repair'`).
  3. `Sales` — sales for this client (`sale.kind === 'sale'`).
  4. `Client devices` — active client devices + Unbind.
  5. `Information` — aggregate stats (orders/sales counts and amounts, total, first/last contact).
- Tab strip uses dedicated `clients-card-tabs` styles (sale-card related-tabs pattern), not body-only scroll content.
- Layout shell is 3 rows (`header` + scrollable `body` + optional `footer` on Main). Tabs live in the header extra row so they stay visible while the body scrolls.
- Clients / Suppliers list tables lead with **Name** (no truncated `Id` column). ID remains in the Filter drawer.
- Hover on **Name** and **Phone** in both `Clients & suppliers` list tables shows a copy icon. Only the icon copies; row click still opens the card and phone `tel:` stays on the number. The client card header phone (blue `tel:` link) uses the same icon. Catalog **Products & Services → Suppliers** phone is the same control (that table lives in the catalog, not this workspace). Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon).
- Status select on Main stores the raw value: `-` (`''`, auto) plus pinned `ok` / `opt` / `vip` / `blacklist`. It must not bind to effective status. Auto mode shows `Auto: {effective}` (status words stay English per the localization rule above).
- Responsive:
  - tabs scroll horizontally on narrow widths;
  - phone + “total for client” share one meta row (desktop/tablet); stack vertically under ~530px;
  - history table becomes label/value cards under ~720px (same pattern as other orders tables);
  - modal uses `100dvh` / full-width near phone widths so content is not clipped.
- Default tab on open from `Clients & suppliers`: `Main`. Last tab is persisted in `localStorage` (`project-goods.client-card-tab`); legacy `services` migrates to `orders`.
- Opening the same card from the Orders or Sales list, an order card, a sale card, or the Create-order blacklist warning does **not** switch the sidebar to Clients. The page stays `orders`. The overlay is portaled to `document.body`, so its backdrop covers the left menu and the top bar. A click on that dimmed area only closes the card. The Clients-menu card stays inside the page column. The URL gains `clientCard=<id>` beside the current `ordersTab` and any `saleId` or `createOrder`. That overlay always starts on `Main` and does not read or write `project-goods.client-card-tab`. Tab changes last only until the overlay closes. Back closes only the overlay; Forward reopens it on `Main`. Refresh with `clientCard` in the URL reopens it. A direct load has no overlay history flag, so closing then replaces the URL and strips `clientCard`.
- The orders overlay footer has **Client list** (`Список клієнтів`) on every tab, immediately left of Cancel when Cancel is shown. The Clients-menu card does not show this button. Clicking it discards unsaved client edits with no confirm, closes the overlay, and opens `Clients & suppliers` on the Clients tab (`project-goods.clients-suppliers-tab` = `clients`). This client's row is selected, the list jumps to the page that contains the row (`createdAt` desc, stored page size), and the row scrolls into view. The card stays closed. Filters and search that hide the row are cleared and that clear is saved in `project-goods.clients-active-filters`. Named saved-filter presets stay. From Create order, Client list also leaves and discards the create-order draft with no confirm. Back from that Clients screen returns to the previous order screen, not the overlay.
- A peek from Orders does not change the Clients list `selectedClientId`, filters, or scroll. Only **Client list** does.
- Saving the client still uses the existing update. The server rewrites `Sale.clientSnapshot`. The browser patches name, phone, phones, and status on the visible orders/sales list, the open order or sale card, and a Create-order draft that still has this client selected. Unsaved device, serial, master, items, prices, and notes on that order stay.
- Unsaved client edits are discarded with no confirm on Cancel, Esc, X, backdrop, Back, and Client list. Only **Save client** writes. Opening an order or sale number leaves the modal and those edits in place.
- On `Orders`, the item column is **Device** (repair device name from the sale `product` snapshot / product line). It must not list service line items. Hover on Device copies that device name.
- On `Sales`, the item column remains **Sale** (product line items), still shown as one visual line `A x1, B x2`. Each product is its own hover target and copies only its name, without `xN`.
- On `Orders` / `Sales`, a chevron beside the number expands that row's saved composition. Several rows may stay open. Every row starts closed. Changing the client or the Orders/Sales tab closes them all. Search, filters, and pagination keep the open rows. The details row spans the table and stays attached to its parent row on the desktop table and in the narrow card layout. Contents match Create order: all saved product and service `lineItems`, original order inside each group, no snapshot substitution, and an explicit empty message. Spec: [ORDER_FLOW.md — Expandable request contents](./ORDER_FLOW.md#expandable-request-contents-2026-11-14).
- The number stays a real link and keeps hover-copy. A plain left-click on the number opens that order or sale in another browser tab under the rules below. The rest of the row, including Device, Sale, date, status, and amount, does not open the card. The chevron only expands or collapses and exposes `aria-expanded` and `aria-controls`.
- On `Orders` / `Sales`, hover on the order/sale number (`r000768`) shows a copy icon. Only the icon copies. Spec: [UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon).
- A bound serial shows as `S/N: {serial}` under the item names. Hover copies the trimmed serial without the `S/N:` prefix. Expanded product serials use the same copy. Empty, whitespace, and repair-placeholder serials have no line and no icon. Service rows have no serials.
- Clicking a serial opens the shared read-only product model modal. A Sales serial uses its product line name. An Orders row serial uses the device name. A missing warehouse product shows the existing unavailable purchase state. The copy icon does not open the modal. The card receives the current employee and the sales list already loaded in the dashboard, so supplier orders load only with the existing view/manage permission and occupied serials use that list. No new API.
- Search on `Orders` matches number, device, serial, and status (placeholder: “Search by number, device, serial, status”).
- Search on `Sales` matches number, product, serial, and status (placeholder: “Search by number, product, serial, status”).
- On the Clients-menu card and on the orders overlay, including Create order, a plain left click on the number opens `getOrderLink(id, kind)` in a browser tab. The current page, the client modal, and a Create-order draft stay open. The source page does not push or replace a history entry for that click.
- The source page remembers one tab per sale id until that page reloads. A later plain left click focuses the remembered tab and does not load the address again. After the tab is closed, the next plain left click opens a new one. A different id gets its own tab. Ctrl+click, Shift+click, the middle button, and the context menu stay native browser actions and do not read or update that memory.
- Order/sale numbers are real links (`<a href={getOrderLink(id, kind)}>`) so the browser context menu offers **Open link in new tab**. Spec: [BROWSER_NAVIGATION.md](./BROWSER_NAVIGATION.md).
- On `Orders` / `Sales`, total is inline next to the phone (`label — amount`); the list starts directly below.
- `Client devices` lists active `Clients goods` records for the selected client only.
- Each device row shows device name, note, activity, and an `Unbind` action.
- `Unbind` follows the same rules as `Clients goods`:
  - unused device (`canRemove = true`) is deleted after confirmation;
  - device used in orders/sales is deactivated (`isActive = false`) after confirmation;
  - inactive devices cannot be unbound again from this tab.
- Device serial numbers remain order-specific and are not shown or edited in this tab.

## Blacklist Status Rule

- `blacklist` is a manual priority client status and must not be replaced by automatic visit-based status logic.
- Clients list rows with `blacklist` status must be visually marked with a red warning treatment and the `blacklist` badge.
- Client lookup suggestions in order creation must visually mark `blacklist` clients before the operator selects them.
- Create-order client lookup and client/supplier merge search follow the dismiss-without-select rule: [SPEC_SUGGESTIONS_BEHAVIOR.md](./SPEC_SUGGESTIONS_BEHAVIOR.md#dismiss-without-select-rule).
- The blacklist warning in order creation must open the matched client card over Create order when clicked, so the operator can inspect the note/reason. It uses the orders overlay above (`page` stays `orders`). It does not switch to the Clients menu.
- `blacklist` is a warning state, not a hard validation block: creating repair and sale orders remains allowed.

## Additional Client Phones

### Goal

Allow operators to add any number of additional phone numbers directly in the
client card Main tab. The existing `phone` field remains the primary phone and
continues to be shown in tables, headers, order snapshots, and print forms unless
a later feature explicitly adds phone selection per order.

### User Experience

- In the client card Main tab, the Phone field should become a phone list.
- The first row is the primary phone and is always present.
- A small icon-style `+` button beside the phone section adds another phone row.
- Each added row has its own input and a small remove button.
- Removing an additional phone must not remove or clear the primary phone.
- Empty additional rows should be allowed while editing, but should be ignored
  when saving.
- Duplicate phone numbers inside the same client card should be blocked before
  save.
- Duplicate phone numbers across different clients should show the same style of
  validation feedback as the current primary-phone uniqueness error.
- The modal header should keep showing the primary phone. Additional phones can
  be shown in the Main tab only for this first implementation.
- The Add client panel may stay primary-phone-only unless the implementation
  intentionally expands that flow too; the requested scope is the client card.

### Data Contract

- Add `phones: string[]` to the client API shape.
- Keep `phone: string` as the canonical primary phone for backward
  compatibility.
- `phones[0]` must always equal `phone` after normalization.
- Existing clients without `phones` are interpreted as `{ phone, phones:
[phone] }`.
  [phone] }`.
- API create/update payloads should accept either the old `{ phone }` shape or
  the new `{ phone, phones }` shape.
- Normalization must trim, normalize Ukrainian phone formats, remove empty
  additional entries, and de-duplicate after normalization.
- A payload with only additional phones and an empty primary phone is invalid.

### Backend Plan

1. Extend `backend/src/domain/shared/types.ts` with optional `phones`.
2. Extend `normalizeClientPayload` in `backend/src/shared/lib/parsers.ts` to
   normalize a phone array and force the first normalized phone into `phone`.
3. Extend `backend/src/domain/client/model.ts`:
   - add `phones: { type: [String], default: [] }`;
   - keep `phone` required and unique;
   - include `phones` in `searchText`;
   - add validation that `phones` is non-empty after normalization and has no
     duplicates.
4. Add a unique index strategy for additional phones. Preferred approach:
   create a separate normalized `phoneIdentities: string[]` field with a unique
   multikey index. This protects primary and additional phones across all
   clients. If MongoDB index constraints conflict with empty arrays or existing
   duplicates, add a migration/repair step before enabling the index.
5. Update `assertUniqueClientPhone` in
   `backend/src/domain/client/service.ts` to check all normalized phone
   identities, not only `phone`.
6. Sale snapshots store `phones: string[]` for new and updated orders. Legacy
   orders without `phones` in the snapshot still match by primary phone only.
7. Update client import/export after the core change:
   - export additional phones as a separate semicolon-delimited column;
   - import the column into `phones`;
   - keep old workbooks compatible.

### Frontend Plan

1. Extend `frontend/src/entities/client/model/types.ts`:
   - `Client.phones: string[]`;
   - `ClientFormValues.phones?: string[]` or a required array once every caller
     is migrated.
2. Extend `ClientMainForm` and `ClientDraft` in
   `frontend/src/widgets/dashboard/model/clients-workspace.ts`.
3. When opening a client card, hydrate the form as:
   - `phones = client.phones?.length ? client.phones : [client.phone]`;
   - `phone = phones[0]`.
4. In `frontend/src/widgets/dashboard/ui/clients/ClientCardModal.tsx`, replace the
   single Phone label with a compact phone-list component:
   - primary input;
   - repeated additional inputs;
   - icon-style add/remove controls;
   - per-row validation text.
5. Keep `onValidatePhone` behavior but adapt it to validate all non-empty phone
   rows. It should return false if any row is invalid or duplicated.
6. Update client search/filter helpers so query matching includes additional
   phones. The list phone rule is in [Search Rule](#search-rule).
7. Update blacklist matching to compare the input phone against every phone on
   blacklist clients.
8. Client lookup, merge search, client filters, and order filters must match
   any stored phone with that same rule. Suggestion rows may show all phones
   compactly; selected client fields keep the primary phone for display.

### Merge Rule

- Client 1 is the merge target and keeps its primary phone.
- All phones from Client 2 are appended to Client 1 unless already present.
- Client 2 is deleted after merge.
- Sales and history from Client 2 move to Client 1.
- Merge fails if any merged phone already belongs to a third client.
- Both **Clients** and **Suppliers** merge dialogs reuse the unified `CatalogRecordMergeModal<T>` component (`features/catalog-duplicate-merge`), identical to Products & Services.
- **UI & Layout:**
  - Target (Surviving) and Source (To delete) search inputs with dismissible, scrollable suggestions (no overflow clipping).
  - Search matches names and any associated phone numbers (including additional phones).
  - "Swap" (↕) button swaps Target and Source selections instantly.
  - Side-by-side comparison cards highlight the surviving record (green badge) and the record to remove (warning badge) with notes and phone details.
  - Confirmation triggers `onMergeClients` or `onMergeSuppliers`.
- **Clients Merge Logic:**
  - Target client keeps its primary phone; all phones from Source client are appended to Target unless already present.
  - Source client is deleted after merge.
  - Sales and history from Source client move to Target client.
  - Merge fails if any merged phone already belongs to a third client.
- **Suppliers Merge Logic:**
  - Target supplier survives; Source supplier is deleted.
  - Linked records and data are transferred to Target supplier.

### Search Rule

- Every normalized phone on a client is globally unique.
- For phone-like input (digits and common phone punctuation, without letters), ignore separators in both the query and stored phone. Ukrainian `+380…`, `380…`, and `0…` compare as the local `0…` form; other countries retain their typed digits. Match a fragment anywhere after three local digits: `+38063` and `063` both match `063…`; `+3806` and bare `+380` do not trigger phone matches. Lettered order numbers, serials, and product codes keep literal text matching.
- Apply this rule to primary and additional phones in Clients and Suppliers list search, their filters, `GET /clients?query=` / `GET /suppliers?query=`, order and sale list `q` and client filters (including legacy snapshots), and client/supplier merge search. Existing create-order client lookup also uses the client phone matcher. Other domain lookups keep their existing query behavior.
- A list row keeps the primary phone visible and shows the first matching additional phone when a phone query or filter is active. Each shown number has its own copy control; Clients and Suppliers numbers retain their `tel:` links ([UI_DESIGN_SYSTEM.md — Hover copy icon](./UI_DESIGN_SYSTEM.md#hover-copy-icon)). Matching notes remain inside the card.
- Clients list text search covers ID, name, email, address, registration ID, IBAN, and note; Suppliers covers name, note, and supplier order. Status remains in its dedicated filter.
- Filter panels on Clients and the Suppliers tab include the top-right close `×` (`.orders-filter-panel-close`), hiding the panel without resetting draft filters. Escape closes Save filter sheet first, then the panel.
- The shared Save filter sheet portals to `document.body` (z-index 120), closes only after a successful save or on `×` / Cancel / Escape, and choosing a preset from inside the sheet applies it and closes the sheet while leaving the gray panel open. Reopening the sheet during an in-flight save preserves the reopened sheet on completion.
- Use `backend/src/scripts/backfill-client-phones.ts` with dry-run before
  applying legacy phone backfill in production.

## Page Layout and Tabs

- The Clients & suppliers section (`page=clients`) uses the `.orders-page` shell with `.orders-tabs` and `<a href="/?page=clients&clientsTab=<clients|suppliers>">` `.orders-tab` links (supporting right-click “Open link in new tab”, middle-click, Ctrl/Cmd+click, and Back/Forward history). `clientsTab` in the URL overrides `localStorage` (`project-goods.clients-suppliers-tab`).
- The page tab row sits flush on the top edge of the `.orders-page` card at the same distance under the topbar as Orders.
- The space under the tab row is 12px (`.clients-workspace > .orders-tabs { margin-bottom: 0; }` cancels double-spacing against the 12px grid gap).

### Tests

- Backend parser tests:
  - legacy `{ phone }` payload still works;
  - `{ phone, phones }` normalizes primary and additional phones;
  - empty additional values are removed;
  - duplicates collapse or fail according to the final validation decision.
- Backend service tests:
  - cannot create two clients where one client's additional phone equals the
    other client's primary phone;
  - cannot update a client to use another client's additional phone;
  - updating a client's own phones does not falsely trigger uniqueness errors.
- Frontend model tests:
  - client filters match additional phones;
  - blacklist matching detects additional phones.
- Component tests:
  - clicking `+` adds a phone row;
  - remove deletes only additional rows;
  - Save is disabled or blocked when an additional phone is invalid.
