# Accounting Logic

Related: [Permission_Flow.md](./Permission_Flow.md) · [WAREHOUSE_FLOW.md](./WAREHOUSE_FLOW.md) · [SUPPLIER_ORDER_FLOW.md](./SUPPLIER_ORDER_FLOW.md) · [index](./README.md)

## Purpose
This document defines financial behavior in the `Accounting` workspace (cashboxes, transactions, supplier order payments, etc.) and connected flows in Warehouse and Orders.

## Sub-Tab URL and Browser History (2026-06-22)

- Active accounting sub-tab is reflected in the URL as `accountingTab` when `page=accounting` (values: `cashboxes`, `transactions`, `orders`, `information`, `reports`).
- **Information** (`accountingTab=information`) is the cashbox snapshot (balances, today turnover). Stored `reports` from before this split is migrated once to `information`.
- **Reports** (`accountingTab=reports`) is the profit / margin report (`GET /finance/profit-report`).
- Every tab (including the active tab) renders as `<a href="/?page=accounting&accountingTab=<tab>">` (stripping `accountingSettings=1`) so right-click “Open link in new tab”, middle-click, and Ctrl/Cmd+click open that tab cleanly in a new browser tab.
- Plain left-click switches tabs in-app and pushes a new browser history entry so **Back** / **Forward** restore the previous accounting view.
- Tab changes go through the shared dashboard navigator (`DashboardPage.navigateTo`); `useAccountingPreferences` persists the tab to `localStorage` but does not own a separate `popstate` listener.
- On history navigation, `DashboardPage` passes `syncedAccountingTab` into `AccountingPanel` to keep the UI aligned with the URL.

## Page Shell and Tabs

- Accounting uses the `.orders-page` shell (`.finance-page.orders-page`) with `.orders-tab` and `.finance-tabs-row`.
- `.finance-tabs-row` aligns with `.orders-tabs-row` (`margin: -12px -12px -6px; border-bottom: 1px solid var(--color-line); align-items: stretch; border-top-left-radius: 9px; border-top-right-radius: 9px;`) so tabs and the trailing settings gear button meet card edges at the exact reference height and preserve the rounded top corners of the `.orders-page` shell.

## Mobile layout (phone, e.g. ~400px / Xiaomi-class)

- Target: no horizontal page overflow in Accounting (topbar service name, tab strip, cashboxes content).
- **Topbar** — long service names truncate with ellipsis; left cluster may shrink (`min-width: 0`).
- **Tabs** (≤720px) — `.finance-tabs-row` wraps; tab strip scrolls horizontally when needed; gear stays usable. Slightly tighter tab padding/font at ≤530/≤480.
- **Cashboxes** (≤720px) — toolbar stacks; totals wrap; add-cashbox input/button full width; cash cards single column with wrapping names/balances and full-width actions.
- Styles: `frontend/src/shared/styles/responsive.css`, `domains/accounting.css`. See also [UI_DESIGN_SYSTEM.md](./UI_DESIGN_SYSTEM.md) breakpoints.

## Finance report (`getFinanceReport`)

- **Cashbox totals** — sum of current cashbox balances (not derived from transaction list).
- **`transactionCount`** — `countDocuments` over all finance transactions (not limited to the transactions tab default 30-day window).
- **Today** — business day `Europe/Kiev` via `getAccountingBusinessDateKey`; excludes cancelled and reverse (`isCancellation`) rows.
- **`todayTurnover`** — sum of amounts for active txs on that business day, per currency.
- Transactions list UI uses paginated `GET /finance/transactions`; report does **not** reuse that list.

## Transactions Tab (`Accounting -> Транзакції`)

### List loading, filters, and pagination (2026-07-15)

- `GET /finance/transactions` returns a paginated payload: `{ items, total, page, pageSize }`.
- **Default scope (no `dateFrom` / `dateTo`)** — transactions from the **last 30 days** (`FINANCE_TRANSACTIONS_DEFAULT_WINDOW_DAYS = 30`, inclusive of today in `Europe/Kiev` business calendar) are in scope. UI page size defaults to **30** rows and can be changed (10 / 30 / 50 / 100 / 200).
- **Date / period filter** — when `dateFrom` and/or `dateTo` is set, the 30-day default window is not applied and the backend queries **all matching rows in MongoDB** for that period. Pagination applies to the full filtered set.
- **Server-side filters** — `type`, `currency`, `fromCashboxId`, `toCashboxId`, `cashboxId` (toolbar cashbox: from or to), `note` (case-insensitive substring), `category` (exact slug), `amountFrom`, `amountTo` (inclusive non-negative numeric bounds on transaction `amount`, usable independently or together), `sortBy`, `sortDirection`, `page`, `pageSize`.
- **Category toolbar** — instant **All categories** select after Filter / Date. Options include auto categories (`client_payment`, `client_refund`, `supplier_payment`) and opex/custom (including inactive, so deactivated historical rows stay findable). After a custom category is deleted, its transactions are **Other** and the deleted slug leaves this list. ANDed with cashbox, amount quick filter, Filter panel, and Date. Filter panel **Clear** resets category because it resets the full filter object.
- **Amount quick filter toolbar & Filter panel** — two `type="number"` (`min="0"`, `step="0.01"`) inputs (`amountFrom` and `amountTo`) sit immediately to the right of the category select, paired with a compact **Apply** button and a one-click **Clear (`×`)** button (visible when either bound has a value or is active). Typing does **not** trigger live/debounced requests; the filter applies only on `Enter` in either input or clicking/tapping **Apply** (resetting to page 1) and updates only `amountFrom`/`amountTo` without committing unrelated unsubmitted draft changes from the Filter panel. Both bounds are duplicated inside the **Filter** panel (synced with the toolbar), counted in the **Filter** button badge, applied with Filter panel **Apply**, and reset by Filter panel **Clear**. Transaction filters (including `amountFrom`/`amountTo`) stay in in-memory React state only (no `localStorage` or URL query params).
- **Type column** — withdraw rows show a muted category label under red **Withdraw**, except when the category is `other` (no subtitle). Deposits and transfers have no category subtitle.
- **Date comparison** — `transactionDate` compared by calendar `YYYY-MM-DD` (UTC date part of stored ISO timestamp), same as the previous client filter.
- **`balanceAfter`** — each list item includes post-transaction balance for the affected cashbox side; computed on the server from current cashbox balances and full transaction history.
- **Information tab recent list** — loads `page=1&pageSize=6` separately; not tied to the Transactions tab query.
- Compact toolbar pagination shows `current / total` pages; full pagination panel scrolls horizontally on narrow screens when page count grows.

### Notes column behavior
- The **Note** column shows the transaction note (or `-` if empty).
- Most notes are interactive:
  - Notes matching documented payment/refund patterns are treated as **order links** (see below).
  - All other notes with content are **editable**: clicking the note text opens the **"Transaction note"** modal (a simple textarea editor).
    - Save calls `PATCH /finance/transactions/:transactionId`.
    - Empty notes are allowed (note can be cleared).
    - Max length 300 characters (trimmed on save).
- Editing is only permitted on active transactions. Cancelled transactions and reversal/cancellation transactions cannot have their notes changed.
- Notes are always visible (even for system-generated payment notes).

### Action column
- Shows a type-specific cancel button for eligible manual `deposit`, `withdraw`, and `transfer` transactions (see Transaction Cancellation Rules below).

### Transaction-to-Order Navigation (Payment/Refund)
- Notes for payment and refund operations are parsed when they match these patterns:
  - `Payment for order <token>`
  - `Refund for order <token>`
  - `Оплата (за )?замовлення <token>`
  - `Supplier order payment: <token>` (backend fallback when note is omitted)
- Resolution priority for `<token>`:
  1. Sales or Service orders (by `sale.recordNumber` or `sale.id`)
  2. Supplier orders (by `order.number` or `order.orderBaseId`)
- Click behavior:
  - **Sales / Service orders**: opens the order in a **new browser tab** in the Orders workspace (`?page=orders&ordersTab=orders&saleId=...` or `ordersTab=sales` for regular sales).
  - **Supplier orders**: opens the supplier order in a **read-only modal** (same behavior as before).
- Non-matching notes (manual deposits, withdraws, transfers, free-text, etc.) do **not** attempt order navigation — arbitrary text containing the word "order" is not treated as a link. They render as plain clickable text for note editing (if they contain content).

## Transaction Cancellation Rules
- Active manual `deposit`, `withdraw`, and `transfer` transactions can be cancelled.
- Order-linked finance transactions cannot be cancelled from Accounting:
  - notes matching payment/refund/return order patterns (`Payment for order`, `Refund for order`, `Return for sale`, `Serial return for sale`, `Full return for sale`, `Оплата замовлення`, etc.)
  - supplier-order payment notes (`Supplier order payment: ...`)
  - Exception (internal-only): when a `Sale` payment, refund, or return creates an order-linked transaction and the subsequent `Sale` write fails (`409` / DB error), the backend calls internal `rollbackFinanceTransaction` (no public HTTP route) to reverse that transaction automatically. If that reversal fails, the client still receives the original Sale error, stock is rolled back, and the server log records the transaction id because the cashbox movement remains and must be reconciled manually. Public cancel of an order-linked transaction stays forbidden.
- Cancellation is available only until the end of the transaction's business day.
- Business day is calculated in `Europe/Kiev` until company timezone settings exist.
- After the transaction business day ends, the cancel button is hidden in the UI.
- Backend must reject old cancellation attempts with:
  - `Transaction can be cancelled only during the transaction day.`
- Cancellation creates a linked reverse transaction and marks the original transaction as `cancelled`:
  - `deposit` -> reverse `withdraw` from destination cashbox
  - `withdraw` -> reverse `deposit` into source cashbox
  - `transfer` -> reverse `transfer` between the same cashboxes

## Supplier Order Item Cancel (2026-07-03)
- `POST /supplier-orders/:supplierOrderId/cancel-item` cancels one line item (`items[].receiptStatus = cancelled`).
- Allowed even when `paymentStatus = paid` or `without_payment`.
- `total` is recalculated on save as the sum of non-cancelled line items only (current payable amount).
- `paymentStatus` is unchanged by item cancel.
- `paid` behavior:
  - `pending` orders keep `paid = 0`
  - newly paid orders set `paid = total` at payment time
  - already paid orders preserve historical `paid` when items are cancelled later (`Total` shrinks, `Paid` stays at the amount actually paid)
- Cancelled line items are shown with red product name in Supplier Order and Warehouse Receipts.
- Optional `reason` is appended to supplier-order `note` as `[ITEM_CANCELLED:<itemIndex>] ...`.

## Supplier Order Lock Rules
- Once supplier order passes receipt stage `Оприбутковано` (`status = stocked` or all items `receiptStatus = received`), order content fields are locked.
- Locked fields include supplier, delivery date, supply type, order number, note, item name, quantity, and price.
- In locked mode, save and mutation actions are unavailable; only viewing and closing are allowed.
- For `status = approved` that is not yet stocked/received, `SupplierOrderModal` must keep take-on-charge (`Оприбуткувати`) and **Cancel item** available in `Orders -> Supplier Order`, Warehouse receipts, and linked sale/order card flows.
- `paymentStatus = paid` or `without_payment` on an open order locks content editing and forbids modal Cancel order:
  - UI must hide the Cancel order button in `SupplierOrderModal`,
  - backend must reject `POST /supplier-orders/:supplierOrderId/cancel` with `Оплачений заказ не можна скасувати.`
- Paid / `without_payment` orders may still be closed manually through status badge `Cancelled` or `Unavailable`; for paid orders `paymentStatus` remains `paid`.
- `overdue` is auto-only and does not block take-on-charge or payment visibility rules by itself.
- `paymentStatus = paid` or `without_payment` must not block take-on-charge while the order remains open (`approved`, `overdue`, etc.) and unreceived.

## Financial Queue Rules (`Accounting -> Замовлення`)
- Supplier order payment queue includes orders with:
  - `paymentStatus = pending`
  - `status in [approved, overdue, partially_stocked, partially_completed, stocked]`
  - `total > 0`
- `overdue` rows remain payable when `total > 0` and receipt is not fully closed; auto-`overdue` must not remove them from the queue after operator status advancement.
- Supplier orders with zero total (free-of-charge receipts) are allowed in Warehouse flows, but must not appear in this payment queue.
- Opening a queue row resolves the full supplier order by Mongo `id`, then non-empty `orderBaseId`, then non-empty custom `number` — never by blank `number` (`'' === ''`).

## Payment Actions in Accounting
- `Оплатити`:
  - Creates finance withdraw transaction.
  - Sets `paymentStatus = paid`.
  - Transaction **note** uses the supplier order **display number**:
    - custom `number` entered during supplier purchase (e.g. `ПП-77`, `INV-2026-01`) when present;
    - otherwise the system automation id `orderBaseId` (e.g. `SO-1779142808517`).
  - Frontend sends localized note via `accounting.orders.paymentNote` (`Payment for order {{orderNumber}}` / `Оплата за замовлення {{orderNumber}}`).
  - Backend fallback (when `note` is omitted in pay payload): `Supplier order payment: <display number>`.
  - Display number rule matches UI helper `getSupplierOrderDisplayNumber`: `order.number || order.orderBaseId`.
- `Видати без оплати`:
  - Requires explicit confirmation in modal dialog.
  - Does not create finance transaction.
  - Sets `paymentStatus = without_payment`.

## Zero-Total Supplier Orders
- If supplier order total is `0`, after take-on-charge flow the order must be finalized as `paymentStatus = without_payment`.
- Backend also auto-normalizes already existing orders:
  - If `total = 0`, `paymentStatus = pending`, and receipt/order is already approved/received/stocked, status is auto-switched to `without_payment`.

## Warehouse Receipts Payment Column
- In `Warehouse -> Receipts`, orders with `paymentStatus = without_payment` are shown as text:
  - `without payment`
- This value is styled as highlighted red text.

## Cross-Module Consistency
- Any status transition that changes finance visibility must trigger finance refresh event:
  - `project-goods:finance-updated`
- Warehouse receipts must refresh on this event to reflect latest payment status changes.
- Linked sale/order card `Supplier Order` tab reuses the same pay / issue-without-payment APIs and queue eligibility as this Accounting queue (`POST /finance/supplier-orders/:id/pay`, `POST /finance/supplier-orders/:id/issue-without-payment`).
- Read-only modal behavior must be reused across modules to avoid divergent financial UX and logic.

## Transactions Table Visual + Total Rules
- Type color coding:
  - `Deposit` is shown in green.
  - `Withdraw` is shown in red.
- `Total` column shows post-transaction balance for the affected side:
  - `Withdraw` and `Transfer`: balance of source cashbox (`From`) after transaction.
  - `Deposit`: balance of destination cashbox (`To`) after transaction.

## Cashboxes tab (compact cards)

- Cards show name (ellipsis) + balances. Actions are **Operation** and **Transactions** (not four stacked type buttons).
- Clicking a card or **Operation** opens the operation **modal** with Type **Withdraw** by default (prefill rules below still apply).
- Search and **Hide empty** filter the grid. **Hide empty** is stored in `localStorage` (`project-goods.accounting-hide-empty-cashboxes`) and restored on reload.
- **Add cashbox** on the cashboxes toolbar (and empty state) opens a create modal. The tab-row gear still opens full Accounting settings (rename/archive/currencies).
- Settings open is URL `accountingSettings=1` (not sticky `localStorage`).

## Cashbox Card Action Prefill Rules
- Clicking a cashbox card or **Operation** opens the operation form for that cashbox.
- Default Type on open is **Withdraw** when the user has `finance.transactions.withdraw`. Otherwise the first remaining permitted type (`deposit`, then `transfer`).
- If the browser has a remembered last operation for `(cashboxId, operationType)` in `project-goods.accounting-last-operation-by-cashbox`, restore `from`, `to`, and `currency` for that type; `amount` and `note` start empty. Memory does not override the open default Type.
- If no remembered operation exists, apply type-specific defaults:
  - `Deposit`: `To cashbox` is preselected as the clicked cashbox.
  - `Withdraw`: `From cashbox` is preselected as the clicked cashbox and `To cashbox` stays empty.
  - `Transfer`: `From cashbox` is preselected as the clicked cashbox and `To cashbox` is preselected to another valid cashbox.

## Operation Form Persistence Rules
- After a manual transaction submit finishes (success or validation/API error), `type`, `from`, `to`, `currency`, and withdraw `category` stay unchanged.
- Only `amount` and `note` are cleared after a successful submit.
- On successful submit, the operation snapshot is stored per anchor cashbox:
  - `deposit` -> anchor = `toCashboxId`
  - `withdraw` / `transfer` -> anchor = `fromCashboxId`

## Operation modal submit (2026-08-31)
- There is **no** extra confirm for large amounts (no `>= 10_000` threshold and no 50% of available-balance gate).
- The operation modal has two submits:
  - **Confirm** (outline, left) — saves the transaction, clears `amount` and `note`, keeps type/cashboxes/currency, and **leaves the modal open** for the next entry.
  - **Confirm and close** (filled primary, right) — saves the transaction and **closes** the modal on success only.
- Validation or API failure never closes the modal (either button).
- Insufficient source balance still blocks both buttons and shows the existing warning.
- Modal **X**, backdrop click, and Escape close without saving; they stay blocked while a save is in progress.

## Accounting Settings Access
- In `Accounting`, a gear button is shown on the right side of the tabs row.
- Clicking gear opens `Accounting settings` panel without leaving the page.
- Top tab labels: `Information` (cashbox snapshot) and `Reports` (P&L / margin).

## Profit report (`GET /finance/profit-report`)

- Filters: source **All / Services / Sales**; period **Last 30 days (default for initial open) / All time / Day / Week / Month / Year**; optional custom `dateFrom`/`dateTo` plus `lossOnly` / `missingCostOnly` flags. Week is Monday–Sunday in `Europe/Kiev`.
- **Gross margin** uses stock-committed documents only (sale `paid`/`issued`, repair `issued`/`issuedWithoutRepair`). Line COGS uses immutable `costSnapshot` / `auditedCost` (falling back to warehouse `Product.price` for legacy un-snapshotted products); unset costs stay `unknown` rather than silently defaulting to `0` (explicit `0` is `known`), leaving overall profit/margin `Incomplete` alongside known-cost subtotals and coverage %. Order discount is allocated pro-rata across lines. Open repairs are excluded.
- **Cash result** uses active finance txs (not cancelled, not reversals). Transfers are ignored.
  - Collected = `client_payment` deposits
  - Inventory purchases = `supplier_payment` withdraws
  - Operating expenses = rent / salary / utilities / tax / owner_draw / other withdraws
  - Refunds = `client_refund`
  - Net cash = collected − purchases − opex − refunds
- Manual **Withdraw** in the operation modal requires a category (default Other). The category control is a custom listbox: **5 visible rows** then scroll **inside the list** (the operation modal itself does not scroll when the menu opens); **Other** is always last; a separator plus **Add category** stays below the scrolling list and opens a nested create modal. **Add category** is shown only with `finance.cashboxes.manage`. After create, the new category is selected and the operation modal stays open. Order payments, refunds, and supplier-order pay set auto categories in the backend.
- Custom withdraw categories are extra opex buckets in cash result / expense bars (no new P&L buckets). Labels: i18n for system slugs, stored `name` for custom. Deleting a custom category moves those withdraws into **Other**; the custom bar disappears on the next profit-report fetch.
- **Export Excel** downloads the current **API** period/source/date/flag combination (`Summary`, `Margin`, `Cash`, optional `Source Records`, and `Metadata & Definitions` sheets). Table search, type, margin band, and row selection do **not** change the workbook.

### Visual analysis (Reports tab)

- KPI tiles use app tokens: revenue/collected primary, COGS/purchases orange, profit/net/margin green or red by sign, opex warning.
- **Visual** (toolbar, not the cashboxes gear) persists in `localStorage` key `project-goods.accounting-profit-visual`:
  - show charts (default on)
  - chart metric: profit (default) / revenue / quantity — drives mix donut (with an inline switcher synced to Visual settings) and top-item bars; when viewing profit, Mix also notes revenue from items with missing costs that are excluded from known profit
  - highlight loss rows (default on)
  - compact table (default off)
- Charts (no extra library, same SVG/CSS as Analytics / Warehouse Information): product vs service mix, top 8 distribution, top 3 bars, cash waterfall. Clicking a top-item bar/track sets the table search to that name.
- Expense panel uses distribution bars by opex category (refunds as a red bar when present).

### Margin table analysis

- Client-side **search** (name substring), **type** (All / Product / Service), **margin** (All / Loss / Unknown cost), and **sort**. Pagination applies to the filtered set.
- Row checkboxes build an analysis group. With 1+ selected, the strip and charts use only those visible rows; otherwise they use the filtered set.
- Charts and the analysis strip follow the visible row set. Clearing period/source/date resets table filters and selection.
- Product/service **name** uses the catalog copyable-name control. Click opens:
  - **Goods** — warehouse `ProductModelModal` (retail/wholesale prices, purchase-by-serial, stock summary) for every product row
  - **Services** — `CatalogServiceModal` when `serviceId` matches (or a unique exact service name)
  - unmatched service names stay text (copy icon only; no fake editor)
- Opening a catalog modal requires `finance.view`. `GET /products` and `GET /services` also allow `finance.view` so the modal can load stock and service prices. Save / archive require `inventory.manage`; otherwise the modal is read-only.
- Each margin row includes `catalogProductId` and `serviceId` (`null` when the grouped lines do not share one id). Grouping key remains `product:…` / `service:…`.
- Catalog edits from Reports invalidate catalog queries. Historical margin numbers do not recompute until the next profit-report fetch.

## Cashbox Settings Rules
- `Cashboxes` settings section supports:
  - create cashbox,
  - rename cashbox,
  - deactivate/reactivate cashbox.
- Cashbox delete is not supported.
- Default cashbox cannot be deactivated.
- Deactivated cashboxes stay visible in settings and are rendered in muted/greyed style.
- Transactions/cashbox runtime lists continue to use active cashboxes only.

## Category Settings Rules
- Gear settings have a third tab **Categories** (beside Cashboxes / Currencies). The tab is stored in `project-goods.accounting-finance-settings-tab`.
- The tab lists all categories: auto (`client_payment`, `client_refund`, `supplier_payment`), built-in opex, and custom opex. Order matches the transactions filter (**Other** last).
- Permission for create / rename / activity / delete: `finance.cashboxes.manage` (same as currencies). List is readable with `finance.view`.
- **Create** uses the shared **Add category** modal (`CreateFinanceCategoryModal`) from settings and from the operation withdraw listbox. Name 2–80 characters, unique case-insensitive, cannot match a system slug or seeded EN/UK label. After create from the operation listbox, the new category is selected and the operation modal stays open.
- Names are editable for expense categories (built-in opex and custom). Save with the row **Save** button, Enter, or blur. A default i18n label is restored when the typed name matches the seeded English/Ukrainian alias. Labels update in the transactions filter, withdraw menu, and reports.
- **Other** and auto categories (`client_payment`, `client_refund`, `supplier_payment`) are always active: the activity checkbox and the name field are locked. They cannot be renamed, turned off, or deleted.
- Activity checkbox on other opex rows (built-in and custom) controls visibility in the withdraw dropdown. Deactivated categories stay in settings (muted) and in the transactions filter so historical rows stay findable. Toggling activity does not refetch the transactions list.
- Built-in opex (Rent, Salary, Utilities, Tax, Owner draw) can be deactivated but **not** deleted. The row **Delete** button stays disabled.
- Custom categories can **always** be deleted, including when `usageCount > 0`. **Delete** is enabled on custom rows. There is no unused-only gate.
- On delete, backend reassigns every finance transaction with that slug to `other`, then removes the category document. Those withdraws then show as Other (no type-column subtitle), drop out of the withdraw menu and category filter, and fold into the Other opex bucket on the next profit-report fetch. The category list, transactions list, and profit report all invalidate (including SSE `/finance/categories`).

## Currency Settings Rules
- `Currencies` settings section supports creating and archiving finance currency codes.
- New currencies are stored in MongoDB and become full transaction currencies for `deposit`, `withdraw`, and `transfer`.
- New currencies are added to every cashbox with zero balance and disabled receiving by default.
- Archived currencies cannot receive deposits or incoming transfers, but existing positive balances remain visible and can be withdrawn.

## Cashbox Currency Visibility Rules
- System currency visibility for cashboxes is stored in MongoDB per cashbox, not in browser-local user preferences.
- New cashboxes still default to **UAH receive on**, other currencies off.
- Create/edit may enable only USD (or another currency) with UAH off. Listing and currency backfill must not turn UAH back on.
- A cashbox card shows a currency only when it is enabled for receive or has a leftover balance (`Withdraw only`). Disabled UAH with `0.00` is hidden.
- UAH can be disabled per cashbox (same as USD) only when that cashbox has zero balance and no operations in UAH; leftover already-disabled UAH still shows as `Withdraw only`.
- The **default cashbox** cannot disable UAH.
- At least one receive currency must stay enabled on each cashbox.
- `USD` and all custom currencies exist for every current and future cashbox, but are disabled by default.
- Enabling a non-UAH currency in one cashbox setting is global for all users because it updates that cashbox document in the database.
- If a currency is disabled for a cashbox but its balance is greater than zero, the balance remains visible as `Withdraw only`.
- Disabled currency cashboxes cannot receive deposits or incoming transfers in that currency; withdrawing existing balance is allowed.
- A cashbox receive-currency checkbox cannot be unchecked when that cashbox has a **positive balance** in the currency or **one or more operations** in that currency (deposit, withdraw, transfer; cancelled and reversal rows count).
- `PATCH /finance/cashboxes/:cashboxId` rejects those disable attempts with `Cannot disable a cashbox currency that has operations or a positive balance.`
- Enabling a currency with zero history stays allowed. Already-disabled currencies keep the withdraw-only path if leftover balance exists.

## Concurrency Safety Rules
- Finance mutations must use MongoDB transactions when the database is connected as a replica set.
- Cashbox debits must use conditional atomic updates so the balance can never become negative under concurrent requests.
- Transfer and cancellation flows must update balances and transaction records in one transaction.
- Manual transaction requests may include an optional idempotency key; repeated requests with the same key return the existing transaction.

## Cashboxes Information & Cashbox Reports Upgrade (2026-11-11)

- **Cashboxes Information (`accountingTab=information`)**: powered by `GET /finance/cashboxes-report` & `/details` with `last30` (`Europe/Kiev`) default period, strict per-currency separation, internal transfers shown separately from external inflows/outflows, opening/closing balance reconciliation honoring `FinancePeriodSnapshot` seal/purge coverage limits, 30/60/90-day cashflow scenarios (multipliers, timing shifts, planned cash events, unscheduled supplier/client obligations preventing double-counting), private `'cashflow'` scenarios, paginated transaction drill-downs, and `.xlsx` export with `Metadata & Definitions`. Transaction detail drill-down uses the unified `PaginationPanel` with page sizes (`10 | 30 | 50 | 100 | 200`, default 30) stored in `project-goods.page-sizes` under key `accountingInformation`. Changing page size resets current page to 1. Per-cashbox reconciliation table remains without pagination. All 5 section cards (`accounting-information-daily-trend`, `accounting-information-cashbox-balances`, `accounting-information-reconciliation`, `accounting-information-cashflow-projection`, `accounting-information-transactions-drill-down`) are independently collapsible with native accessible `h3 > button` toggles (`aria-expanded`, `aria-controls`, right chevron). Default state is expanded; preferences persist per employee in browser `localStorage` (`project-goods.analytics-collapsed-sections.<employeeId>`). In the collapsed state, subtitle, actions, and body are concealed via `hidden` without unmounting, and `Projected balance` remains contained inside the unified `accounting-information-cashflow-projection` card. State is retained across currency tab switches.
- **Cashbox Reports (`accountingTab=reports`)**: keeps Gross Profitability strictly separate from Cash Flow (multi-currency buckets kept separate); defaults initial view to `last30` (preserving stored `localStorage` filters); captures immutable `costSnapshot` on order stock commit; treats explicit `0` as known cost while leaving unset/missing cost as `unknown`; includes revenue from incomplete-cost records while showing overall profit/margin as `Incomplete` plus known-cost subtotals and coverage %; supports `lossOnly`/`missingCostOnly` filters, equal-length prior comparisons (disabled for `whole`), pre-payment and post-closure cost audit (`PATCH /sales/:saleId/costs`), and Excel export with source records and `Metadata & Definitions`. The main profitability margin table retains its existing `PaginationPanel` (key `accountingReports`). Source-record detail drill-down uses the unified `PaginationPanel` with page sizes (`10 | 30 | 50 | 100 | 200`, default 30) stored under key `accountingReportDetails`. Changing page size resets detailsPage to 1. Top KPI summary panels (Gross Result, Cash Result), filters, and alerts remain non-collapsible, while all 8 analytical sections are independently collapsible via `AnalyticsSectionCard` (`accounting-reports-profit-trend`, `accounting-reports-products-services`, `accounting-reports-leaders-top-items`, `accounting-reports-leaders-top-three`, `accounting-reports-cashflow`, `accounting-reports-margin-by-item`, `accounting-reports-withdrawals-by-category`, `accounting-reports-source-drill-down`). Initial visit defaults to expanded, with per-employee persistence (`project-goods.analytics-collapsed-sections.<employeeId>`). Subtitles, eyebrow, actions, and bodies are hidden via `hidden` without unmounting or animation, keeping queries, grid column spans (`finance-info-panel-wide`), and table state intact. Visual settings toggles do not reset the collapse state.
- **Platform Collapsible Analytics Scope**: Across the platform, a total of 34 analytics cards are collapsible: Orders Information (14), Warehouse Information (5), Employees Information (2), Accounting Information (5), and Accounting Reports (8).
- **Labor vs Salary Separation**: service labor costing (`fixed` or `recordedMinutes * hourlyCost`) informs accrual Gross Profitability; cashbox `salary` withdrawals remain operating expenses in Cash Flow and are not double-deducted from Gross Profit.

## Accounting & Audit Policy Tab (`Accounting -> Settings -> Accounting & Audit`) (2026-11-12)

- **Fourth settings tab (`policy`)**: placed to the right of **Categories**. Readable by `finance.view`; editable only with `finance.policy.manage` (`owner` has it by default).
- **Company-wide policy singleton**: stored on the server (`serviceAuditEnabled` default `false`, `serviceProfitMode` default `'full'`, `reportDefaults` `{ period: 'last30', source: 'all', showCharts: true, showTable: true }`, optimistic concurrency `version`). Updates with a stale `version` return HTTP `409 Conflict`, and every committed change appends an entry to the immutable `FinancePolicyAuditLog` collection with author, timestamp, version transition, field diffs, and optional reason.
- **Service cost audit (`serviceAuditEnabled`)**: shared toggle for repair orders and sales (off by default). Server determines and persists `requiresCostAudit` on service line items when added without calculated cost regardless of the toggle (legacy records without the flag infer eligibility from saved cost state and `costAuditLog`). When `serviceAuditEnabled` is enabled, the single `Audit` button next to payment opens `Products` and `Services` groups in `OrderCostAuditModal`; disabling it hides service editing while preserving entered service costs and audit history.
- **Service profitability mode (`serviceProfitMode`)**:
  - `full` (default): includes service revenue and service costs.
  - `revenue_only`: includes service revenue without deducting service costs; marks overall gross profit and margin `Incomplete` whenever services are present.
  - `exclude`: excludes services from profitability summaries, margin rows, trend series, drill-downs, and Excel export; disables the `Services` source filter with explanation and forbids saving `reportDefaults.source = 'services'`.
  - Products always participate in profitability, and cashbox balances, transactions, and cash flow reports always reflect actual operations across all modes. Active mode and policy `version` are returned in report payloads and Excel exports.
- **Pre-save impact preview**: `POST /finance/policy/preview` compares current vs proposed profitability metrics and unchanged actual cash flow for a chosen period before saving.
- **Company report defaults vs personal preferences**: when a user has no stored personal filter/visual override in `localStorage`, Reports inherit `reportDefaults` (`period`, `source`, `showCharts`, `showTable`). Personal edits take priority in `localStorage`; clicking **Reset to company defaults** clears personal overrides and applies the company defaults.
