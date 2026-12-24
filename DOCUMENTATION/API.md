# API Overview

Related: [ARCHITECTURE.md](./ARCHITECTURE.md) · [SECURITY.md](./SECURITY.md) · [Permission_Flow.md](./Permission_Flow.md) · [index](./README.md)

## Authentication

All `/api/*` routes require `Authorization: Bearer <token>` except:

| Method | Path | Notes |
|--------|------|-------|
| `GET` | `/health` | Public health + Mongo ping + `version` / `buildSha` |
| `POST` | `/auth/login` | Returns session token |
| `GET` | `/auth/invitations/:token` | Invitation lookup |
| `POST` | `/auth/invitations/:token/register` | Invitation registration |
| Method | Path                                | Notes                                               |
| ------ | ----------------------------------- | --------------------------------------------------- |
| `GET`  | `/health`                           | Public health + Mongo ping + `version` / `buildSha` |
| `POST` | `/auth/login`                       | Returns session token                               |
| `GET`  | `/auth/invitations/:token`          | Invitation lookup                                   |
| `POST` | `/auth/invitations/:token/register` | Invitation registration                             |

Authenticated session:

- `GET /auth/me` — current employee, including `uiPreferences.hiddenOrdersTabs`
- `PATCH /auth/me/preferences` — self-only; body `{ hiddenOrdersTabs: OrdersTab[] }` (opt-out list of workspace tabs). Allowed keys, in canonical order: `orders`, `kanban`, `sales`, `supplierOrders`, `supplierInformation`, `ordersReports`. Unknown keys 400.

Responses:

- `401` — missing/invalid token
- `403` — authenticated but missing permission (or dev-only route in production)

### Permission matrix (summary)

| Area | Read | Write |
|------|------|-------|
| Products | `orders.view` \| `inventory.manage` \| `supplierOrders.*` | `inventory.manage` |
| Clients | `orders.view` \| `sales.manage` \| `clients.manage` | `clients.manage` |
| Sales/orders | `orders.view` \| `sales.manage` \| `repairs.execute` \| `supplierOrders.*` | `orders.manage` / `sales.manage` (by `kind`) |
| Settings `GET` | any authenticated employee | — |
| Settings `PUT` | — | `owner` only |
| Print forms | — | `printForms.manage` or `owner` |
| Employees `GET` | authenticated | — |
| Employees mutations | — | `employees.manage` or `owner` |
| Finance | `finance.view` / cashbox permissions | per action — see [Permission_Flow.md](./Permission_Flow.md) |
| Supplier orders | `supplierOrders.view` | `supplierOrders.manage` |
| Demo `/demo/*` | — | `owner` (+ dev only: `NODE_ENV !== production`) |
| Backups / db-stats | — | `system.backups.manage` |
| Area                | Read                                                                       | Write                                                       |
| ------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Products            | `orders.view` \| `inventory.manage` \| `supplierOrders.*`                  | `inventory.manage`                                          |
| Clients             | `orders.view` \| `sales.manage` \| `clients.manage`                        | `clients.manage`                                            |
| Sales/orders        | `orders.view` \| `sales.manage` \| `repairs.execute` \| `supplierOrders.*` | `orders.manage` / `sales.manage` (by `kind`)                |
| Settings `GET`      | any authenticated employee                                                 | —                                                           |
| Settings `PUT`      | —                                                                          | `owner` only                                                |
| Print forms         | —                                                                          | `printForms.manage` or `owner`                              |
| Employees `GET`     | authenticated                                                              | —                                                           |
| Employees mutations | —                                                                          | `employees.manage` or `owner`                               |
| Finance             | `finance.view` / cashbox permissions                                       | per action — see [Permission_Flow.md](./Permission_Flow.md) |
| Supplier orders     | `supplierOrders.view`                                                      | `supplierOrders.manage`                                     |
| Demo `/demo/*`      | —                                                                          | `owner` (+ dev only: `NODE_ENV !== production`)             |
| Backups / db-stats  | —                                                                          | `system.backups.manage`                                     |

Details: [SECURITY.md](./SECURITY.md), integration tests in `backend/src/routes/api.integration.test.ts`.

## Базовый URL

Локальный base URL по умолчанию:

```text
http://localhost:5000/api
```

## Health

- `GET /health` — public; always HTTP 200
  - `status`: `ok` | `degraded` (Mongo ping failed / not connected)
  - `mongoReadyState` — mongoose readyState (0–3)
  - `mongoOk` — boolean ping result
  - `mongoLatencyMs` — ping RTT in ms, or `null` if not connected
  - `version`, `buildSha`

## System / ops

- `GET /system/db-stats` — Mongo collection sizes (`count`, data/storage/index bytes, `avgObjSize`)
  - Permission: `system.backups.manage`
  - CLI equivalent: `npm run db:stats --prefix backend`
  - Retention policy for backup files: [DATA_RETENTION.md](./DATA_RETENTION.md)

## Analytics

- `GET /analytics/dashboard` — server KPIs + chart series for business home
  - Permission: any of `orders.view` \| `sales.manage` \| `finance.view`
  - Query: `period` (`whole`\|`today`\|`currentMonth`\|`lastMonth`\|`currentYear`\|`lastYear`), optional `dateFrom`/`dateTo` (`YYYY-MM-DD`)
  - Response: snapshots, metrics, stock aggregates (lean sale projection; not full sale documents)
  - Meta: `dataScope: "live_sales_only"`, `coldSalesPurgedExist: boolean` (history incomplete if true)

## Archive / cold storage

Permission: `system.backups.manage` (except finance snapshot read).

- `GET /archive/yearly` — eligible sales/finance years, archives, finance snapshots, `staleOpenSales`, retention (`hotMonths: 36`, `financeRetentionMonths: 36`)
- `POST /archive/yearly/sales/:year` — dump; purge requires `{ "purge": true, "confirmation": "PURGE_SALES_YEAR" }` (verify+checksum+count gate)
- `POST /archive/yearly/finance/:year` — offline dump only; `{ "purge": true }` → 400 (use seal path)
- `POST /archive/yearly/run` — process eligible sales + finance years (scheduler equivalent)
- `POST /archive/finance/seal` — body optional `{ "periodEnd": ISO }`; default = now − **36 months**; may return `warnings: ["negative_balance_at_period_end"]`
- `POST /archive/finance/seal/auto` — seal if cutoff ahead of active snapshot
- `POST /archive/finance/purge` — body `{ "confirmation": "PURGE_FINANCE" }`
- `GET /finance/period-snapshots` — permission `finance.view`

## Products

- `GET /products` - список товаров, поддерживает `query`. Permission: `orders.view` \| `inventory.manage` \| `supplierOrders.view` \| `supplierOrders.manage` \| `finance.view` (so Accounting Reports can open the product-model modal)
- `POST /products` - создать товар
- `PUT /products/:productId` - обновить товар
- `DELETE /products/:productId` - удалить товар
- `GET /products/export` - экспорт товаров в Excel
- `POST /products/import` - зарезервировано под импорт Excel, сейчас возвращает `501`

## Clients

- `GET /clients` - список клиентов, поддерживает `query` и `status`. Text queries match `searchText`. Phone-like queries match name, email, address, registration ID, IBAN, and note as text, plus `phone`, `phones`, and `phoneIdentities` by the [shared contact phone search rule](./CLIENTS_RULES.md#search-rule). Other resources that use `getSearchQuery` retain their existing search behavior.
- `POST /clients` - создать клиента
- `PUT /clients/:clientId` - обновить клиента
- `DELETE /clients/:clientId` - удалить клиента (blocked if live sales exist **or** any cold sales year was purged)
- `GET /clients/:clientId/history` - live sales only; additive flags `liveHistoryOnly`, `coldSalesPurgedExist`, `historyMayBeIncomplete`

## Suppliers

- `GET /suppliers` — list. Optional `query`. With a non-empty `query`, only active suppliers (`isActive != false`) are returned. Without `query`, inactive suppliers stay in the list.
- Text queries match `searchText` (name, phones, note, supplier order). Phone-like queries match name, note, and supplier order as text, plus `phone`, `phones`, and `phoneIdentities` by the [shared contact phone search rule](./CLIENTS_RULES.md#search-rule). The supplier-order Choose picker filters its loaded list separately.

## Sales

- Sale/order responses include `isFavorite`, a boolean used by the Orders and Sales quick star filters.
- `PATCH /api/sales/:saleId/favorite`
  - Permission: `orders.manage` for repair orders, `sales.manage` for product sales.
  - Body: `{ "isFavorite": boolean, "expectedUpdatedAt": string }`. Missing/empty `expectedUpdatedAt` returns `400`; stale `expectedUpdatedAt` returns `409` via atomic `findOneAndUpdate({ _id, updatedAt })`.
  - Updates only the persistent favorite/star state and returns the formatted sale/order.

- `GET /sales` - список продаж и заказов (массив, sort `saleDate` desc). Опциональные query:
  - `kind` — `sale` | `repair`
  - `status` — точное совпадение статуса (repair/sale string; shared parking value `away` is valid for both kinds)
  - `dateFrom` / `dateTo` — `YYYY-MM-DD` (UTC day bounds по `saleDate`)
  - `isFavorite` / `isRapidSale` — boolean (`true`/`false`/`1`/`0`)
  - `clientId` — ObjectId клиента
  - `q` (или `query`) — order number, client name, `note`, `userNote`, and snapshot phones (`clientSnapshot.phone`, `clientSnapshot.phones`). With `kind=sale`, it also matches current line names and serials, the linked snapshot article, manager and issued-by names, and the localized Rapid sale alias. Repair searches also match snapshot device name, serial, and article and current line names and serials; they do not match manager names. Phone matching follows the [shared contact phone search rule](./CLIENTS_RULES.md#search-rule).
  - `client` — client snapshot name, record number, snapshot phones, and the Rapid sale alias for `kind=sale`. Phone matching follows the same rule.
  - With `kind=sale`, item matching for `q` uses current `lineItems.name` and `lineItems.serialNumbers`, never the original snapshot name or serial. Snapshot article matching requires a current product line with `productId` equal to the sale's stored `product` reference. Product and Service filters match current line names of their respective kind. Empty/missing line items do not restore snapshot items. Rows and pagination `total` use the same filter. UI rules: [SALE_FLOW.md → Sales List Columns](./SALE_FLOW.md#sales-list-columns-orders---sales). Orders list: [ORDER_FLOW.md → Orders List Columns](./ORDER_FLOW.md#orders-list-columns-orders-tab).
  - `limit` — максимум записей (cap 5000); без `limit` и без `page` — полный список
  - `page` / `pageSize` — если `page` задан, ответ `{ items, total, page, pageSize }` (default pageSize 30, cap 500). Таблица Orders/Sales использует этот режим.
  - `statuses` — CSV/`$in`; `excludeStatuses` — `$nin`
  - `assigneeId` — exact employee id; matches `master` **or** `manager`. Orders assignee filter and Sales manager filter send this. Kanban does not.
  - `masterId` — exact `master` match for older callers. Ignored when `masterIds` has any valid id or `includeUnassignedMaster=true`.
  - `masterIds` — comma-separated employee ids (one id is still this param, not `masterId`). Kanban sends this and does not send `masterId`. Ids that are not valid ObjectIds are dropped. When every id is invalid, the param is ignored.
  - `includeUnassignedMaster` — `true` matches sales whose `master` is null or missing. An order still assigned to an inactive employee is not included. `false` and omitted do not add that match.
  - Master match, first branch that applies:
    - valid `masterIds` and `includeUnassignedMaster=true`: `$or` of `{ master: { $in: ids } }` and `{ master: null }`
    - valid `masterIds` only: `{ master: { $in: ids } }`
    - `includeUnassignedMaster=true` only: `{ master: null }`
    - otherwise `masterId`, then `assigneeId`
  - `masterIds` and `includeUnassignedMaster` count in `hasSalesListFilters`. Kanban UI rules: [REPAIR_KANBAN_SPEC.md](./REPAIR_KANBAN_SPEC.md#master-filter-kanban-toolbar-only).
  - `recordNumber`, `client`, `product`, `service`, `repairType` (`paid`|`warranty`), `paymentMethod` (`cash`|`non-cash`)
  - `compact` — `1`/`true`: list projection без `timeline` и `paymentHistory`. Dashboard dump і таблиця шлють `compact=1`; картка довантажує `GET /sales/:id`. Compact rows must never be used as the source of `timeline` for a write (history is append-only on the server).
  - См. политику размера БД: [DATA_RETENTION.md](./DATA_RETENTION.md)
- `GET /sales/:saleId` — повний документ продажу/замовлення (`timeline`, `paymentHistory`, line items)
  - Permission: ті самі read-права, що й `GET /sales`
- `GET /sales/occupied-serials` — subset of requested serials already bound on other sales
  - Register **before** `GET /sales/:saleId` so the path is not parsed as an ObjectId
  - Permission: same read set as `GET /sales`
  - Query: `serials` (CSV or repeated), optional `excludeSaleId` (valid ObjectId of the opened sale; invalid/empty is ignored)
  - Empty `serials` → `{ occupied: [] }` (no DB scan)
  - Response: `{ occupied: string[] }` — normalized uppercase, only the requested subset
  - Used by order/sale card `SerialBindModal`. Binding does not drop `freeQuantity` until issue/paid; occupancy is sale-domain. Spec: [WAREHOUSE_FLOW.md](./WAREHOUSE_FLOW.md#430-bind-modal-occupancy-opened-repair-and-sale-cards)
- `POST /sales/stock-links` — minimal sale links for the given stock units
  - Permission: same read set as `GET /sales` (`orders.view`, `sales.manage`, `repairs.execute`, `kanban.use`, `supplierOrders.view`, or `supplierOrders.manage`). `finance.view` alone is `403`. No token is `401`
  - Body: `{ productIds: string[], serials: string[] }`. Ids that are not ObjectIds are dropped. Serials are trimmed and uppercased. Each list is capped at 2000; a larger list is `400` with `Too many products or serials.` Both empty → `{ links: [] }` and no database read
  - The server loads those products, expands serials from the product documents, then finds sales by `lineItems.productId`, `sale.product`, and a product-line `serialNumbers` match. Service lines are ignored. The repair device field `sale.serialNumber` is not read. There is no `excludeSaleId`: the opened card is included
  - Response: `{ links: { productId, serialNumber, saleId, recordNumber, kind, status }[] }`, sorted by `productId`, `recordNumber`, then `saleId`. One row per product and sale. Status is passed through (`issued`, `returned`, and the rest). Does not change `Product.quantity`
  - The client splits a list above 2000 and drops duplicate `productId` + `saleId` pairs. Used by the product-model `Purchase by serial` table and `Stock balances` so issued visibility and `Client order` numbers do not depend on `GET /sales?limit=500` or the warehouse `limit=2000` list. Spec: [WAREHOUSE_FLOW.md](./WAREHOUSE_FLOW.md#client-order-and-issued-stock-2026-11-15)
- `GET /events/stream` — SSE (`text/event-stream`) для LAN live-invalidation. Auth: Bearer. Події `resource.changed` після успішних POST/PUT/PATCH/DELETE.
- `POST /sales` - создать продажу или заказ
  - **Regular sale** (`kind: "sale"`, `isRapidSale` omitted/false): `lineItems[]` may contain only `kind: "service"` rows; product lines are optional. Empty product entry rows from the create form are not persisted. At least one product or service line is required before save.
  - **Rapid sale** (`isRapidSale: true`): compact counter-sale path (see [SALE_FLOW.md](./SALE_FLOW.md#rapid-sale-2026-06-24)).
    - Required: `kind: "sale"`, `isRapidSale: true`, non-empty `lineItems[]`, `managerId`.
    - `clientId` may be empty; backend assigns `getOrCreateRapidSaleClient()` (`note: __rapid_sale_system__`).
    - Product `lineItems[]` must include `productId` (warehouse stock). Catalog-only / manual product lines are rejected.
    - Service `lineItems[]` follow normal service line shape (`kind: "service"`, `name`, `price`, `quantity`, optional `serviceId`).
    - Response sale snapshot includes `isRapidSale: true`; formatted client block reflects the system client.
- `PUT /sales/:saleId` - обновить продажу или заказ (требует `expectedUpdatedAt`)
- `PATCH /sales/:saleId/workspace`, `PATCH /sales/:saleId/costs`, `PATCH /sales/:saleId/payment`, `PATCH /sales/:saleId/refund`, `PATCH /sales/:saleId/return-line-item`, `PATCH /sales/:saleId/return-line-item-serials`, `PATCH /sales/:saleId/return-line-item-stock`, `PATCH /sales/:saleId/return` - мутации существующей продажи/заказа; все требуют `expectedUpdatedAt` (`400 expectedUpdatedAt is required.` при отсутствии/пустой строке, `409` при конфликте версии).
  - В `PATCH /sales/:saleId/workspace` ветка добавления только ручных комментариев (`isManualCommentWorkspacePatch`) требует наличия/корректности `expectedUpdatedAt` (`400` при отсутствии), но не сравнивает timestamp с БД, чтобы одновременные комментарии не терялись.
  - `PATCH /sales/:saleId/return-line-item-serials`: только `kind === 'sale'`, принимает `0 < refundAmount <= min(discountedSelectionShare, paidAmount)` и при полном возврате последнего товара с `paidAmount === 0` из `issued` атомарно переводит заказ в `returned` (с `issuedBy` и `statusTransitions`).
  - `PATCH /sales/:saleId/return`: принимает произвольную сумму `0 < refundAmount <= paidAmount`; примечание транзакции кассы — `Full return` при полном возврате `paidAmount`, иначе `Return`.
- `DELETE /sales/:saleId` - удалить продажу или заказ; требует `{ "expectedUpdatedAt": string }` в теле (`400` при отсутствии, `409` при несовпадении версии или конкурентном промахе `findOneAndDelete` с откатом восстановленного склада).

## Employees

- `GET /employees` - список сотрудников, поддерживает `query` и `role`
- `POST /employees` - создать сотрудника
- `PUT /employees/:employeeId` - обновить сотрудника
- `DELETE /employees/:employeeId` - удалить сотрудника; перед удалением снимает привязки `manager` / `master` / `issuedBy` со всех заказов и удаляет запись из warehouse administrators (метрики сотрудника не сохраняются). Подробнее: [EMPLOYEES_SPEC.md](./EMPLOYEES_SPEC.md#employee-deletion-and-metrics-retention)

## Saved filters (per employee)

Named filter presets for workspaces (orders, warehouse, clients/suppliers, product catalog). Stored in MongoDB collection `saved_filters`, **owned by the creating employee** (not browser `localStorage`).

| Method | Path | Behavior |
|--------|------|----------|
| `GET` | `/saved-filters?scope=` | List current employee’s filters for scope |
| `POST` | `/saved-filters` | Create filter for current employee |
| Method   | Path                       | Behavior                                        |
| -------- | -------------------------- | ----------------------------------------------- |
| `GET`    | `/saved-filters?scope=`    | List current employee’s filters for scope       |
| `POST`   | `/saved-filters`           | Create filter for current employee              |
| `DELETE` | `/saved-filters/:filterId` | Delete own filter only (`403` if other creator) |

- **Auth:** any authenticated employee (`req.employee`).
- **`scope`:** `orders` \| `warehouse` \| `clients` \| `catalog` (required on list/create).
- **Create body:** `{ scope, tab, name, icon, filters }` — `filters` is an opaque JSON object (shape depends on workspace); `name` max 80; `tab` identifies list tab (e.g. `orders`, `sales`, `kanban`, `supplierOrders`, `stock`, `suppliers`).
- **Response item:** `{ id, employeeId, scope, tab, name, icon, filters, createdAt, updatedAt }`.
- Frontend migrates legacy localStorage lists once when server list is empty, then clears the old key.

## Settings

- `GET /settings` - получить текущие настройки компании или системы
- `PUT /settings` - обновить настройки
- Настройки хранятся в MongoDB (модель `Settings`, коллекция `settings`). Вкладка **Settings → Dashboard** на фронтенде редактирует вложенный объект `dashboardPreferences`; сохранение — только по кнопке **Save settings** (`PUT /api/settings`). Локальные переопределения виджета Market & weather (сворачивание, скрытие валют и т.д.) в API не попадают — они в `localStorage` (`project-goods.dashboard-widget-overrides`). Подробнее: [BUSINESS_DASHBOARD.md](./BUSINESS_DASHBOARD.md#settings-storage-dashboard-tab-vs-widget-drawer).
- Персональные layout-настройки печатных форм (отступы, размер страницы/этикетки, ориентация) тоже сохраняются по кнопке **Save settings**, но пишутся в `localStorage` (`project-goods.print-form-overrides.{employeeId}`), а не в MongoDB. Подробнее: [PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md#content-margins-and-per-user-layout-storage).
- Settings payload includes `dashboardPreferences` for business home page widget defaults:
  - `marketWeatherEnabled`, `exchangeRatesEnabled`, `weatherEnabled`, `weatherAnimationEnabled`
  - `defaultWeatherLocation` (`chornomorsk` | `odesa`, default `chornomorsk`)
  - `weatherProvider` (`open-meteo` | `openweather`)
  - `hasOpenWeatherApiKey` (boolean; true when backend `OPENWEATHER_API_KEY` is set; secret itself is never returned)
  - ~~`openWeatherApiKey`~~ — removed from API responses; always empty if present in legacy payloads
  - `currencies` (for example `["USD","EUR"]`)
  - `rateProviders` (`nbu`, `privat`, `mono`)
  - `defaultForecastView` (`today` | `tomorrow` | `fiveDay`)

## Market Rates (Business Dashboard)

- `GET /market/rates?providers=nbu,privat,mono&currencies=USD,EUR`
  - Proxies NBU / PrivatBank / Monobank exchange APIs
  - Normalizes quotes to `{ currency, provider, official?, buy?, sell?, fetchedAt }`
  - In-memory cache TTL: 15 minutes
  - Optional `force=1` / `force=true` — skip cache read and re-fetch providers (cache is rewritten)

## Weather Forecast (Business Dashboard)

- `GET /weather/forecast?lat=<number>&lon=<number>&provider=open-meteo|openweather` — OpenWeather key from server env `OPENWEATHER_API_KEY` (not query)
  - Proxies Open-Meteo (default) or OpenWeatherMap (requires API key)
  - Optional `force=1` / `force=true` — skip in-memory cache and re-fetch provider (cache is rewritten)
  - Returns current conditions plus up to 5 daily forecast entries
  - Frontend passes coordinates from the selected weather preset (`chornomorsk` or `odesa`); device geolocation is not used
  - Invalid/missing coordinates fall back to Chornomorsk (46.3013, 30.6531)
  - Each forecast day (`current`, `tomorrow`, `daily[]`) includes:
    - `condition` — normalized scene key: `clear`, `partly-cloudy`, `cloudy`, `fog`, `rain`, `thunder`, `snow`
    - `intensity` — optional precipitation/fog intensity: `light`, `moderate`, `heavy`
    - `windSpeed` — km/h (Open-Meteo native; OpenWeather converted from m/s)
    - `windGust` — km/h gusts when available
    - `windDirection` — degrees (0 = north, 90 = east)
    - `weatherCode` — representative WMO code used for mapping (OpenWeather `weather.id` is normalized server-side)
  - Open-Meteo uses WMO codes via `mapWeatherCodeToScene`; OpenWeather uses `mapOpenWeatherIdToScene` so both providers drive the same frontend animation vocabulary

## Finance

- `GET /finance/cashboxes` - список касс. Cashbox responses include `enabledCurrencies` (for example `{ "UAH": true, "USD": false }`) and `hasCurrencyOperations` (for example `{ "UAH": true, "USD": false }`).
- `POST /finance/cashboxes` - создать кассу
- `PATCH /finance/cashboxes/:cashboxId` - update cashbox metadata and global per-cashbox currency settings. `UAH` is always enabled on the default cashbox; every non-UAH currency is disabled by default and can be toggled with `enabledCurrencies.<CODE>`. Disabling a currency is rejected when the cashbox has a positive balance or any finance operations in that currency.
- `GET /finance/currencies` - list finance currencies. Currency responses include `code`, `isSystem`, and `isArchived`.
- `POST /finance/currencies` - create or restore a finance currency. New currencies are full transaction currencies and are backfilled into every cashbox as disabled with zero balance.
- `PATCH /finance/currencies/:currencyCode` - archive or restore a currency with `{ "isArchived": boolean }`; `UAH` cannot be archived.
- `GET /finance/categories` — list finance categories (system auto, system opex, custom opex). Permission `finance.view`. Each item: `id`, `slug`, `name`, `isSystem`, `kind` (`system_auto` \| `system_opex` \| `custom_opex`), `isActive`, `sortOrder`, `usageCount`, timestamps. `usageCount` is informational (does not gate delete). System rows are seeded on first list/create.
- `POST /finance/categories` — `{ "name": string }` creates an active `custom_opex` category (`slug` = `c_<objectId>`). Permission `finance.cashboxes.manage`. Name 2–80 chars, unique (case-insensitive), cannot match a system slug/label.
- `PATCH /finance/categories/:categorySlug` — `{ "isActive"?: boolean, "name"?: string }`. Permission `finance.cashboxes.manage`. Name can be changed for `system_opex` and `custom_opex`. Always-active rows (`system_auto` and `other`) cannot be renamed (`400 Always-active category cannot be renamed.`). Cannot change `isActive` on `system_auto`. Cannot deactivate `other`.
- `DELETE /finance/categories/:categorySlug` — permission `finance.cashboxes.manage`. Custom categories are always removed, including when `usageCount > 0`: transactions on that slug are reassigned to `other`, then the category document is deleted. `404` if missing. `409` if system (`isSystem`). Behavior: [ACCOUNTING.md](./ACCOUNTING.md#category-settings-rules).
- `GET /finance/transactions` - paginated finance transactions list. Query params (all optional):
  - `page` (default `1`), `pageSize` (default `30`, max `200`)
  - `dateFrom`, `dateTo` — `YYYY-MM-DD`; when either is set, the 30-day default window is not applied and all DB rows in range are queryable
  - without date params: defaults to the **last 30 days** (`FINANCE_TRANSACTIONS_DEFAULT_WINDOW_DAYS = 30`, inclusive of today in `Europe/Kiev`)
  - `amountFrom`, `amountTo` — inclusive non-negative numeric bounds (`>= 0`, rounded to 2 decimals; comma or dot decimal separator) on transaction `amount`, usable independently or together
  - `type` (`deposit` | `withdraw` | `transfer`), `currency`, `fromCashboxId`, `toCashboxId`, `cashboxId`, `note`, `category` (system slug or `c_<24-hex>`)
  - `sortBy` (`date` | `type` | `amount` | `currency` | `from` | `to`), `sortDirection` (`asc` | `desc`)
  - Response: `{ items: FinanceTransaction[], total: number, page: number, pageSize: number }`; each item may include `balanceAfter` (post-tx cashbox balance for the affected side)
- `POST /finance/transactions` - создать финансовую операцию; optional `idempotencyKey` deduplicates repeated manual submissions.
- `PATCH /finance/transactions/:transactionId` - update a finance transaction. Currently supports updating the `note` field (`{ "note": "..." }`). Trims the value; max 300 characters. Not allowed on cancelled transactions.
- `POST /finance/transactions/:transactionId/cancel` - cancel an active manual finance transaction (`deposit`, `withdraw`, or `transfer`) during the same business day (`Europe/Kiev`). Creates a linked reverse transaction and marks the original as `cancelled`. Public callers reject order-linked notes (payment/refund/supplier-order payment patterns); failed `Sale` payment/refund/return writes invoke an internal server-only rollback helper to reverse their newly created order-linked transaction automatically. Permission is checked by the original transaction type.
- `GET /finance/report` - получить финансовый отчет (cashbox snapshot: totals, today turnover)
- `GET /finance/profit-report` — P&L / margin report. Permission `finance.view`.
  - Query: `period` (`whole` default \| `day` \| `week` \| `month` \| `year` \| `last30`), optional `dateFrom`/`dateTo` (`YYYY-MM-DD`, overrides period), `source` (`all` default \| `sales` \| `services`), `lossOnly`, `missingCostOnly`, `q`
  - Dates use `Europe/Kiev` business days
  - Response: `policy` (`serviceProfitMode`, `serviceAuditEnabled`, `version`), `margin` (revenue, COGS, gross profit, incomplete flags), `cash` (client payments, supplier purchases, categorized opex, refunds, net), `rows` (grouped product/service margin with `catalogProductId` / `serviceId`, `null` when the group does not share one id), `trendSeries`, `previousComparison`, `dataScope: "live_sales_only"`, `coldSalesPurgedExist`
- `GET /finance/policy` — read company finance policy (`serviceAuditEnabled`, `serviceProfitMode`, `reportDefaults`, `version`). Permission `finance.view` or `finance.policy.manage`.
- `PATCH /finance/policy` — update company finance policy (optimistic `version` check, `409` on conflict, writes immutable `FinancePolicyAuditLog`). Permission `finance.policy.manage`.
- `POST /finance/policy/preview` — compare current vs proposed `serviceProfitMode` profitability and unchanged cash flow for a selected period. Permission `finance.view` or `finance.policy.manage`.
- `GET /finance/policy/history` — paginated immutable policy change history. Permission `finance.view` or `finance.policy.manage`.
- `POST /finance/transactions` body may include `category`: a system slug (`client_payment` \| `client_refund` \| `supplier_payment` \| `rent` \| `salary` \| `utilities` \| `tax` \| `owner_draw` \| `other`) or a custom slug (`c_<24-hex>`). Manual withdraws should send an **active** opex category; inactive opex is rejected. Auto flows still infer from the note when omitted.

## Supplier Orders

- Supplier order responses include `isFavorite`, a boolean used by the Supplier Order quick star filter and Warehouse receipt filters.
- `PATCH /api/supplier-orders/:supplierOrderId/favorite`
  - Permission: `supplierOrders.manage`.
  - Body: `{ "isFavorite": boolean }`.
  - Updates only the persistent favorite/star state and returns the formatted supplier order.

- `GET /supplier-orders` - list supplier orders; requires `supplierOrders.view` or `supplierOrders.manage`.
  - Side effects before query (same request):
    - `reconcileSupplierOrderStatuses()` — fix stale header status when line items are already `received`
    - `autoMarkOverdueSupplierOrders()` — promote only open `request` orders with past `deliveryDate` (`Europe/Kiev`) to `overdue`; must not overwrite `ordered`, `approved`, `partially_stocked`, or orders with received items
  - See `ORDER_FLOW.md` § *Supplier Order Backdated Delivery and Status Persistence (2026-07-06)*.
  - See `ORDER_FLOW.md` § _Supplier Order Backdated Delivery and Status Persistence (2026-07-06)_.
- `POST /supplier-orders` - create supplier order; requires `supplierOrders.manage`.
- `PUT /supplier-orders/:supplierOrderId` - update supplier order; requires `supplierOrders.manage`.
- `POST /supplier-orders/:supplierOrderId/cancel` - cancel supplier order; requires `supplierOrders.manage`.
- `POST /supplier-orders/:supplierOrderId/cancel-item` - cancel one supplier-order line item; requires `supplierOrders.manage`.
  - Body: `{ "itemIndex": number, "reason"?: string }`
  - Sets `items[itemIndex].receiptStatus = cancelled` and recalculates auto order status.
  - Recalculates `total` from non-cancelled items only; `paymentStatus` is unchanged.
  - For `paymentStatus = paid`, preserves historical `paid` (payable `total` may drop below `paid` after cancel).
- `POST /supplier-orders/:supplierOrderId/take-on-charge` - receive supplier order into stock; requires `supplierOrders.manage`.
- `POST /supplier-orders/:supplierOrderId/issue-without-payment` - finance fallback for issue without payment; requires `finance.supplierOrders.issueWithoutPayment`.

## Demo Data

- `POST /demo/seed` - заполнить систему демо-данными для локальной разработки

## Интеграционные замечания

- все маршруты смонтированы под `/api`
- большинство endpoint-ов возвращают JSON
- endpoint экспорта возвращает бинарный Excel-файл
- ошибки приходят с полем `message`

## Локальные origin-ы

- frontend origin: `http://localhost:5173`
- backend origin: `http://localhost:5000`

Эти значения можно изменить через переменные окружения, описанные в [DEVELOPMENT.md](./DEVELOPMENT.md).

Client status localization rule: keep client status values in original English (do not translate status enums in UI, API payloads, or docs).

## Client Devices (Clients goods) Notes

- Endpoints: `GET /client-devices`, `POST /client-devices`, `PUT /client-devices/:deviceId`, `DELETE /client-devices/:deviceId`.
- `GET /client-devices?query=` matches the whole query phrase against `searchText` (client name, phone, device name, serial, note; empty parts omitted).
- `POST /client-devices` fills `nameKey` and `searchText` in `pre('validate')`. `nameKey` is the device name trimmed, with internal whitespace collapsed, lowercased.
- `PUT /client-devices/:deviceId` writes `nameKey` and `searchText` in the same update, from the saved name, client fields, and note. The payload serial stays empty, and `searchText` follows that.
- `POST /client-devices/merge` rewrites the target `searchText` from the note it saves. It does not change `nameKey`.
- One-time repair for rows renamed or merged before those writes, and for rows that never received `searchText`: `npm run backfill:client-device-search-text:dry-run --prefix backend`, then `npm run backfill:client-device-search-text --prefix backend`. Dry-run writes nothing. Apply skips same-client `nameKey` collisions and reports their ids.
- `Create order -> Repair -> Device #1` does not use `?query=` or `searchText`.
- UI entry points for unbind/remove:
  - `Products & Services -> Clients goods` device modal (`Remove`);
  - `Order card -> Change device` modal (`Unbind`);
  - `Clients & suppliers -> Client card -> Client devices` header tab (`Unbind`).
- Unbind semantics in UI:
  - `DELETE /client-devices/:deviceId` when `canRemove = true` (device not used in orders/sales);
  - `PUT /client-devices/:deviceId` with `isActive = false` when device is used in orders/sales.
- In current flow, `serialNumber` for `Clients goods` is deprecated and should be treated as empty.
- Device serial numbers are maintained in order context/history (`Order card`), not in `Clients goods`.
- For repair orders, `serialNumber` in order context (`productSnapshot.serialNumber`) is optional: empty value is valid and must not fail `PATCH /sales/:saleId/workspace` / `Save changes`.

## Catalog Products Update (2026-05-09)

- Added new API resource for suggestion products used by sales/order search flows.
- Endpoints:
  - `GET /catalog-products`
  - `POST /catalog-products`
  - `PUT /catalog-products/:catalogProductId`
- Data source is backend auto-sync from:
  - order card product rows
  - sales card product rows
  - sales flow create-order product rows
- Manual create is also supported via `POST /catalog-products` (name + note + isActive).
- Returned fields: `id`, `name`, `note`, `isActive`, `sourceTags`, `lastSeenAt`, `createdAt`, `updatedAt`.

## Product Serial Number Sequence (2026-05-10)

- `POST /products/serial-number/next`
  - Reserved for Warehouse receipt flow only.
  - Returns the next unique product serial number from DB sequence.
  - Example response: `{ "serialNumber": "S000001", "pattern": "^S\\d+$" }`
- `POST /products`
  - Stock product creation/updates belong to warehouse flows.
  - Catalogization flows must use `/catalog-products` and must not create stock entries.

## Sale Line Item Return (2026-12-04)

- `PATCH /sales/:saleId/return-line-item`
  - Returns one whole product line (full quantity and every bound serial) and withdraws `client_refund`.
  - The sale card does not call this route. Serialized issued lines use `return-line-item-serials`; already-refunded lines use `return-line-item-stock`.
  - `refundAmount` may be any value above 0 up to the line's discounted share: the same ceiling `return-line-item-serials` uses when every serial of that line is selected, and never above `paidAmount`.
  - Without a sale discount that share equals `price × quantity`. With a discount it is the line's portion of the order total after discount (`calculateLineItemRefundableAmount`). A higher amount is `400` before stock or cashbox changes. The line is still removed in full for any accepted amount.

## Sale Serial Returns (2026-05-17)

- `PATCH /sales/:saleId/return-line-item-serials`
  - Partial return for a product line item by selected serial numbers.
  - Request body:
    - `lineItemId: string`
    - `serialNumbers: string[]` (one or more, unique, must be bound to line item)
    - `cashboxId: string`
    - `refundAmount: string`
    - `warehouse: string`
    - `author: string`
  - Behavior:
    - returns selected quantity to stock (`serialNumbers.length`)
    - deducts `paidAmount` by `refundAmount`
    - appends refund transaction and timeline entry
    - keeps non-returned serials in the line item

## Sale Workspace Serialized Line Items (2026-05-28)

- Sale/order responses include:
  - `note` — system-generated text (repair create flow, legacy data)
  - `userNote` — operator-editable note from the order/sale card (max 500 characters)
  - `kit` — repair device kit, `string[]` (2026-11-18; `[]` when empty). Rules: [ORDER_FLOW.md → Device kit](./ORDER_FLOW.md#device-kit-2026-11-18)
- `PATCH /sales/:saleId/workspace`
  - Supports `userNote` (string, trimmed, max 500). Updates only `userNote`; does not change system `note`.
  - Supports `kit` (array of strings, max 20 unique items × 80 chars; invalid → 400). Omitted = unchanged. Kanban / away / chat-only shortcut permissions do not cover kit changes.
  - Supports `kanbanRank` (number) for card ordering within Kanban columns. Rank-only patches require `kanban.use` or `orders.manage`.
  - Manual `Live feed` comment-only saves require `orders.chat`.
  - Concurrency (2026-12-03): every write is conditional on `expectedUpdatedAt` (`findOneAndUpdate({ _id, updatedAt })`); a stale version returns `409`. Only fields present in the body are written: omitted `lineItems` / `status` / `kit` / `userNote` stay as stored. `timeline` and `paymentHistory` are append-only: send only new entries (`timeline: [entry]`); entries already stored (matched by `id`) are ignored, nothing is removed. Comment-only patches (new `kind: 'manual'` timeline entries only, with unchanged `userNote` and other workspace fields) are appended without the version check, so concurrent comments are all kept; `userNote` changes and `system` timeline entries are always version-checked. Spec: [STATE_MANAGEMENT.md → Sale write concurrency](./STATE_MANAGEMENT.md#sale-write-concurrency).
- `PATCH /sales/:saleId/payment`, `PATCH /sales/:saleId/refund`, `PATCH /sales/:saleId/costs`, `PATCH /sales/:saleId/return-line-item`, `PATCH /sales/:saleId/return-line-item-serials`, `PATCH /sales/:saleId/return-line-item-stock`, and `PATCH /sales/:saleId/return` accept optional `expectedUpdatedAt` (the card version the user saw). A stale value returns `409` before any stock movement or `createFinanceTransaction` is executed. Return endpoints and payment/refund writes are version-guarded and re-applied only when non-financial fields changed meanwhile.
  - Status-only change to `away` (repair or sale; timeline / `issuedById` clear allowed) requires any sale-read permission: `orders.view`, `sales.manage`, `repairs.execute`, `kanban.use`, `supplierOrders.view`, or `supplierOrders.manage`. Leaving `away` for another status uses the usual manage / `kanban.use` rules. Spec: [Permission_Flow.md](./Permission_Flow.md) · [ORDER_FLOW.md](./ORDER_FLOW.md#shared-status-away-2026-09-15).
  - Repair status/master-only Kanban patches require `kanban.use` or `orders.manage`.
  - Repair status/master-only and rank-only Kanban patches require `kanban.use` or `orders.manage`.
  - System-generated timeline entries attached to other workspace actions are still authorized by those actions, not by `orders.chat`.
  - Serial numbers already bound to another sale/order are rejected (`assertSerialNumbersNotBoundToOtherSales` / `findOccupiedSerialNumbers`). Bind-modal listing uses `GET /sales/occupied-serials` so occupied units never appear as pickable. Spec: [WAREHOUSE_FLOW.md](./WAREHOUSE_FLOW.md#430-bind-modal-occupancy-opened-repair-and-sale-cards)
  - Serialized stock product line items are validated as atomic units.
  - If a product line item has `serialNumbers.length > 0`:
    - `quantity` must be `1`
    - `serialNumbers` must contain exactly one normalized serial
    - `productId` must reference an existing stock `Product`
    - referenced `Product.serialNumber` must match `serialNumbers[0]`
  - A stock `Product` with a serial number cannot be persisted as one line item with `quantity > 1`.
  - Selling multiple serialized units requires multiple product line items, one per stock serial.

## Warehouse Flow Guard (2026-05-10)

- Until receipt (оприходування) workflow is implemented, no flow may place items into stock balances.
- This includes:
  - `Products & Services -> Products` name creation/editing (catalog-only)
  - Supplier order draft creation
- Warehouse stock balances must contain only real received stock (`quantity > 0`).

## Supplier Order Take-On-Charge Warehouse/Location (2026-05-17)

- `POST /supplier-orders/:supplierOrderId/take-on-charge`
  - Request body supports:
    - `autoGenerateSerialNumbers?: boolean`
    - `serialNumbers?: string[]`
    - `autoGenerateArticles?: boolean`
    - `articleBase?: string`
    - `groupArticles?: string[]` (manual articles per item line)
    - `groupAutoGenerateArticles?: boolean[]` (per-item auto-generate flags)
    - `itemIndex?: number` (receive one line item; omit to receive all unreceived items)
    - `warehouseId?: string`
    - `locationId?: string`
  - Article resolution rules:
    - If `groupArticles[i]` or `articleBase` is non-empty, custom value is used as-is.
    - Else if `groupAutoGenerateArticles` is passed, item generates article `A...` if `groupAutoGenerateArticles[i]` is true, else empty string `''`.
    - Else if `autoGenerateArticles` is false, item gets empty string `''`.
    - Else (default / one-click status change): item generates article `A...` if item `quantity > 1`, and receives empty string `''` if `quantity = 1`.
  - Guards:
    - rejects items already `received` or `cancelled`
    - rejects closed orders (`cancelled`, `unavailable`)
  - Behavior:
    - creates stock products per unit (`quantity=1` rows)
    - persists `supplierOrderId` + `supplierOrderItemIndex` on each created product
    - persists `warehouseId` and `locationId` on each created product
    - sets `purchasePlace` to selected warehouse name
    - sets targeted `items[].receiptStatus = received`
    - recalculates order status:
      - all items `received` -> `stocked` / `receiptStatus = received`
      - mixed received/cancelled/pending -> `partially_stocked` or `partially_completed`
  - Defaults (if IDs are not passed or invalid):
    - warehouse -> first warehouse from `warehouse-settings`
    - location -> first location of selected/default warehouse

## Product Warehouse Fields (2026-05-17)

- Product API shape now includes optional location metadata fields:
  - `warehouseId?: string`
  - `locationId?: string`
- Legacy compatibility:
  - old products may have only `purchasePlace`
  - consumers must support fallback mapping from `purchasePlace` when IDs are empty

## Upgraded Reporting, Costing & Forecasting Endpoints (2026-11-11)

- **Warehouse Information & Forecasting**:
  - `GET /api/reports/warehouse` (`inventory.manage`) — totals (on-hand, manual+order reserved, available, purchase/available valuation), aging buckets (`0-30`, `31-60`, `61-90`, `90+`, `unknown`), supplier/location distributions, trailing 90d observed demand & pattern (`steady | sparse | zero`), reorder suggestions (`leadTimeDays` default `14`, `safetyStockDays` default `7`), 30/60/90d horizon forecast, archive coverage warnings.
  - `GET /api/reports/warehouse/details` (`inventory.manage`) — paginated & sortable stock drill-down records independent of summary KPIs.
- **Orders Information**:
  - `GET /api/reports/orders/repairs`, `/details` (`orders.view | orders.manage | repairs.execute | kanban.use`) — open workload by status/technician, unassigned backlog, open aging buckets, structured `completedAt` turnaround stats/trends, equal-length prior comparison (disabled for `whole`).
  - `GET /api/reports/orders/sales`, `/details` (`orders.view | sales.manage`) — gross/net revenue, discounts, units, AOV, structured `returnEvents`, product/service mix, trends.
  - `GET /api/reports/orders/procurement`, `/details` (`supplierOrders.view | supplierOrders.manage`) — ordered/received/pending/cancelled units, spend, paid/outstanding, overdue deliveries, supplier comparison, product price min/max/avg/variation %, structured `receivedAt`/`stockedAt` receipt performance.
- **Orders Reports**:
  - `GET /api/reports/orders/table/repairs`, `/export` (same permissions as Information Repairs) — wide register rows: `id`, `recordNumber`, `clientId`, `clientName`, `clientPhone`, `deviceName`, `serialNumber`, `masterId`, `masterName`, `managerId`, `managerName`, `status`, `intakeDate`, `completedAt`, `issuedAt`, `turnaroundHours`, `total`, `discount`, `paid`, `debt`, `servicesCount`, `productsCount`. `issuedAt` is the first `statusTransitions` entry whose `toStatus` is `issued` or `issuedWithoutRepair` (comparison is case-insensitive). Mongo-level period bounding on `saleDate`.
  - `GET /api/reports/orders/table/sales`, `/export` (`orders.view | sales.manage`) — wide rows: `id`, `recordNumber`, `clientId`, `clientName`, `managerId`, `managerName`, `status`, `saleDate`, `units`, `gross`, `discount`, `net`, `paid`, `paidCash`, `paidNonCash` (from `paymentHistory`), `returnCount`, `returnAmount`. Sales Information `/details` also applies `lineKind` and `paymentMethod` filters (parity with the sales summary).
  - `GET /api/reports/orders/table/procurement`, `/export` (`supplierOrders.view | supplierOrders.manage`) — rows: `id`, `displayNumber`, `orderBaseId`, `supplierId`, `supplierName`, `createdAt`, `deliveryDate`, `status`, `paymentStatus`, `receiptStatus`, `isOverdue`, `orderedUnits`, `receivedUnits`, `total`, `paid`, `outstanding`, `stockedAt`, `itemNames`. Mongo-level period bounding on `createdAt`. Procurement never includes finance fields, even when the employee has `finance.view`.
  - Shared query params: `period` (default `last30`; values `last30`, `last7`, `day`, `week`, `month`, `year`, `whole`, `custom`) / `dateFrom`+`dateTo` (`period-utils`, `Europe/Kiev`; `whole` has no Mongo date bound), `status`, `masterId` (including `unassigned`), `managerId`, `clientId`, `q` (substring search), `lineName` (exact line-item name; used when drilling into a product/service group), `supplierId`, `lineKind` (`product` or `service`), `paymentMethod` (`cash`, `non-cash`, or `unpaid`), `unpaidOnly`, `overdueOnly` (procurement), `sortBy`, `sortDir` (`asc` or `desc`; default sort is `intakeDate` / `saleDate` / `createdAt` descending), `page`, `pageSize` (UI default 30 via `PaginationPanel` options 10/30/50/100/200, backend clamped 1–200), `cursor` (export page number as a decimal string; preferred over `page` on `/export`), `mode=register|summary`, `groupBy` (comma-separated, max two of `master,status,manager,client,supplier,day,week,month,product,service`). Kind-sensible `groupBy` values: repairs — `master,status,manager,client,day,week,month,product,service`; sales — `status,manager,client,day,week,month,product,service`; procurement — `supplier,status,day,week,month,product`. In summary mode, an empty `groupBy` defaults to `status`.
  - Envelope (every response): `generatedAt`, `timeZone` (`Europe/Kiev`), `period` `{ key, dateFrom, dateTo }`, `mode`, `groupBy`, `items`, `groups`, `grandTotal` (aggregates: `count`, `total`, `paid`, `debt`, `units`, `avgTurnaroundHours`, plus finance when allowed), `total`, `page`, `pageSize`, `nextCursor`, `coverage` `{ coldSalesPurgedExist, warnings, warningItems }` (`warningItems[].code` is `coldArchiveRepairs` or `coldArchiveSales` when a yearly purge exists). Procurement also returns `supplierOptions`. In summary mode on the table endpoint (not `/export`), `items` is empty, `nextCursor` is null, and `groups` is the tree (each node has `key`, `label`, `field`, `level`, `parentKey`, `filters` for drill-down, aggregates, and optional `children`).
  - Finance fields on repair and sale rows and groups (`knownCost`, `knownProfit`, `marginPct` on rows only, `isIncomplete`, `missingCostCount`) are included only when the employee has `finance.view`; otherwise those keys are omitted entirely (not returned as null). They are never present on procurement.
  - `/export` pages all matching **register** rows in batches of 1000 with `nextCursor` (no total-row cap and no max-page clamp). This holds even when `mode=summary`: `/export` still returns item pages and `total` as the register row count, and also returns the `groups` tree when `mode=summary`.
- **Cashboxes Information & Cashbox Reports**:
  - `GET /api/finance/cashboxes-report`, `/details` (`finance.view`) — currency-separated balances, external inflows/outflows vs isolated internal transfers, opening/closing balance reconciliation honoring `FinancePeriodSnapshot` seal/purge coverage warnings, 30/60/90d cashflow forecast, unscheduled obligations scheduler, paginated transaction drill-downs.
  - `GET /api/finance/profit-report`, `/details` (`finance.view`) — separated gross profitability and multi-currency cash flow, `last30` default period, equal-length prior comparison, incomplete-profitability indicators with known-cost subtotals & coverage %, `lossOnly`/`missingCostOnly` filters, revenue/cost/profit daily trend, paginated source-record drill-downs, and server-applied `policy` (`serviceProfitMode`: `'full' | 'revenue_only' | 'exclude'`, `serviceAuditEnabled`, `version`).
- **Finance Accounting & Audit Policy**:
  - `GET /api/finance/policy` (`finance.view` or `finance.policy.manage`) — read company singleton policy (`serviceAuditEnabled`, `serviceProfitMode`, `reportDefaults`, `version`, last editor metadata).
  - `PATCH /api/finance/policy` (`finance.policy.manage`) — update company policy with optimistic concurrency `version` (`409` on mismatch), validation against `serviceProfitMode='exclude'` + `reportDefaults.source='services'`, and immutable audit log append.
  - `POST /api/finance/policy/preview` (`finance.view` or `finance.policy.manage`) — compare current vs proposed `serviceProfitMode` profitability and unchanged cash flow for a chosen period before saving.
  - `GET /api/finance/policy/history` (`finance.view` or `finance.policy.manage`) — paginated immutable rule change history (`previousVersion`, `version`, `changedFields`, `previous`, `next`, `reason`, `authorName`, `changedAt`).
- **Historical Costing & Cost Audit**:
  - `ServiceCatalog` costing defaults (`costMethod: 'fixed' | 'time_rate'`, `fixedCost`, `hourlyCost`, `defaultDurationMinutes`) editable via `inventory.manage`, redacted unless `inventory.manage | finance.view`.
  - `Sale.lineItems[].requiresCostAudit` (redacted unless `finance.view`) — server-managed flag set on `product` lines added without a purchase price and on `service` lines added without calculated cost regardless of `serviceAuditEnabled` (explicit `0` is known). Remains `true` after completion so future corrections with a reason stay enabled; legacy records infer eligibility from saved unknown-cost markers or `costAuditLog` entries.
  - `PATCH /api/sales/:saleId/costs` (`(orders.manage | sales.manage) + finance.view`) — pre-payment and post-closure cost completion (`unitCost`/`fixedCost`/`hourlyCost`+`recordedMinutes`, optional `directExpenses`, `0` allowed) and reason-logged corrections (`reason` >= 2 chars when modifying/clearing a known cost) retaining immutable `costSnapshot`, `auditedCost`, `costAuditLog`, and `requiresCostAudit: true`. Service updates require `policy.serviceAuditEnabled === true` (`400` when disabled) and eligible `requiresCostAudit` status (`400` otherwise).
- **Private Scenarios**:
  - `GET/POST/PUT/DELETE /api/scenarios` — employee-private saved forecasting assumptions & filters (`warehouse` requires `inventory.manage`; `cashflow` requires `finance.view`; `ordersReport` requires the same permissions as the Orders Reports tab: `orders.view | orders.manage | repairs.execute | kanban.use | sales.manage | supplierOrders.view | supplierOrders.manage`). Max 50 scenarios per employee per domain. Domain comparison is case-insensitive and preserves the canonical camelCase `ordersReport`. `horizonDays` is 30, 60, or 90 (default 30). An `ordersReport` scenario stores `assumptions`: `{ kind: 'repairs'|'sales'|'procurement', mode: 'register'|'summary', filters, columns, columnsByKind, groupBy` (max two allowed fields), `sort: { sortBy, sortDir } }`.
