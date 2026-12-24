# Settings workspace

Related: [Permission_Flow.md](./Permission_Flow.md) · [PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md) · [BUSINESS_DASHBOARD.md](./BUSINESS_DASHBOARD.md) · [DATA_RETENTION.md](./DATA_RETENTION.md) · [UI_DESIGN_SYSTEM.md](./UI_DESIGN_SYSTEM.md) · [index](./README.md)

Admin page `page=settings`. Sidebar **Settings**. Host: `SettingsPanel`.

Print forms include **Invoice without VAT**, editable in the block builder.
Printed content and demo previews always use Ukrainian independently of the UI
language; see [Print Language](./PRINT_FORMS_SPEC.md#print-language-2026-11-07).
Invoice data sources and shared empty-table visibility rules are specified in
[PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md#invoice-without-vat-and-empty-sections-2026-11-07).

## UI entry points

| Piece        | File                                                                           |
| ------------ | ------------------------------------------------------------------------------ |
| Shell / tabs | `frontend/src/widgets/dashboard/ui/settings/SettingsPanel.tsx`                 |
| Company      | `CompanySettingsSection.tsx`                                                   |
| Dashboard    | `DashboardSettingsSection.tsx`                                                 |
| Print forms  | `PrintFormsSection.tsx` + `PrintFormBuilder.tsx`                               |
| Backups      | `BackupsSection.tsx`                                                           |
| Database     | `DatabaseReportSection.tsx`                                                    |
| Domain CSS   | `frontend/src/shared/styles/domains/settings.css`                              |
| Locales      | `frontend/scripts/settings-locale-en.json` / `uk.json` (merged into `locales`) |
| Piece        | File                                                                           |
| ------------ | ------------------------------------------------------------------------------ |
| Shell / tabs | `frontend/src/widgets/dashboard/ui/settings/SettingsPanel.tsx`                 |
| Company      | `CompanySettingsSection.tsx`                                                   |
| Dashboard    | `DashboardSettingsSection.tsx`                                                 |
| Print forms  | `PrintFormsSection.tsx` + `PrintFormBuilder.tsx`                               |
| Backups      | `BackupsSection.tsx`                                                           |
| Database     | `DatabaseReportSection.tsx`                                                    |
| Domain CSS   | `frontend/src/shared/styles/domains/settings.css`                              |
| Locales      | `frontend/scripts/settings-locale-en.json` / `uk.json` (merged into `locales`) |

## Tabs

| Tab         | Key         | Who sees it                    | Save button |
| ----------- | ----------- | ------------------------------ | ----------- |
| Company     | `company`   | `owner` (`canEditSettings`)    | Yes         |
| Print forms | `print`     | `owner` or `printForms.manage` | Yes         |
| Dashboard   | `dashboard` | `owner`                        | Yes         |
| Backups     | `backups`   | `system.backups.manage`        | No          |
| Database    | `database`  | `system.backups.manage`        | No          |
| Tab         | Key         | Who sees it                    | Save button |
| ----------- | ----------- | ------------------------------ | ----------- |
| Company     | `company`   | `owner` (`canEditSettings`)    | Yes         |
| Print forms | `print`     | `owner` or `printForms.manage` | Yes         |
| Dashboard   | `dashboard` | `owner`                        | Yes         |
| Backups     | `backups`   | `system.backups.manage`        | No          |
| Database    | `database`  | `system.backups.manage`        | No          |

Active tab is addressable via `settingsTab` (`/?page=settings&settingsTab=<tab>`) and stored in `localStorage` (`project-goods.settings-tab`). URL overrides `localStorage`; if an invalid or forbidden tab is requested, the first visible permitted tab is selected and the URL is normalized via `replaceState`.

Each tab renders as an `<a href>` link with `role="tab"` / `aria-selected` / `aria-controls` (supporting native “Open link in new tab”, middle-click, and Ctrl/Cmd+click; plain left-click switches in-app with `pushState`). Arrow Left/Right moves the active tab and focus. Settings page tabs use `.orders-tab` on the `.orders-page` shell. `PageHeader` (title, subtitle, and Save button) is located below the tab row, with a 12px gap under the tabs. Inner settings cards (`.settings-group`) remain inside the shell.

## Company

Two groups:

1. **Appearance** — service name in the topbar; table density (`html[data-ui-density]`, this browser only).
2. **Company identity** — name, ID, address, IBAN, e-mail, site. These fill print tokens `{{company}}`, `{{company_id}}`, `{{company_address}}`, `{{company_iban}}`, `{{company_email}}`, `{{company_site}}`. Tokens are shown as chips next to labels (not interpolated inside i18n strings).

Validation: name ≥ 2 characters; optional address/ID/IBAN use the shared client-field rules. Invalid fields disable **Save settings**.

## Dashboard

Server defaults for the home-page market/weather widget (`dashboardPreferences` in Mongo `settings`). Local widget-drawer overrides stay in `localStorage` (`project-goods.dashboard-widget-overrides`) and are **not** saved here.

Groups: widget visibility, exchange rates, weather. Rate chips are disabled when rates are off; weather location/provider/animation/forecast are disabled when weather is off.

## Print forms

Template picker lives in the section toolbar. Add / Duplicate are header actions. Block layout editing is described in [PRINT_FORMS_SPEC.md](./PRINT_FORMS_SPEC.md).

Manually written text in the builder supports inline **bold** / *italic* / underline through a B / I / U toolbar (uk: Ж / К / П) and Ctrl+B / I / U, stored as `**…**`, `*…*`, `__…__` markup in the template. Heading and Text fields are full width with Level / Weight / Align wrapping below; the textarea size is editor-only and not saved. Rules: [PRINT_FORMS_SPEC.md → Inline Text Formatting](./PRINT_FORMS_SPEC.md#inline-text-formatting-2026-11-10).

The shared **Template variables** picker in Heading, Text, and Barcode editors defaults to expanded and can be collapsed/expanded via its heading button (local UI state only; reopening the editor resets it). Rules: [PRINT_FORMS_SPEC.md → Collapsible Template Variables](./PRINT_FORMS_SPEC.md#collapsible-template-variables-2026-11-11).

Each template has **Show in print menu** checkboxes (Sale / Repair / Warehouse (product)) stored server-side as `printMenuVisibility`; absent = legacy (shown everywhere), empty = hidden from menus but kept in the constructor. Built-in **New Barcode (with bar)** / **(without bar)** default to Repair only. Rules: [PRINT_FORMS_SPEC.md → Print menu visibility](./PRINT_FORMS_SPEC.md#print-menu-visibility-2026-11-18), [→ New Barcode label](./PRINT_FORMS_SPEC.md#new-barcode-label-2026-11-18).

Phone variables print in Ukrainian local format `050-556-70-90` (country code removed, 3-3-2-2); foreign or unparsable numbers print as-is. Rules: [PRINT_FORMS_SPEC.md → Phone Print Format](./PRINT_FORMS_SPEC.md#phone-print-format-2026-11-18).

Stock labels (`Product barcode`) print only with the **saved** forms plus the employee's local overrides; there is no built-in fallback, and printing is blocked with `warehouse.print.settingsLoading` until settings are loaded. Unsaved builder changes do not affect printing. Rules: [PRINT_FORMS_SPEC.md → Saved Forms Only](./PRINT_FORMS_SPEC.md#saved-forms-only-2026-11-24).

Save writes template **content** to the API. Per-employee layout (margins, page/label size, orientation) is written to `project-goods.print-form-overrides.{employeeId}` only on **Save settings**.

## Backups

Create, download, delete, restore, restore-from-file. Confirm restore by typing `RESTORE`. Cards show status/type badges, size, author. Scheduled retention is ops policy in [DATA_RETENTION.md](./DATA_RETENTION.md).

- **Backup notices:** Success feedback for backup creation (`Backup created.`), archive deletion, and database restoration is delivered via scoped top-right toast notifications (`role="status"`, auto-dismissing after 4 seconds or on close button click).

## Database

Read-only Mongo health + collection sizes (`GET /api/system/db-health`, `GET /api/system/db-stats`). Collections table uses `table-card-stack` on tablet/phone.

## Persistence

| Surface                | Where                                                  | When          |
| ---------------------- | ------------------------------------------------------ | ------------- |
| Company + Dashboard    | `PUT /api/settings`                                    | Save          |
| Print content          | `PUT /api/settings` or `PUT /api/settings/print-forms` | Save          |
| Print layout overrides | `localStorage` per employee                            | Save          |
| Table density          | `localStorage`                                         | Immediate     |
| Active tab             | `project-goods.settings-tab`                           | Tab click     |
| Backups / Database     | own APIs                                               | Their buttons |
| Surface                | Where                                                  | When          |
| ---------------------- | ------------------------------------------------------ | ------------- |
| Company + Dashboard    | `PUT /api/settings`                                    | Save          |
| Print content          | `PUT /api/settings` or `PUT /api/settings/print-forms` | Save          |
| Print layout overrides | `localStorage` per employee                            | Save          |
| Table density          | `localStorage`                                         | Immediate     |
| Active tab             | `project-goods.settings-tab`                           | Tab click     |
| Backups / Database     | own APIs                                               | Their buttons |

## Adaptive

| Width | Settings behavior                                                   |
| ----- | ------------------------------------------------------------------- |
| Width | Settings behavior                                                   |
| ----- | ------------------------------------------------------------------- |
| >1024 | 2-col identity grid; print editor + sticky preview; backup card row |
| ≤1024 | Horizontal tab scroll; groups 1-col; db table stacks into cards     |
| ≤720  | Full-width header actions; backup actions wrap                      |
| ≤480  | 44px tabs; single-column KPIs                                       |
| ≤1024 | Horizontal tab scroll; groups 1-col; db table stacks into cards     |
| ≤720  | Full-width header actions; backup actions wrap                      |
| ≤480  | 44px tabs; single-column KPIs                                       |

CSS uses design tokens only (`domains/settings.css`). Light and dark themes follow `html[data-theme]`.
