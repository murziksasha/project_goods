# Employees Module

Related: [Permission_Flow.md](./Permission_Flow.md) · [SECURITY.md](./SECURITY.md) · [index](./README.md)

The Employees section (`page=employees`) is available to `owner` and employees with `employees.manage`. It combines team management and performance analytics.

## UI entry points

- Page host: `frontend/src/pages/dashboard/ui/DashboardPage.tsx`
- Tabs wrapper: `frontend/src/widgets/dashboard/ui/settings/EmployeesPanel.tsx`
- Team management tab: `frontend/src/widgets/dashboard/ui/settings/EmployeeManagementPanel.tsx`
- Create/edit modal: `frontend/src/widgets/dashboard/ui/settings/EmployeeFormModal.tsx`
- Information tab: `frontend/src/widgets/dashboard/ui/settings/EmployeeInformationPanel.tsx`
- Analytics engine: `frontend/src/widgets/dashboard/model/employee-information.ts`

## Tabs

| Tab | Key | Purpose |
| --- | --- | --- |
| Employees | `employees` | Create, edit, delete employees and manage permissions |
| Information | `information` | Business report with KPIs, charts, and sortable table |

Active tab is addressable via `employeesTab` (`/?page=employees&employeesTab=<employees|information>`) and persisted in browser `localStorage` (`project-goods.employees-active-tab`). URL overrides `localStorage`. Each tab renders as `<a href>` (supporting native “Open link in new tab”, middle-click, Ctrl/Cmd+click, and Back/Forward history).

### Layout

The Employees section uses the `.orders-page` shell with `.orders-tabs` and `.orders-tab`. The Team management tab renders as an inner `.panel` white card inside this shell. Outer padding of `.warehouse-information` is zeroed specifically under `.employees-panel` (`.employees-panel .warehouse-information { padding: 0; }`) so its first block lines up with the Team card edge while retaining inner KPI padding and gaps.

## Employee list

`EmployeeManagementPanel` is a header + filtered card list. Create/edit lives in `EmployeeFormModal` (not an inline form below the list).

- **Header:** `PageHeader` with active/inactive counts and **Add employee**
- **Toolbar:** search (name, login, email, phone, localized role), role filter, status filter (`all` / `active` / `inactive`)
- **Cards:** name (opens edit), localized role badge (`StatusBadge`), inactive badge, current-user chip; labeled login / email / phone (`PhoneNumber`)
- **Actions:** Edit / Delete with current permission rules; clicking the card opens edit when allowed

### Inactive badge

Inactive employees show an inline badge after the employee name:

- CSS class: `catalog-inactive-badge` (same pattern as catalog and warehouse inactive entities)
- i18n key: `employees.list.inactiveBadge`
- The separate status line (`Active` / `Inactive`) is not duplicated under the name

### Localized roles and permissions

Role names and permission checkboxes use i18n keys, never raw IDs:

- `employees.roles.<role>`
- `employees.permissions.<permission>` (nested JSON, e.g. `orders.view`)

### Allowed cashboxes configuration

In `EmployeeFormModal`, within the **Finance** permissions block:

- An interactive multi-select dropdown (`EmployeeCashboxMultiselect`) allows selecting which cashboxes the employee may access for deposits and refunds.
- Includes a "Select all cashboxes" toggle and individual cashbox checkboxes.
- The control is disabled with a descriptive hint if neither `finance.orders.pay` (`Pay orders`) nor `finance.sales.pay` (`Pay sales`) is granted (and the role is not `owner`).
- If an employee has no assigned cashboxes, payment and refund modals show "No cashboxes available" and submit is disabled.
- Non-owner employees cannot process payments or refunds with unassigned cashboxes (`403` returned by API).
- Accounts with role `owner` bypass cashbox restrictions and always access all cashboxes.

## Master assignment rules

Inactive employees must not be assignable as repair master:

- **Frontend**: `CreateOrderCard` and `OrderDetailCard` filter master options with `employee.isActive === true` and repair rights (`role === 'master'` or `repairs.execute`)
- **Kanban toolbar**: the master filter menu uses that same active list and does not add inactive employees. An order that is still assigned to an inactive person is excluded from **Without master**. Spec: [REPAIR_KANBAN_SPEC.md](./REPAIR_KANBAN_SPEC.md#master-filter-kanban-toolbar-only).
- **Backend**: `resolveEmployee()` in `backend/src/domain/sale/service.ts` rejects inactive `masterId` with `masterId employee not found or inactive.`

## Information tab

The Information tab follows the same interaction model as Warehouse Information and Accounting Information:

### Summary KPIs

Rendered with `.analytics-kpi-board` (revenue as hero money cards, counts as volume cards):

- Active employees
- Orders in selected period
- Repairs in selected period
- Sales in selected period
- Sales revenue
- Repairs revenue

### Scope

Information always shows **active employees only** (`isActive === true`). Inactive team members are managed on the Employees tab but are excluded from analytics rows, charts, and export.

Each row represents one named employee (name + login) with individual achievements for the selected period.

### Views

| View | Attribution | Primary metrics |
| --- | --- | --- |
| Achievements (default) | per employee | orders created, repairs as master, completed repairs, sales, sales revenue, repairs revenue, latest activity |
| Orders created | `sale.manager.id` | order count, revenue, latest activity |
| Repairs | `sale.master.id` on `kind=repair` | repair count, completed count, revenue, latest activity |
| Sales | `sale.manager.id` on `kind=sale` | sale count, revenue, average ticket, latest activity |

Completed repairs use final statuses: `issued`, `issuedWithoutRepair`, `clientRejected`, `paid`. Parking status `away` is **not** completed.

### Period presets (header)

The Information header mirrors the business home period controls:

- **Whole** — all-time metrics for current active employees (default on first load)
- **Today**
- **This month**, **Last month**, **This year**, **Last year**
- **Date** — custom `dateFrom` / `dateTo` range; overrides preset highlight until cleared (Clear resets to Today)

Preset ranges are applied to `sale.saleDate` (fallback `sale.createdAt`), same as Main analytics. Shared period logic lives in `frontend/src/widgets/dashboard/model/stats-period.ts`. Custom Date clear resets to Whole.

### Filters and sorting

- Search by name, role, login, email, phone
- Role filter (all roles + each `EmployeeRole`, localized labels)
- Achievements sort: orders created / repairs / sales / revenue / latest activity
- Detail views sort: count / revenue / latest activity
- Direction: ascending / descending

### Charts

Both analytics chart blocks are independently collapsible using `AnalyticsSectionCard` (`variant="finance"`):
- `employees-top-performers`: Horizontal distribution bars for top 8 performers (share vs leader; `finance-info-panel-wide`).
- `employees-top-three`: Vertical bar chart for top 3 comparison (`finance-info-panel`).

Default state is expanded on first visit. Subsequent collapse states persist per employee in browser `localStorage` under `project-goods.analytics-collapsed-sections.<employeeId>`. Collapsing conceals the eyebrow, subtitle, and body instantly without unmounting (`hidden`), retaining component state and performance metrics without reflow animations. Part of the platform-wide total of 34 collapsible analytics cards.

### Table and export

- Full table without pagination (active employee count is expected to stay small)
- Achievements table lists every active employee, including those with zero activity in the period
- Export to Excel (`.xlsx`) with active filters and current view columns

## Data source

Information analytics are computed on the frontend from dashboard state:

- `allEmployees`
- `sales`

No dedicated backend analytics endpoint is required.

## Employee deletion and metrics retention

Deleting an employee is permanent. Their performance metrics must not survive in analytics or operational links.

When `DELETE /employees/:employeeId` succeeds, backend `purgeEmployeeOperationalLinks()` runs **before** the employee document is removed:

| Data | Cleanup |
| --- | --- |
| Sales `manager` | set to `null`, `managerSnapshot` removed |
| Sales `master` | set to `null`, `masterSnapshot` removed |
| Sales `issuedBy` | set to `null`, `issuedBySnapshot` removed |
| Warehouse administrators | row with matching `employeeId` removed |

Effects:

- Information tab rows/charts/export never show a deleted employee (rows are built only from the current active employee list).
- Historical orders/sales no longer attribute manager/master/issued metrics to the deleted account after cleanup.
- Frontend refreshes sales after delete so Information and order cards reflect cleared attributions immediately.

Implementation: `backend/src/domain/employee/service.ts` (`purgeEmployeeOperationalLinks`, `deleteEmployee`).

## Permissions

See [Permission_Flow.md](./Permission_Flow.md) for employee management authorization rules.