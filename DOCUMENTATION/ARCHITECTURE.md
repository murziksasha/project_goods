# Architecture

Related: [PROJECT_STRUCTURE.md](./PROJECT_STRUCTURE.md) · [API.md](./API.md) · [STATE_MANAGEMENT.md](./STATE_MANAGEMENT.md) · [index](./README.md)

## Обзор

Project Goods организован как full-stack приложение из трех основных частей:

- React frontend для рабочего интерфейса
- Express backend с REST API под префиксом `/api`
- MongoDB как основное хранилище данных

## Общий поток данных

```text
Браузер
   |
   v
Frontend (React + Axios)
   |
   v
Backend API (Express routes)
   |
   v
Domain services
   |
   v
Mongoose models
   |
   v
MongoDB
```

## Repair Kanban

Канбан ремонтів — вкладка Orders (`ordersTab=kanban`), не окрема сторінка. Синхронізований із repair sales; статуси = стовпці (останній видимий — `away` після `paid`). Фільтр майстра на тулбарі — кілька coworker плюс «без майстра», і він іде в `GET /sales` (`masterIds`, `includeUnassignedMaster`). Orders і Sales лишаються на одному `assigneeId`. Деталі: [REPAIR_KANBAN_SPEC.md](./REPAIR_KANBAN_SPEC.md#master-filter-kanban-toolbar-only).

## Архитектура frontend

Frontend использует слоистую структуру, близкую к feature-sliced подходу:

- `app` инициализирует приложение
- `pages` определяют страницы верхнего уровня
- `widgets` собирают крупные бизнес-секции интерфейса
- `features` описывают пользовательские действия
- `entities` инкапсулируют доменные типы, API и UI-фрагменты
- `shared` содержит общие утилиты, стили и инфраструктуру

### Доступ к данным на frontend

- HTTP-запросы идут через Axios
- `VITE_API_URL` определяет base URL backend
- доменные API-модули лежат рядом с соответствующими сущностями

### Оркестрация состояния

Главной точкой композиции интерфейса сейчас выступает dashboard-страница. Она координирует:

- business home analytics (`AnalyticsHeroSection`) with custom date filtering, market/weather widget (preset cities Chornomorsk/Odesa, no geolocation), animated weather scenes, and per-user widget overrides; external data proxied by backend (`/api/market/rates`, `/api/weather/forecast`). See [BUSINESS_DASHBOARD.md](./BUSINESS_DASHBOARD.md).

- товары и продажи
- заказы на услуги
- сотрудников
- настройки
- финансовые действия
- уведомления и пользовательскую обратную связь

Активная вкладка dashboard синхронизируется с query-параметрами URL (`page`, `ordersTab`, `accountingTab`, `warehouseTab`, `catalogTab`, `clientsTab`, `settingsTab`, `employeesTab`, `saleId`, `createOrder`, `clientCard`). Это позволяет:

- обновить страницу через F5 и остаться в текущем разделе и табе, например `?page=warehouse&warehouseTab=receipts`;
- открывать любой верхнеуровневый таб любого из 7 разделов меню в новой вкладке браузера (правый клик → «Открыть в новой вкладке», средний клик, Ctrl/Cmd+клик), поскольку табы рендерятся как `<a href>` с чистым URL без открытых карточек/оверлеев;
- делиться и открывать deep-link на конкретную карточку заказа: `?page=orders&ordersTab=orders&saleId=<id>`;
- использовать кнопки браузера **Назад / Вперёд** внутри SPA без выхода на внешний сайт.

Навигация реализована через нативный **History API** (`pushState` + `popstate`), без React Router. Пользовательские переходы добавляют записи в стек истории; `replaceState` применяется только для login/logout, нормализации URL и permission-redirect. Модуль: `frontend/src/shared/config/routing.ts` (реэкспорт в `frontend/src/pages/dashboard/model/dashboard-navigation.ts`). Подробности: [BROWSER_NAVIGATION.md](./BROWSER_NAVIGATION.md).

Метка версии frontend-сборки (короткий git SHA + время сборки) показывается в левом сайдбаре под пунктом Settings только для авторизованных пользователей. Значения вшиваются при старте Vite / `vite build`; в Docker `GIT_SHA` передаётся через `npm run docker:up`. Подробности: [BUILD_VERSION_SPEC.md](./BUILD_VERSION_SPEC.md).

На вкладке заказов номер заказа и серийный номер устройства — точки входа в карточку заказа. Карточка показывает основную информацию, live feed (`timeline`), услуги, оплату и заметки. **Статус ремонта/продажи**, **timeline**, **paidAmount** и **paymentHistory** хранятся в MongoDB на документе `Sale` (не в localStorage). Optimistic concurrency: `expectedUpdatedAt` → 409 при конфликте; записи `Sale` атомарные (`findOneAndUpdate({ _id, updatedAt })`), `timeline` / `paymentHistory` — append-only (`$push`), live feed комментарии не перезаписывают историю. Правила: [STATE_MANAGEMENT.md → Sale write concurrency](./STATE_MANAGEMENT.md#sale-write-concurrency).

Прием оплаты через finance API (`deposit`/`refund`) пишет в кассу и обновляет `paidAmount` / `paymentHistory` заказа. localStorage на orders UI используется только для UI-preferences (фильтры, колонки, свёрнутые секции), не для бизнес-статусов.

Видимі вкладки orders workspace (`Orders` / `Kanban` / `Sales` / `Supplier Order` / `Information` / `Reports`) зберігаються на документі співробітника в MongoDB (`uiPreferences.hiddenOrdersTabs`) через `PATCH /api/auth/me/preferences` і не залежать від пристрою. Чекбокси в шестерні рядка вкладок показують лише вкладки, на які є права. Сайдбар / command palette Kanban від цього списку не залежить.

Печатные формы заказа выбираются из dropdown в модальном окне оплаты. Их шаблоны редактируются в разделе `Settings`, который расположен внизу основного меню. Содержимое шаблонов (блоки, заголовки, встроенные формы) хранится в MongoDB через `PUT /api/settings`. Персональная настройка layout (отступы, размер страницы/этикетки, ориентация) сохраняется по кнопке **Save settings** в `localStorage` per employee (`project-goods.print-form-overrides.{employeeId}`) и не пишется при каждом изменении поля. Подробнее: [PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md#content-margins-and-per-user-layout-storage).

## Архитектура backend

Backend собран по модульному практическому паттерну:

- `app.ts` настраивает Express, middleware и подключение роутеров
- `routes/` описывает HTTP-контракты
- `domain/*/service.ts` содержит прикладную логику и use cases (или barrel re-export)
- крупные домены `sale` / `finance` разложены на модули (`create`/`update`/`payment`…; `cashboxes`/`transactions`…)
- `domain/*/model.ts` определяет модели хранения
- `config/` отвечает за окружение и подключение к БД
- `shared/` хранит общие утилиты и тестовые данные

### Характеристики API

- REST API на JSON
- CORS управляется через `CLIENT_ORIGIN`
- ошибки централизованно обрабатываются middleware-слоем
- есть health endpoint для быстрой проверки окружения

## Доменные области

Текущая архитектура строится вокруг следующих областей:

- products
- clients
- sales
- employees
- settings
- finance
- demo data

## Хранение данных

- основное хранилище - MongoDB
- слой доступа построен на Mongoose
- для последовательностей и служебной генерации значений используется отдельный домен `sequence`
- политика удержания размера / бэкапов / будущего hot-cold: [DATA_RETENTION.md](./DATA_RETENTION.md)

## Локальная инфраструктура

`docker-compose.yml` поднимает MongoDB для локальной разработки.

Это дает простой локальный стек:

- не нужен внешний облачный сервис для старта
- backend подключается к базе через `MONGO_URI`

## Обработка ошибок

- validation errors и duplicate key ошибки возвращаются как `400`
- неожиданные ошибки возвращаются как `500`
- сервер логирует неожиданные backend-ошибки в консоль

## Сильные стороны текущей архитектуры

- хорошо разделены UI, transport layer и бизнес-логика
- backend уже разложен по доменам
- frontend структура подходит для постепенного роста
- локальный запуск остается легким

## Текущие архитектурные пробелы

- нет общей схемы валидации между frontend и backend (ad-hoc parsers)
- нет формального workspace-инструмента для монорепо
- импорт товаров из Excel на backend частично; product import UI ещё может быть ограничен
- multi-doc transactions: finance (cashboxes/txs), sale stock+write (`withOptionalMongoSession`), `paySupplierOrder` (finance+order), `mergeClients`, `takeOnChargeSupplierOrder` (products + supplier-order receipt status)
- list indexes: sale `{kind,saleDate}`, `{kind,status,saleDate}`, `{client,saleDate}`; product `{warehouseId,isActive}`, `{article}`; client `{createdAt}`, `{name}`
- shared helper: `shared/lib/mongo-session.ts` (no-op session when Mongo not connected — unit tests)
- list endpoints: supplier-order list is **read-only** (derived status refresh on startup + after writes for zero-total); catalog/device usage counts batch-loaded

## Backend practice (LAN)

- Domain services throw `HttpError` for expected 4xx; multi-doc money/stock paths use `withOptionalMongoSession` (`MONGO_REQUIRE_TRANSACTIONS` in production).
- Large domains split: `sale/*`, `finance/*`, `supplier-order/*`, `shared/lib/parse/*`.
- Sessions: hashed bearer tokens (`h1:` SHA-256), optional idle TTL (`AUTH_SESSION_IDLE_HOURS`).
- `GET /sales` supports optional filters (`kind`, dates, `limit`, …); see [API.md](./API.md).
- Security notes: [SECURITY.md](./SECURITY.md). Tests: [TESTING.md](./TESTING.md).

## Shared State Consistency (2026-05-06)

- Frontend keeps collection state in TanStack Query; `useDashboardPage` owns forms/filters.
- Sales list is compact; cards fetch `GET /sales/:id`. SSE `/api/events/stream` invalidates caches for other LAN users.
- Topbar shows Last sync timestamp to visualize data freshness.
- Full rollout plan is tracked in [STATE_MANAGEMENT.md](./STATE_MANAGEMENT.md).


## Catalog Products Architecture Update (2026-05-09)

- New backend domain: `catalog-product`.
- New route module: `routes/catalog-product.routes.ts`.
- New frontend entity: `entities/catalog-product`.
- `ProductCatalogPanel` now has an additional tab: `Products`.
- `Products` tab reads from `catalog-products` collection (MongoDB) and is independent from warehouse `products` and `client-devices`.
- Auto-sync rule: on create/update/workspace save for sales/orders, backend extracts product-like names and upserts them into `catalog-products`.

## Warehouse Query Cache Update (2026-06-03)

- Frontend query keys now include `supplierOrders` and `warehouseSettings`.
- Supplier-order and warehouse-settings API modules expose TanStack Query hooks next to their raw Axios functions.
- `WarehousePanel` treats supplier orders and warehouse settings as server state owned by the query cache.
- Warehouse UI state such as active tab, filters, selected rows, modals, drafts, and manual receipt rows remains local component state.
