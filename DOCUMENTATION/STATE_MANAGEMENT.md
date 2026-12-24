# State Management and Multi-User Roadmap

Related: [ARCHITECTURE.md](./ARCHITECTURE.md) · [API.md](./API.md) · [BROWSER_NAVIGATION.md](./BROWSER_NAVIGATION.md) · [index](./README.md)

## Current State (implemented)

- Server collections live in TanStack Query (`products`, `sales` compact lists, `clients`, catalog, services, employees, suppliers, settings).
- `useDashboardPage` still owns forms, filters, and mutation orchestration (`dashboard-actions.ts`).
- Sales **list** uses `compact=1` (no `timeline` / `paymentHistory`). Order/sale cards load the full document via `GET /sales/:id` (`useSaleDetail`).
- Orders/Sales tables request `GET /sales?page&pageSize` (`{ items, total, page, pageSize }`). Kanban loads visible pipeline statuses (`kanbanVisibleRepairStatuses`, including last column `away`) with `page=1` and `pageSize=500`. The Kanban master choice is on that request (`masterIds`, `includeUnassignedMaster`), not a client-only pass over an unfiltered page. Spec: [REPAIR_KANBAN_SPEC.md](./REPAIR_KANBAN_SPEC.md#master-filter-kanban-toolbar-only). Command palette still uses a capped compact dump (`limit=500`).
- Queries are page-scoped where safe (warehouse/catalog/clients). Sales stay loaded for command palette.
- Polling is visibility-aware (15s on the active orders/stock/clients surface, including the Kanban orders tab; paused when the tab is hidden).
- `GET /api/events/stream` (SSE) invalidates matching query keys after mutations so other LAN users refresh without a full reload.
- UI shows `Last sync` time in topbar.
- Optimistic concurrency: `409` reloads latest data and asks the user to retry. Sale writes are atomic and history is append-only: [Sale write concurrency](#sale-write-concurrency).

## Goal

Support stable concurrent work for 3-5 users with minimal conflicts and stale data issues.

## Phase Plan

1. Phase 1: Safe refresh after mutations
- Add targeted refetch after create/update/delete for critical entities.
- Keep local optimistic updates, but sync with backend right after.
- Expose sync timestamp in UI.

2. Phase 2: Optimistic concurrency control
- Add version checks (`updatedAt` or `__v`) in update endpoints.
- Return `409 Conflict` on stale updates.
- Frontend handles `409` by reloading latest data and notifying user.

3. Phase 3: Query cache layer
- Migrate server-state to TanStack Query.
- Use `invalidateQueries` after mutations.
- Configure focus/reconnect refetch and reasonable `staleTime`.

4. Phase 4: Near real-time updates
- Visibility-aware polling on the active workspace.
- SSE `GET /api/events/stream` (`resource.changed`) → `invalidateQueries`.

5. Phase 5: Backend transaction hardening
- Wrap stock/payment critical paths in Mongo transactions.
- Ensure atomic updates and race-safe conditions.

## Operational Rule

For any mutation that can affect shared screens (orders, sales, stock, client devices), backend is source of truth and frontend must refresh corresponding collections immediately.

## Page-Size Preference Rule (2026-10-21)

- Bottom `PaginationPanel` page size preferences are stored per-browser in `localStorage` under `project-goods.page-sizes` as a single JSON map of list keys to allowed numbers (`10 | 30 | 50 | 100 | 200`).
- **Device map wins**: this browser's preference wins over the hardcoded `30`, over named filters stored on the server, and over another employee on the same PC. One size per list, shared by every account on this browser. Another browser starts at `30`.
- **Named filters do not store page size**: server-persisted named saved filters (`/api/saved-filters`) never store or override page sizes; only filter criteria belong to named filters.
- **Allowed values**: `10 | 30 | 50 | 100 | 200`. Any other value is ignored and falls back to `30` without writing to storage.
- **Per-list keys**:
  - `orders`: Repair orders table
  - `sales`: Sales table
  - `supplierOrders`: Supplier orders table
  - `ordersInformationRepairs`: Orders Information, repairs detail
  - `ordersInformationSales`: Orders Information, sales detail
  - `ordersInformationProcurement`: Orders Information, procurement detail
  - `ordersReportsRepairs`: Orders Reports, repairs register
  - `ordersReportsSales`: Orders Reports, sales register
  - `ordersReportsProcurement`: Orders Reports, procurement register
  - `warehouse`: Warehouse stock and receipts
  - `warehouseInformationProducts`: Warehouse information, products
  - `warehouseInformationLocations`: Warehouse information, locations
  - `warehouseInformationSuppliers`: Warehouse information, suppliers
  - `clients`: Clients table
  - `clientSuppliers`: Suppliers table on the Clients page
  - `catalogProducts`: Catalog client-devices tab
  - `catalogCatalogProducts`: Catalog products tab
  - `catalogServices`: Catalog services tab
  - `catalogSuppliers`: Catalog suppliers tab
  - `accountingTransactions`: Accounting transactions (note: transaction filters themselves—`type`, `currency`, `fromCashboxId`, `toCashboxId`, `cashboxId`, `note`, `category`, `dateFrom`, `dateTo`, `amountFrom`, `amountTo`—are kept in in-memory React state only, not `localStorage` or URL query params)
  - `accountingInformation`: Accounting information, transactions detail
  - `accountingReports`: Accounting profit reports (margin table)
  - `accountingReportDetails`: Accounting profit reports (source-record detail)
  - `settingsBackups`: Settings backups
- Changing the page-size dropdown resets the list to page 1. Current page number is never stored in `project-goods.page-sizes`.
- Warehouse filter blob migration: page size leaves `project-goods.warehouse-filters` and is copied once to `project-goods.page-sizes` if absent (seeded from `project-goods.warehouse-filters.<employeeId>` then unscoped `project-goods.warehouse-filters`). Subsequent warehouse filter writes omit `pageSize`.
- Orders Reports filter settings migration: `pageSize` leaves `project-goods.orders-reports-settings` and is migrated once on initial launch to `ordersReportsRepairs`, `ordersReportsSales`, and `ordersReportsProcurement` in `project-goods.page-sizes` if valid (`10 | 30 | 50 | 100 | 200`), falling back legacy `25` to `30`. Subsequent filter writes omit `pageSize`, and filter reset never clears stored page sizes.

## Stock Receipt Preferences Rule (2026-10-21)

- Stock receipt dialog choices inside `SupplierOrderModal` are stored per-browser in `localStorage` under `project-goods.stock-receipt` as a single JSON object.
- **Client-only and per-browser**: Device choices win over initial defaults. The preference is shared by every account/login on this browser profile and is not cleared on logout. It is not saved per employee and has no server copy.
- **Stored fields**: `autoGenerateSerialNumbers` (boolean), `autoGenerateArticles` (boolean), `printSerialNumbers` (boolean), `warehouseId` (string), `locationId` (string; `""` for no locations).
- **Read/write semantics & fallback**: Read on open ("Receive to stock" click); writes occur only on explicit user control changes (`onChange`). Fallback lookups (missing warehouse or missing location) never write to storage. Full specification: [WAREHOUSE_FLOW.md §11.1](./WAREHOUSE_FLOW.md#111-article-behavior-and-local-preferences-in-take-on-charge-modal).

## Filters Persistence Rule (2026-05-08)

- Filter and search settings must persist across browser reload (`F5`) for all dashboard workspaces that expose filters/search.
- Persisted state must be restored automatically on page load and immediately applied to the list/query result.
- This includes at least: Orders filters, Clients filters, Supplier Orders filters, Warehouse search/filter mode, and dashboard-level catalog/orders search inputs.
- `Orders -> Supplier Order` and `Orders -> Information` share the supplier-order filter state, so the analytics tab reflects the same persisted search/status/payment/date/starred working set as the supplier-order table.
- `Orders -> Reports` persists last-used kind, mode, filters (period, dates, status, master/manager/client/supplier ids, search `q`, exact `lineName`, line kind, payment method, unpaid/overdue flags), visible columns per kind, groupBy, and sort in `localStorage` key `project-goods.orders-reports-settings`; page sizes are stored separately in `project-goods.page-sizes` per kind (`ordersReportsRepairs`, `ordersReportsSales`, `ordersReportsProcurement`) with default 30. Saved presets are server state in the `ordersReport` scenario domain (`GET/POST/PUT/DELETE /api/scenarios`, 50-cap, `horizonDays` default 30). **Reset** clears the local key and restores defaults (Repairs / Register / `last30`, finance columns off) without clearing stored page sizes.
- `Orders` and `Sales` each persist their active `favoritesOnly` starred filter with the rest of the order filters.

## Dashboard Settings Storage Rule (2026-06-23)

- **Settings → Dashboard** tab fields (`dashboardPreferences`) are **server state**: persisted in **MongoDB** via `PUT /api/settings` when the user clicks **Save settings**.
- Until Save, dashboard tab edits exist only in in-memory `settingsForm` and are lost on reload.
- **Market & weather widget** display overrides (collapse, hidden currencies/providers, per-browser location/view toggles) are **client state** in `localStorage` key `project-goods.dashboard-widget-overrides`; they apply immediately and are not shared across browsers or users.
- Effective widget behavior = MongoDB defaults merged with local overrides (`getEffectiveDashboardWidgetSettings`).
- Full field list, API flow, and merge rules: [BUSINESS_DASHBOARD.md](./BUSINESS_DASHBOARD.md#settings-storage-dashboard-tab-vs-widget-drawer).
- **Print form layout** (content margins, page/label size, orientation) uses a two-layer model like dashboard widgets:
  - **Server (MongoDB)** — template content, blocks, titles, and other shared print-form fields saved through `PUT /api/settings` on **Save settings**.
  - **Browser localStorage (per employee)** — personal layout tuning in `project-goods.print-form-overrides.{employeeId}`; written only on **Save settings**, not while editing fields. Until Save, layout edits live in in-memory `settingsForm` and are lost on reload.
  - On load and for order printing, the frontend merges stored overrides onto server `printForms` for the logged-in employee (`applyPrintFormLocalOverrides`).
  - Full rules: [PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md#content-margins-and-per-user-layout-storage).

## Tab Persistence Rule (2026-05-29)

- Active dashboard tabs must persist across browser reload (`F5`) so users return to the last working view instead of falling back to `Main`.
- The persisted tab state is stored in `localStorage` and restored automatically on mount unless a deeper navigation state explicitly overrides it.
- This applies to the main dashboard page, `Settings`, `Accounting`, `Products & Services`, `Clients & Suppliers`, `Warehouse`, and the nested workflow tabs inside create/edit cards.
- Nested examples that must remember their last tab: `Accounting -> Finance settings`, `Clients -> client card` (Clients menu only; `project-goods.client-card-tab`), `Clients -> create client modal`, `Orders -> order detail related block`, and `Create order -> request tabs`.
- The client card opened from Orders (`clientCard` on `page=orders`) does not read or write that tab key. Each open starts on `Main`. Switching tabs lasts until the overlay closes.
- URL-driven navigation still wins when the user opens a specific page/tab via route or link (including opening a section tab in a new browser tab via right-click / middle-click / Ctrl+click), and opening a tab via URL also updates that section's `localStorage` last-tab preference.

## Browser Back/Forward Navigation (2026-06-22)

- In-app navigation must stay inside the SPA when the user presses browser **Back** or **Forward**.
- Implementation uses the native History API (`history.pushState` for user steps, `history.replaceState` for auth, permission redirects, one-time URL normalization, and the orders client-card cases in [BROWSER_NAVIGATION.md](./BROWSER_NAVIGATION.md)).
- React Router is intentionally not used; overhead is one `popstate` listener in `DashboardPage` plus lightweight URL strings.
- **URL is the source of truth** during `popstate`; `localStorage` tab fallbacks apply on first load / empty URL, not when traversing history.
- Route-level state lives in query params (`page`, `ordersTab`, `saleId`, `createOrder`, `clientCard`, `accountingTab`, `warehouseTab`, `catalogTab`, `clientsTab`, `settingsTab`, `employeesTab`). Each section tab param is valid only on its owning `page`; `clientCard` is only valid on `page=orders`. Heavy payloads (sales lists, client history, workspace data) must not be stored in `history.state`. The orders client-card overlay may store only `{ clientCardOverlay: true }` so Back closes the modal. Full rules: [BROWSER_NAVIGATION.md](./BROWSER_NAVIGATION.md).
- Central module: `frontend/src/shared/config/routing.ts` (re-exported by `frontend/src/pages/dashboard/model/dashboard-navigation.ts`).
- Full spec: [BROWSER_NAVIGATION.md](./BROWSER_NAVIGATION.md).

## Sidebar UI Persistence Rule (2026-05-19)

- Dashboard main menu collapsed/expanded state must persist across browser reload (`F5`).
- On page load, sidebar must restore to the last user-selected state without extra user action.

## Auth Session Recovery Rule (2026-06-14)

- If the session check fails because the current token is no longer valid (`401`), the app must clear stale auth state and take the user to the login screen so they can start a new session.
- A cached employee snapshot must **not** keep the workspace open on `401`. Snapshots are only for **network/timeout** failures so a brief offline blip does not kick the user out.
- `403` is permission denied, not session expiry, and must not clear the token.
- The user-facing message should explain that the session ended and that a new login is required.

## Sale write concurrency

Applies to every write of a Sale document (order/sale card, payment, refund, return, cost edits, kit, user note, master, kanban rank, background rename/merge propagation). Code: `backend/src/domain/sale/atomic-write.ts`.

1. **Atomic version check.** All 11 existing-Sale mutation routes (`PUT /sales/:id`, `workspace`, `costs`, `payment`, `refund`, `return-line-item`, `return-line-item-serials`, `return-line-item-stock`, `return`, `favorite`, `DELETE /sales/:id`) require non-empty `expectedUpdatedAt` via `requireSaleVersion` (`400 expectedUpdatedAt is required.` when omitted/blank, `409` via `assertNotStale` when stale), then write atomically with `findOneAndUpdate({ _id, updatedAt })` (or `findOneAndDelete({ _id, updatedAt })` for delete, rolling back restored stock on a 409 miss). A read-check followed by an unconditional `findByIdAndUpdate` is not allowed for Sale: it lets a stale window silently overwrite newer data (lost update). `POST /sales` does not require `expectedUpdatedAt`.
2. **Write only what was sent.** `PATCH /sales/:id/workspace` builds `$set` only from fields present in the payload (or changed by a status/kind transition, such as cost snapshots on close). A patch without `lineItems` never rewrites `lineItems` from the server snapshot; an unchanged `status` is not rewritten.
3. **Append-only history.** `timeline` (live feed / order history), `paymentHistory` and `returnEvents` are never replaced. New entries are added with `$push` (`$position: 0`, newest first). If a client sends a full array (legacy `[new, ...old]`) or a stripped/compact copy, the server appends only entries whose `id` is not stored yet; stored entries are never removed or edited.
4. **Live feed comments.** A workspace patch that only adds manual timeline entries (`kind === 'manual'` in `isManualCommentWorkspacePatch`) still requires a present `expectedUpdatedAt` (`400` if omitted/invalid) before entering `$push`, then appends without timestamp comparison so comments sent at the same time from several windows are all kept and never return 409. Changing `userNote` or adding any `system` (non-`manual`) timeline entry does not use this path and is version-checked. The frontend sends `{ timeline: [newEntry], expectedUpdatedAt }`, nothing else.
5. **Money flows.** `PATCH /sales/:id/payment`, `/refund`, `/costs`, `/return-line-item`, `/return-line-item-serials`, `/return-line-item-stock`, and `/return` require `expectedUpdatedAt` (`requireSaleVersion`) **before** any warehouse stock movement or finance transaction is booked. Payment/refund/return writes are still version-guarded; non-financial concurrent updates may rebase on the fresh version, while conflicting financial/status/line-item changes fail with 409. If the `Sale` write fails after creating a cashbox transaction (such as a `409` between steps or DB error), the service automatically invokes internal `rollbackFinanceTransaction` to reverse that cashbox transaction before rolling back stock deltas and rethrowing the original error. If that reversal itself fails, the original Sale error is still returned, stock is still rolled back, and the server logs the finance transaction id with the note that the cashbox movement remains and must be reconciled manually.
6. **Background propagation** (client device / catalog product / service rename and merge) rebuilds each sale's update from the freshest document and retries on version conflicts.

### Frontend rules (multi-window)

- SSE `/sales` events invalidate `queryKeys.sales` **and** `['saleDetail']`, so order cards open in other windows reload.
- `useSaleDetail` / `useSaleByIdQuery` and `replaceSaleInState` never replace a cached card with an older `updatedAt` (a GET started before a save cannot undo the save). A compact list row (no timeline) with the same version keeps the card's live feed.
- On 409 from `workspaceQueue`, `onError` (`handleWorkspaceUpdateError`) and `persistSaleWorkspace` `await reloadSaleAfterConflict(saleId)` inside the per-`saleId` queue chain so subsequent queued actions (`Remove`, line edits, etc.) run only after fresh `updatedAt` is in `latestSalesRef` and `dashboard.actions.errors.optimisticConflict` is shown.
- On 409 in `PaymentModal` / `RefundModal`, `reloadSaleAfterConflict` updates the card and keeps the modal open with the fresh `Sale` (preserving entered refund/payment inputs) so the next submit sends the fresh `expectedUpdatedAt`. Return modals (`ReturnLineItemModal`, `ReturnSerialLineModal`, `ReturnSaleModal`) reload on 409 and close.
- Workspace payloads carry only **new** timeline entries (`timeline: [entry]`); they never rebuild `[entry, ...sale.timeline]` from a possibly stale or compact copy.
- Every add path in the line-items panel (the add row via **Add** / Enter, and the quick add of a serialized stock unit picked from a product suggestion) waits for the save: the input is cleared only after a successful save (`onAddLineItem` resolves `true`); on failure or 409 the typed name / price / search stay in the row; repeat clicks or Enter while the add is still saving are ignored (no duplicate lines).

### Manual check with two windows

1. Open the same repair order in windows A and B.
2. In A add a service (for example `Ремонт 750`); in B, without reloading, change the user note or the kit.
3. Expected: B gets the conflict message and reloads; `Ремонт` stays in both windows and on the server after reopening.
4. Send live feed comments from A and B at the same time: both stay in the feed after reload.
5. Accept a payment or refund in B after A changed the line items: B gets 409, no cashbox transaction is created (and any mid-flight tx is automatically rolled back if Sale write fails), and the card + modal reload fresh state.
6. Run a line-item serial/stock return or full sale return in B from a stale card after A changed the sale: B gets 409 (and closes the return modal), stock quantity stays unchanged, no net `client_refund` transaction remains, and the card reloads.

## Multi-tab session and live updates (2026-08-29)

- Auth token and employee snapshot live in `localStorage`. Other tabs listen to the `storage` event (and an in-tab 401 interceptor) so logout / expired session in one window signs every window out.
- `GET /api/events/stream` is held by **one leader tab** (`navigator.locks` + `BroadcastChannel`). Hidden tabs release the stream so Chrome's HTTP/1.1 6-connection pool is not filled by SSE. Followers apply `invalidateQueries` from the channel.
- Stream reconnects on both error and clean close, with backoff. Backend `/events/stream` does not touch `lastUsedAt`.

## Phase 2 Status (2026-05-06)

- Implemented optimistic concurrency for update operations in products, sales, and client-devices using expectedUpdatedAt.
- Backend now returns 409 Conflict when stale data is submitted.
- Frontend update flows send expectedUpdatedAt and auto-refresh on conflict with user-facing retry message.


## Phase 3 Status (2026-05-06)

- Added @tanstack/react-query and QueryClientProvider in frontend root.
- Introduced shared query keys and query client config (staleTime, focus/reconnect refetch).
- products, sales, and client-devices are now loaded via React Query in dashboard effects.
- Manual refresh actions now use invalidateQueries + fetchQuery for consistent cache/state sync after mutations.

- Polling configured for shared collections (products, sales, client-devices) every 30 seconds.
- Critical mutation flows now rely less on manual local array patching and more on query-backed refresh (products/sales/client-devices).
- Added useMutation wrappers for critical product/sale/client-device writes; actions now execute mutations and rely on query invalidation/refresh for consistency.
- Extended mutation wrappers to archive/delete product and delete sale flows with query invalidation.
- Added mutation wrappers for service/client writes and switched dashboard actions to call them (query invalidation-driven consistency).

## Catalog Products State Update (2026-05-09)

- Added React Query key: `catalogProducts`.
- Added dashboard state slice: `catalogProducts`.
- Added loading flag: `isCatalogProductsLoading`.
- Added refresh/update flow for `catalog-products` through `useDashboardPage` actions.
- `ProductCatalogPanel` consumes `catalogProducts` and `onUpdateCatalogProduct`.

## Dashboard Query Cache Update (2026-07-12)

- Added React Query keys: `employees`, `suppliers`, `settings`.
- `use-dashboard-effects.ts` loads employees, suppliers, and settings through dedicated query hooks instead of one-off `Promise.allSettled` fetch.
- Supplier/employee/settings mutations in `dashboard-actions.ts` invalidate and refetch through `refreshSuppliers`, `refreshEmployees`, `refreshSettings`.
- `OrdersWorkspace` order card uses `useSupplierOrdersQuery` (enabled when a sale card is open and user has supplier-order read access).
- `DashboardPage` shell sidebar/topbar extracted to `widgets/dashboard-sidebar` and `widgets/dashboard-topbar`.

## Warehouse Query Cache Update (2026-06-03)

- Added React Query keys: `supplierOrders` and `warehouseSettings`.
- `WarehousePanel` now reads supplier orders through `useSupplierOrdersQuery` instead of storing fetched supplier orders in component state.
- `useSupplierOrdersQuery` supports an `enabled` flag; `WarehousePanel` disables it when the current employee lacks `supplierOrders.view` / `supplierOrders.manage` to avoid forbidden supplier-order reads.
- Supplier-order create/update/cancel/take-on-charge flows now use mutation hooks and invalidate `supplierOrders`; take-on-charge also invalidates `products`.
- `WarehousePanel` now reads warehouse settings through `useWarehouseSettingsQuery`.
- Warehouse settings save now uses `useUpdateWarehouseSettingsMutation` and invalidates `warehouseSettings`.
- Receipt rows from supplier orders are derived from query data; manually created local receipt rows remain local UI/session state.
- Warehouse receipt filters include a multi-select receipt status filter (`statuses: ReceiptStatus[]` of `new`, `approved`, `partially_stocked`, `received`, `cancelled`; empty array means all statuses) and a starred-supplier-orders-only option with toolbar quick star toggle. `partially_stocked` matches supplier-order header status `partially_stocked` only. `received` matches `stocked`, `partially_completed`, and `overdue`, and does not include `partially_stocked`. The starred filter shows only receipts linked to supplier orders with `isFavorite = true`; manual receipt rows are excluded while this filter is active. Legacy saved filters with a single `status` field are migrated to `statuses` on load.

## Saved named filters (server, per creator)

- **Named** saved filters (orders workspace, warehouse, clients/suppliers, product catalog) persist in MongoDB via `GET/POST/DELETE /api/saved-filters` and belong to the **creating employee**.
- Orders workspace `tab` values: `orders`, `sales`, `kanban`, `supplierOrders`.
- Same employee sees their filters on any browser/device after login; other employees never see them.
- Scopes: `orders` | `warehouse` | `clients` | `catalog`; `tab` selects list sub-tab.
- **Active/draft** filter form state (what is currently applied in the panel) may still use `localStorage` per browser; only the **saved presets list** is server-backed.
- Warehouse workspace layout on this device (not synced): `project-goods.warehouse-filters` (tab, committed toolbar search, current page, `stockView`, `receiptsView`; page size is stored in `project-goods.page-sizes`). Commit timing: [WAREHOUSE_FLOW.md — Toolbar search](./WAREHOUSE_FLOW.md#toolbar-search). Column layout: `project-goods.warehouse-columns` (column visibility), `project-goods.warehouse-stock-name-width` (stock `Name` column width, 180–720px; applied to `<colgroup>` `<col>` track and `--warehouse-name-col-width` CSS variable).
- One-time client migration: if the server list is empty, legacy `localStorage` presets for that employee are POSTed and the old storage key is cleared.
- The shared `SavedFiltersPanel` sheet portals to `document.body` (z-index 120), closes only after a successful save or on `×` / Cancel / Escape, and choosing a preset from inside the sheet applies it and closes the sheet.
- In-flight save requests use session tracking (`openSessionRef` / `saveFilterDrawerSessionRef`): if the sheet is closed and opened again while a save request is pending, the completed save applies to the previous session without closing the reopened sheet or clearing its newly entered name.

## Stock order links (2026-11-15)

- Query key `stockOrderLinks(productIds, serials)` lives in `shared/api/queryClient.ts`. `useStockOrderLinksQuery` (`entities/sale/api/saleApi.ts`) sorts the ids, uses `staleTime` 15s, and stays disabled when both lists are empty.
- `WarehousePanel` enables that query only on the `Stock balances` tab, for units with `quantity > 0`. `ProductModelModal` calls `getStockOrderLinks` from an effect instead of React Query, so the modal still renders without a `QueryClient`.
- A request larger than 2000 ids or serials is split. The first id chunk also sends the first 2000 serials. Later serial chunks send an empty `productIds` list. Duplicate `productId` + `saleId` pairs are dropped.
- A failed request clears the link list. Issued visibility and client-order numbers then use only the sales already loaded. Spec: [WAREHOUSE_FLOW.md](./WAREHOUSE_FLOW.md#client-order-and-issued-stock-2026-11-15).

## Upgraded Report & Scenario Queries (2026-11-11)

- Added dedicated TanStack Query keys and SSE path invalidations in `shared/api/queryClient.ts` & `liveEvents.ts`:
  - `warehouseReport` / `warehouseReportDetails` (invalidated by `/products`, `/sales`, `/supplier-orders`)
  - `ordersRepairsReport*`, `ordersSalesReport*`, `ordersProcurementReport*` (invalidated by `/sales`, `/supplier-orders`, `/finance`)
  - `ordersReportsTable(kind, params)` for the Orders Reports register/summary (invalidated by `/sales`, `/supplier-orders`, `/finance`)
  - `cashboxesReport*`, `financeProfitReportDetails` (invalidated by `/finance`, `/sales`, `/supplier-orders`)
  - `scenarios(domain)` (private per-employee scenarios — domains `warehouse`, `cashflow`, `ordersReport` — invalidated by `/scenarios` mutations)
- Default period for upgraded trend views initializes to `last30` while preserving existing stored preferences (`project-goods.accounting-profit-filters`).
