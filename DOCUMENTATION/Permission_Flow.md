# Permission Flow

Related: [SECURITY.md](./SECURITY.md) · [EMPLOYEES_SPEC.md](./EMPLOYEES_SPEC.md) · [API.md](./API.md) · [index](./README.md)

## Purpose
This document defines employee access rules for Project Goods. The source of truth is backend authorization; frontend visibility is only a convenience layer.

## Core Principles
- Every authenticated employee has a `role` and a list of string `permissions`.
- `owner` has backend bypass for all permission checks.
- `owner` must always retain `employees.manage`; the checkbox is locked in the UI and backend normalization re-adds it if a direct payload omits it.
- UI must hide unavailable actions, but backend must still return `401` or `403` when access is missing.
- Permissions are additive: a non-owner employee may do an action only when their explicit permission allows it.
- Existing employees are not auto-migrated. Their permissions update when an owner or allowed employee edits them.

## Roles And Default Permissions

Defaults are applied by backend when an employee is created or updated with an empty permissions list. In the employee form, changing `Role` also activates that role's default permission checkboxes so the visible checkboxes match the selected role.

| Role | Default permissions | Intent |
| --- | --- | --- |
| `owner` | all permissions | Full system owner and recovery role. |
| `manager` | `orders.view`, `orders.manage`, `orders.chat`, `supplierOrders.view`, `supplierOrders.manage`, `clients.manage`, `finance.cashboxes.view`, `finance.transactions.deposit` | Operational manager who can create/manage orders, supplier orders, add Live feed comments, and accept client payments. |
| `master` | `orders.view`, `orders.chat`, `repairs.execute` | Repair employee who can work with assigned repair flow and add Live feed comments. |
| `accountant` | `orders.view`, `supplierOrders.view`, `supplierOrders.manage`, `sales.manage`, full finance permissions | Finance role for accounting workspace, supplier-order flow, and cashbox operations. |
| `warehouse` | `orders.view`, `supplierOrders.view`, `supplierOrders.manage`, `inventory.manage` | Warehouse/stock operations including supplier-order receipt. |
| `sales` | `orders.view`, `sales.manage`, `clients.manage`, `finance.cashboxes.view`, `finance.transactions.deposit` | Sales employee who can sell and accept client payments. |
| `support` | `orders.view` | Basic read-oriented service role. |

## Permission Catalog

### Orders And Sales
| Permission | Allows |
| --- | --- |
| `orders.view` | View order/sale context where the UI exposes it. Also enough to set status `away` (status-only workspace patch). |
| `orders.manage` | Create and manage orders; used by order creation flows. |
| `orders.chat` | Add manual `Live feed` comments in order cards. System-generated timeline entries continue to come from the underlying order/payment/stock actions. |
| `supplierOrders.view` | View supplier orders and supplier-order information. |
| `supplierOrders.manage` | Create, edit, cancel, change status, and take supplier orders on charge. |
| `repairs.execute` | Be assigned/executed as repair master. |
| `sales.manage` | Manage sale-oriented workflows. |
| `kanban.use` | Use the repair Kanban tab (drag/move/master). Toggleable; not re-granted from role defaults after an explicit uncheck. |

### Clients And Inventory
| Permission | Allows |
| --- | --- |
| `clients.manage` | Manage clients and client-related records. |
| `inventory.manage` | Manage warehouse/stock-oriented workflows. |

### Finance
| Permission | Allows |
| --- | --- |
| `finance.view` | Open Accounting workspace, read transactions, reports, and supplier payment queue. |
| `finance.cashboxes.view` | Read active cashboxes, mainly for payment/refund forms outside Accounting. |
| `finance.cashboxes.manage` | Create, rename, deactivate, and reactivate cashboxes. Also create/update/delete finance categories and toggle category activity (same as currencies). |
| `finance.policy.manage` | Update company finance accounting & audit policy (`PATCH /finance/policy`). Granted to `owner` by default; `finance.view` grants read-only access to `/finance/policy`, `/finance/policy/preview`, and `/finance/policy/history`. |
| `finance.transactions.deposit` | Create deposit transactions, including accepting client payments from Orders. |
| `finance.transactions.withdraw` | Create withdraw transactions, including client refunds/returns. |
| `finance.transactions.transfer` | Transfer money between cashboxes. |
| `finance.supplierOrders.pay` | Pay supplier orders from Accounting queue and from the linked sale/order card `Supplier Order` tab. |
| `finance.supplierOrders.issueWithoutPayment` | Mark supplier orders as issued without payment (Accounting queue and linked sale/order card pay modal). |

### Employees
| Permission | Allows |
| --- | --- |
| `employees.manage` | Create, edit, and delete non-owner employees. |

### System
| Permission | Allows |
| --- | --- |
| `printForms.manage` | Edit print form templates in Settings (`Друковані форми` tab). Does not grant company, dashboard, or backup settings. |
| `system.backups.manage` | Manage backups in Settings (`Резервні копії` tab). Only owners can grant this permission. |

## Employee Management Rules
- `owner` can create, edit, and delete employees except deleting their own account.
- `owner` can create/edit `owner` accounts.
- `owner` can grant or revoke `employees.manage`.
- `owner` accounts cannot lose `employees.manage`.
- A non-owner with `employees.manage` can create, edit, and delete non-owner employees.
- A non-owner with `employees.manage` cannot:
  - create an employee with role `owner`,
  - edit an existing `owner`,
  - delete an existing `owner`,
  - grant `employees.manage`.
- Temporary Admin is the active `owner` account with username `admin`.
- Temporary Admin may be changed or deleted only after at least one other active employee has `employees.manage`.

## Backend Authorization Matrix

### Global Authentication

All `/api/*` routes except health, login, and invitation flows require a valid Bearer session. Middleware: `backend/src/shared/middleware/auth.ts`.

### Products
| Endpoint | Required access |
| --- | --- |
| `GET /products` | `orders.view`, `inventory.manage`, `supplierOrders.view`, `supplierOrders.manage`, or `finance.view`. |
| `GET /products/export` | `inventory.manage`. |
| All other `/products/*` mutations | `inventory.manage`. |

### Services
| Endpoint | Required access |
| --- | --- |
| `GET /services` | `inventory.manage`, `orders.view`, `orders.manage`, or `finance.view`. |
| All other `/services/*` mutations | `inventory.manage`. |

### Clients
| Endpoint | Required access |
| --- | --- |
| `GET /clients`, `GET /clients/:clientId/history` | `clients.manage`, `orders.view`, or `sales.manage`. |
| All other `/clients/*` mutations | `clients.manage`. |

### Sales / Orders
| Endpoint | Required access |
| --- | --- |
| `GET /sales` | `orders.view`, `sales.manage`, `repairs.execute`, `kanban.use`, `supplierOrders.view`, or `supplierOrders.manage`. |
| `POST /sales/stock-links` | Same read set as `GET /sales`. |
| `POST /sales`, `PUT /sales/:saleId`, `DELETE /sales/:saleId` | `orders.manage` for repair orders; `sales.manage` for product sales. |
| `PATCH /sales/:saleId/workspace` (comment-only) | `orders.chat`. Body `{ timeline: [newManualEntry], expectedUpdatedAt }`; appended without the version check, never overwrites history ([STATE_MANAGEMENT.md](./STATE_MANAGEMENT.md#sale-write-concurrency)). |
| `PATCH /sales/:saleId/workspace` (status-only to `away`) | Any sale-read permission: `orders.view`, `sales.manage`, `repairs.execute`, `kanban.use`, `supplierOrders.view`, or `supplierOrders.manage`. |
| `PATCH /sales/:saleId/workspace` (repair status/master-only) | `kanban.use` or `orders.manage`. |
| `PATCH /sales/:saleId/workspace` (other changes) | `orders.manage` or `sales.manage` by sale kind. |
| `PATCH /sales/:saleId/return-line-item-stock` | `orders.manage` or `inventory.manage`. Body includes `expectedUpdatedAt` (`409` before stock update). |

### Warehouse Settings
| Endpoint | Required access |
| --- | --- |
| `GET /warehouse-settings` | Authenticated session. |
| `PUT /warehouse-settings` | `inventory.manage`. |

### Demo Data
| Endpoint | Required access |
| --- | --- |
| `POST /demo/seed`, `/demo/seed/sales`, `/demo/seed/repairs` | `owner`; disabled when `NODE_ENV=production`. |

### Employees
| Endpoint | Required access |
| --- | --- |
| `POST /employees` | `owner` or `employees.manage`; owner-only constraints still apply. |
| `PUT /employees/:employeeId` | `owner` or `employees.manage`; owner-only constraints still apply. |
| `DELETE /employees/:employeeId` | `owner` or `employees.manage`; cannot delete self; owner deletion is owner-only. |

### Demo Data Erase
| Endpoint | Required access |
| --- | --- |
| `POST /demo/erase` | Temporary Admin only; creates a safety backup before erase. |
| `POST /demo/seed?kind=erase` | Temporary Admin only; legacy erase path with the same safety backup rule. |

### Finance
| Endpoint | Required access |
| --- | --- |
| `GET /finance/cashboxes` | `finance.cashboxes.view`, `finance.view`, `finance.orders.pay`, `finance.sales.pay`, or `employees.manage`. |
| `POST /finance/cashboxes` | `finance.cashboxes.manage`. |
| `PATCH /finance/cashboxes/:cashboxId` | `finance.cashboxes.manage`. |
| `GET /finance/currencies` | `finance.view`. |
| `POST /finance/currencies` | `finance.cashboxes.manage`. |
| `PATCH /finance/currencies/:currencyCode` | `finance.cashboxes.manage`. |
| `GET /finance/categories` | `finance.view`. |
| `POST /finance/categories` | `finance.cashboxes.manage`. |
| `PATCH /finance/categories/:categorySlug` | `finance.cashboxes.manage`. |
| `DELETE /finance/categories/:categorySlug` | `finance.cashboxes.manage`. Custom categories always delete; txs move to `other`. System `409`. |
| `GET /finance/transactions` | `finance.view`. |
| `POST /finance/transactions` with `type = deposit` | `finance.transactions.deposit`. |
| `POST /finance/transactions` with `type = withdraw` | `finance.transactions.withdraw`. |
| `POST /finance/transactions` with `type = transfer` | `finance.transactions.transfer`. |
| `PATCH /finance/transactions/:transactionId` | `finance.view`. (allows editing the note on active transactions) |
| `POST /finance/transactions/:transactionId/cancel` for `deposit` / `withdraw` / `transfer` | `finance.transactions.deposit` / `finance.transactions.withdraw` / `finance.transactions.transfer` respectively. |
| `GET /finance/report` | `finance.view`. |
| `GET /finance/profit-report` | `finance.view`. |
| `GET /finance/policy` | `finance.view` or `finance.policy.manage`. |
| `PATCH /finance/policy` | `finance.policy.manage`. |
| `POST /finance/policy/preview` | `finance.view` or `finance.policy.manage`. |
| `GET /finance/policy/history` | `finance.view` or `finance.policy.manage`. |
| `GET /finance/supplier-orders` | `finance.view`. |
| `POST /finance/supplier-orders/:supplierOrderId/pay` | `finance.supplierOrders.pay`. |
| `POST /finance/supplier-orders/:supplierOrderId/issue-without-payment` | `finance.supplierOrders.issueWithoutPayment`. |

### Cross-Module Finance Mutations
| Flow | Required access |
| --- | --- |
| Orders: accept client payment to cashbox | `finance.orders.pay` (for repair orders) or `finance.sales.pay` (for sales). Authorized cashbox from `allowedCashboxIds` required for non-owners. |
| Orders: refund client payment | `finance.transactions.withdraw`. Authorized cashbox from `allowedCashboxIds` required for non-owners. |
| `PATCH /sales/:saleId/return-line-item-serials` | `sales.manage` + `finance.transactions.withdraw`. Authorized cashbox from `allowedCashboxIds` required for non-owners. |
| Sales return flows that create finance withdraw transaction (`return`, `return-line-item`, `return-line-item-serials`) | `finance.transactions.withdraw`. Authorized cashbox from `allowedCashboxIds` required for non-owners. |
| Supplier-order fallback `POST /supplier-orders/:supplierOrderId/issue-without-payment` | `finance.supplierOrders.issueWithoutPayment`. |

### Allowed Cashboxes Authorization
- Non-owner employees can be configured with an explicit list of allowed cashboxes (`allowedCashboxIds`).
- In `EmployeeFormModal`, within the **Finance** permissions block, administrators select permitted cashboxes via `EmployeeCashboxMultiselect`.
- This control is configurable only when `finance.orders.pay` (`Pay orders`) or `finance.sales.pay` (`Pay sales`) is enabled (or if the employee role is `owner`).
- If an employee has no allowed cashboxes assigned, payment and refund modals show "No cashboxes available" and submitting is disabled.
- In backend authorization, `acceptPayment`, `refundPayment`, and return endpoints verify that non-owner employees only transact using cashboxes in their `allowedCashboxIds` (rejecting unauthorized cashboxes with `403`).
- Accounts with role `owner` bypass cashbox restrictions and always access all cashboxes.

### Supplier Orders
| Endpoint | Required access |
| --- | --- |
| `GET /supplier-orders` | `supplierOrders.view` or `supplierOrders.manage`. |
| `POST /supplier-orders` | `supplierOrders.manage`. |
| `PUT /supplier-orders/:supplierOrderId` | `supplierOrders.manage`. |
| `PATCH /supplier-orders/:supplierOrderId/favorite` | `supplierOrders.manage`. |
| `POST /supplier-orders/:supplierOrderId/cancel` | `supplierOrders.manage`. |
| `POST /supplier-orders/:supplierOrderId/take-on-charge` | `supplierOrders.manage`. |

### Sales / Orders
| Endpoint | Required access |
| --- | --- |
| `PATCH /sales/:saleId/favorite` for repair orders | `orders.manage` (requires `expectedUpdatedAt`). |
| `PATCH /sales/:saleId/favorite` for product sales | `sales.manage` (requires `expectedUpdatedAt`). |
| `DELETE /sales/:saleId` | `orders.manage` / `sales.manage` (requires `{ expectedUpdatedAt }` in body). |

### Settings
| Endpoint | Required access |
| --- | --- |
| `GET /settings` | Authenticated session (all active employees). |
| `PUT /settings` | `owner` only. |
| `PUT /settings/print-forms` | `owner` or `printForms.manage`. |

See also: [SECURITY.md](./SECURITY.md) for auth model and LAN deployment notes.

### Analytics, Orders Reports & Scenarios
| Endpoint | Required access |
| --- | --- |
| `GET /reports/warehouse`, `/details` | `inventory.manage`. |
| `GET /reports/orders/repairs`, `/details`, `/table/repairs`, `/table/repairs/export` | `orders.view`, `orders.manage`, `repairs.execute`, or `kanban.use`. |
| `GET /reports/orders/sales`, `/details`, `/table/sales`, `/table/sales/export` | `orders.view` or `sales.manage`. |
| `GET /reports/orders/procurement`, `/details`, `/table/procurement`, `/table/procurement/export` | `supplierOrders.view` or `supplierOrders.manage`. |
| `GET/POST /scenarios`, `PUT/DELETE /scenarios/:id` | Authenticated owner of the scenario; domain must be in the employee's allowed set (`inventory.manage` for `warehouse`, `finance.view` for `cashflow`, Orders Reports tab permissions for `ordersReport`). Max 50 per employee per domain. |

Finance fields on `GET /reports/orders/table/{repairs,sales}` and `/export` (`knownCost`, `knownProfit`, `marginPct`, `isIncomplete`, `missingCostCount`) are included only when the employee also has `finance.view`; they are omitted entirely otherwise. Procurement table/export responses never include finance fields.

## Frontend Visibility Rules
- Sidebar shows `Employees` when employee is `owner` or has `employees.manage`.
- Sidebar shows `Accounting` when employee is `owner` or has `finance.view`.
- Sidebar always shows `Main`.
- Sidebar shows `Orders` when employee is `owner` or has one of `orders.view`, `orders.manage`, `repairs.execute`, `sales.manage`, `supplierOrders.view`, `supplierOrders.manage`, `kanban.use`.
- Orders/Sales list status menu: status `away` is enabled for any employee who can see the row. Other statuses require `orders.manage` / `kanban.use` (repair) or `sales.manage` (sale).
- Sidebar shows `Clients & suppliers` when employee is `owner` or has `clients.manage`.
- Sidebar shows `Warehouse` and `Products & Services` when employee is `owner` or has `inventory.manage`.
- Sidebar shows `Settings` when employee is `owner` or has `system.backups.manage` or `printForms.manage`.
- Settings `Company` and `Dashboard` tabs require `owner`.
- Settings `Print forms` tab requires `owner` or `printForms.manage`.
- Settings `Backups` and `Database` tabs require `system.backups.manage`.
- Settings UI structure: [SETTINGS_SPEC.md](./SETTINGS_SPEC.md).
- Main `Erase all data` is visible only to Temporary Admin.
- Main product export is visible only to `owner` or employees with `inventory.manage`.
- Accounting cashbox settings gear is visible with `finance.view`, `finance.cashboxes.manage`, or `finance.policy.manage`. Create cashbox, edit cashbox, and archive/reactivate controls require `finance.cashboxes.manage`; updating accounting & audit policy requires `finance.policy.manage` (`finance.view` is read-only).
- Accounting direct operation buttons require their matching transaction permission:
  - Deposit: `finance.transactions.deposit`
  - Withdraw: `finance.transactions.withdraw`
  - Transfer: `finance.transactions.transfer`
- Accounting supplier-order payment action requires `finance.supplierOrders.pay`.
- Accounting supplier-order issue-without-payment action requires `finance.supplierOrders.issueWithoutPayment`.
- Linked sale/order card supplier-order pay icon requires `finance.supplierOrders.pay`; issue-without-payment in that modal requires `finance.supplierOrders.issueWithoutPayment`.
- Orders payment modal requires `finance.transactions.deposit`.
- Orders refund/return flows that return money require `finance.transactions.withdraw`.
- Cashbox list loading in payment/refund forms requires `finance.cashboxes.view` or `finance.view`.
- Orders `Supplier Order` tab requires `supplierOrders.view` or `supplierOrders.manage`.
- Orders `Information` tab (`ordersTab=supplierInformation`) is accessible when the employee has repair/sales order read access OR supplier-order read access; subviews enforce strict isolation:
  - **Repairs** (`GET /reports/orders/repairs*`): requires `orders.view`, `orders.manage`, `repairs.execute`, or `kanban.use`.
  - **Sales** (`GET /reports/orders/sales*`): requires `orders.view` or `sales.manage`.
  - **Procurement** (`GET /reports/orders/procurement*`): requires `supplierOrders.view` or `supplierOrders.manage`.
- Orders `Reports` tab (`ordersTab=ordersReports`) uses the same tab visibility and per-subview isolation as Information. No additional permission is introduced. Table and export endpoints are `GET /reports/orders/table/{repairs,sales,procurement}` and `/export`. Finance columns (`knownCost`, `knownProfit`, `marginPct`, `isIncomplete`, `missingCostCount`) appear only with `finance.view`, and only on the Repairs and Sales subviews (Procurement has none).
- Catalog service costing defaults (`costMethod`, `fixedCost`, `hourlyCost`, `defaultDurationMinutes`) require `inventory.manage` to write and (`inventory.manage` or `finance.view`) to read.
- Financial order line cost overrides (`unitCostOverride`, `fixedCost`, `hourlyCost`, `directExpenses`) and pre-payment/post-closure cost audit (`PATCH /sales/:saleId/costs` for eligible `product` lines and, when `serviceAuditEnabled` is enabled, eligible `service` lines) require BOTH `orders.manage` (repairs) / `sales.manage` (sales) AND `finance.view`; line cost fields (including `requiresCostAudit`) are redacted when `finance.view` is absent.
- Workspace updates that do not send `lineItems` (changing the master, saving notes, or posting Live feed / timeline chat) never require `finance.view`. Echoing unchanged cost fields (`costSnapshot`, `auditedCost`, `costAuditLog`) is also allowed without `finance.view`; only actual modifications of those fields require it.
- Private forecasting scenarios (`GET/POST/PUT/DELETE /scenarios`): scoped by `employeeId` and domain permission (`inventory.manage` for `warehouse`, `finance.view` for `cashflow`, Orders Reports tab permissions for `ordersReport`). Max 50 per employee per domain.
- Supplier-order create, edit, cancel, status change, and take-on-charge actions require `supplierOrders.manage`.
- Starred supplier-order state is visible with supplier-order read access, but changing the star requires `supplierOrders.manage`.
- Starred Orders/Sales state is visible with order read access; changing repair-order stars requires `orders.manage`, and changing product-sale stars requires `sales.manage`.
- Warehouse supplier-order-backed receipt rows require `supplierOrders.view` or `supplierOrders.manage` to load; receipt-order create/edit/cancel/take-on-charge actions require `supplierOrders.manage`.

## Maintenance Notes
- Backend and frontend permission lists must stay in sync:
  - backend: `backend/src/domain/employee/constants.ts`
  - frontend: `frontend/src/entities/employee/model/types.ts`
- Role defaults are normalized in backend parser logic:
  - `backend/src/shared/lib/parsers.ts`
- Frontend permission checks should use:
  - `frontend/src/entities/employee/model/permissions.ts`
- New money-moving flows must map to one of the finance transaction permissions before implementation.
