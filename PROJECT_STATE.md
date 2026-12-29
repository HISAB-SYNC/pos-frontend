# Project state

## Current status
Completed Multi-Debt Selection and "Pay All at Once" settlement across both backend (`pos-backend`) and frontend (`pos-frontend`). Merchants can settle all open debt vouchers in one click or select specific vouchers via checkboxes across Customer Ledger modals, Customer History drawers, and the All Debts table with atomic batch backend synchronization.

## Decisions made
- **Vercel copy shows a "moved" page (branch `feat/vercel-moved-page`, not pushed)**:
  - `src/proxy.ts` rewrites every page to `/moved` when `VERCEL=1`; the VPS build is unchanged and `/moved` is a 404 there.
  - The page links to `https://pos.andalustech.et` and lists any offline sales left in that browser (read-only).
  - Older Vercel deployment and preview links still serve the old app until deleted.
- **Backend Batch Payment Endpoint (`pos-backend`)**:
  - In [src/routes/debtRoutes.js](file:///home/muhammed/Projects/pos-backend/src/routes/debtRoutes.js), mounted `POST /shops/:shopId/debts/batch-payments` authorized for `OWNER`, `ADMIN`, and `SALES` (placed before `/:id/payments` parameter route).
  - In [src/controllers/debtController.js](file:///home/muhammed/Projects/pos-backend/src/controllers/debtController.js), implemented `handleBatchPayment`.
  - In [src/services/debtService.js](file:///home/muhammed/Projects/pos-backend/src/services/debtService.js), implemented `recordBatchDebtPayments(shopId, data)` in an atomic `prisma.$transaction`. Settles open vouchers via FIFO or targeted `debtIds`, creates `DebtPayment` records, updates voucher status (`PAID`/`PARTIAL`), and invokes `recomputeCustomerDebtBalance(tx, customerId)`.
  - In [tests/customers_debts_dashboard.test.js](file:///home/muhammed/Projects/pos-backend/tests/customers_debts_dashboard.test.js), verified with automated tests; all suites in backend passed 100% cleanly.
- **Frontend Batch Debt Settlement & Selection UI (`pos-frontend`)**:
  - In [endpoints.ts](file:///home/muhammed/Projects/pos-frontend/src/lib/api/endpoints.ts), registered `API_ENDPOINTS.shops.debtBatchPayments`.
  - In [app-data.ts](file:///home/muhammed/Projects/pos-frontend/src/lib/api/app-data.ts):
    - Exported top-level `normalizeDebt` and ensured `getDebts` keeps `store.debts` synchronized with live data.
    - Updated `recordDebtPayment` to accept candidate debts and calculate exact per-voucher FIFO payment allocations across all targeted vouchers, preventing single-voucher payment monopolization.
    - Added resilient individual endpoint settlement fallback when connecting to Render instances without the batch endpoint, updating every settled voucher to `PAID` or `PARTIAL` with payment installments.
  - In [debts/page.tsx](file:///home/muhammed/Projects/pos-frontend/src/app/(dashboard)/debts/page.tsx):
    - In `ReceivePaymentModal` and `BatchSettleModal`, pass the exact selected voucher records into `recordDebtPayment`.
    - Implemented optimistic UI updates in `onSuccess` so all selected vouchers immediately switch status to `PAID` and customer balances update instantly before `loadData()` re-syncs.
- **Landing Page Swiss Minimalist Redesign & Hero Polish**:
  - In [landing-page/page.tsx](file:///home/muhammed/Projects/pos-frontend/src/app/landing-page/page.tsx), overhauled layout adhering strictly to `/ui-style` and `/anti-ai-look`: replaced centered AI-cliché hero and radial glowing color blobs with an asymmetric 12-column Swiss grid, calibrated architectural dot-matrix coordinate canvas, removed overlapping floating badges, focused `#5B4FE9` indigo terminal backlight pedestal, smooth entrance and hover micro-animations, flat hairline dividers, and structured 4-column operational ledgers.
  - In [dashboard-preview.tsx](file:///home/muhammed/Projects/pos-frontend/src/components/landing/dashboard-preview.tsx), aligned terminal simulation with deep neutrals, `#5B4FE9` highlights, tactile click micro-feedback, item-add count animations, and clean typography.
- **Settings & Profile Rework**:
  - In [settings/page.tsx](file:///home/muhammed/Projects/pos-frontend/src/app/(dashboard)/settings/page.tsx), connected personal information updates (`name`, `email`) and password changes (`currentPassword`, `newPassword`) to `PATCH /auth/profile`.
  - Added multi-shop selector and configuration editor for shop owners calling `PATCH /shops/:id`.
- **Credit Sales Itemization**:
  - In [pos/page.tsx](file:///home/muhammed/Projects/pos-frontend/src/app/(dashboard)/pos/page.tsx), `executeSale()` persists purchased credit goods into `pos_credit_debt_items`.
  - In [debts/page.tsx](file:///home/muhammed/Projects/pos-frontend/src/app/(dashboard)/debts/page.tsx), rendered itemized goods cards with item name, quantity badge (`2x`), unit price, and line total.

- **Debt Page UX/UI Redesign & Swiss Minimalist Polish (`debts/page.tsx`)**:
  - Overhauled `ReceivePaymentModal` into a compact 2-column responsive layout with real-time FIFO allocation preview (`[Fully Paid ✓]`, `[Partial]`, `[Unchanged]`), quick tender chips (`Cash`, `Telebirr`, `CBE Bank`, `Card`), and credit utilization indicator.
  - Implemented Customer Debt Ledger (Tab 1) inline expandable voucher peek with credit health bar, overdue age calculations (`Xd OVERDUE`), oldest due date indicators, and prominent "Pay All" primary actions.
  - Added interactive column sorting and actionable aging filters (`All Debts`, `Overdue`, `Due This Week`, `Pending`, `Partial`, `Settled`) to Tab 2.
  - Enhanced `CustomerDebtHistoryModal` with an "Unpaid Only" toggle and formatted SMS/WhatsApp statement export to clipboard.
  - Fully retired legacy neon lime `#c0e763` across the board, replacing with deep zinc-950, emerald status indicators, and indigo `#5B4FE9` accents.

- **Global Design System Migration to Electric Indigo (`#5B4FE9`)**:
  - Fully updated `.agents/skills/ui-style/SKILL.md` and `src/styles/globals.css` with Electric Indigo tokens (`#5B4FE9`, HSL `245 78% 61%`, hover `#4D40D9`, white text).
  - Cleaned all legacy neon lime (`#c0e763`, `#b0d952`, `#f3fad9`, `#5c7f12`) across every file in `src/`:
    - Layout components: `dashboard-sidebar.tsx`, `dashboard-header.tsx`, `notifications-panel.tsx`, `shop-switcher.tsx`, `andalus-mark.tsx`, `dashboard-widgets.tsx`, `auth-shell.tsx`.
    - Dashboard pages: `debts`, `orders`, `products`, `customers`, `inventory`, `reports` (including SVG chart stops), `expenses`, `notifications`, `dashboard`, `pos`, `users`.
    - SuperAdmin pages: `admin/dashboard`, `admin/shops`, `admin/users`.
    - Auth & Utilities: `login`, `not-found.tsx`.
  - Enforced Swiss Minimalist principles: deep `zinc-950` primary actions, `#5B4FE9` accent rings and chips, emerald reserved strictly for operational success (e.g. Paid, In-Stock, Settled).
  - Verified 0 remaining lime occurrences across `src/` and verified with `npm run typecheck` (0 errors).

- **Dark Fill Token Migration (`zinc-950` → `slate-900`)**:
  - Replaced all filled dark backgrounds (buttons, icon badges, active tabs, floating bars) from `zinc-950`/`zinc-900` to `slate-900`/`slate-800` (`#0F172A`) globally across all TSX files.
  - Rationale: `slate-900` has subtle blue-gray undertones that harmonize with Electric Indigo (`#5B4FE9`); pure `zinc-950` created a harsh neutral clash against the purple-blue hue.
  - Text colors (`text-zinc-950`), light borders, and surface backgrounds remain zinc (correct for white-surface contexts).
  - Verified 0 remaining `bg-zinc-950` / `bg-zinc-900` fill occurrences and `npm run typecheck` passed with 0 errors.

- **UI Adjustments Batch 1 (branch `muhammed-update`, committed, not pushed)**:
  - Removed header and sidebar quick-search bars (Ctrl/⌘K palette shortcut still works via `command-palette.tsx`).
  - Dashboard KPI period cards now default to `TODAY`.
  - Added `src/hooks/use-dismiss.ts`; Filters dropdowns on expenses/customers/suppliers/orders/products close on outside click and Escape.
  - Removed tax rate field/card from Settings and onboarding; removed Alert Rules card and "Automated Business Alert Rules" section from Settings.

- **UI Adjustments Batch 2 (branch `muhammed-update`, committed, not pushed)**:
  - Dashboard Top Selling / Low Inventory cards capped at 5 rows with "See more"; new pages `/dashboard/top-selling` and `/dashboard/low-inventory` (sidebar keeps Dashboard active on nested routes).
  - POS (lg+): layout locked so only the product grid scrolls; category pills scroll sideways with a mouse wheel (`src/hooks/use-horizontal-wheel.ts`).
  - Debts: sortable headers on the customer ledger (default biggest balance first), nested voucher table and the two extra columns on All Debts (shared `SortableTh` in `debts/page.tsx`).
  - Reports: shared period helpers in `src/lib/utils/report-range.ts`; new `/reports/top-selling` and `/reports/top-customers` pages (customers computed from `getSales` because the analytics API caps top lists at 5); Sales tab cards show 5 rows + "See more".
  - New Debt report tab (`components/reports/debt-report.tsx`, `lib/utils/debt-report.ts`): computed on the frontend from `getDebts` (backend has no debt report/date filter); presets, status filters, per-debt or per-customer view, Print/PDF and Excel.
  - Not visually tested in the browser yet (no login/backend in this session).

- **UI Adjustments Batch 3 (branch `muhammed-update`, committed, not pushed)**:
  - Dashboard Top Selling card filled from the all-time product report (up to 8 rows, Revenue column, "See N more"); falls back to the overview's 4 rows. Quantities formatted with `formatQuantity`.
  - Reports: removed `-mb-2` that let KPI cards cover the period label (debt + product reports).
  - `<main>` uses `overflow-x-clip` (was `hidden`, which broke `position: sticky` in pages).
  - POS < lg: title/search/pills stick under the app header, title row wraps, product grid columns use container queries (`@lg` 3, `@3xl` 4), product card footer wraps on narrow cards.

- **Batch 4: pagination + Products merged into Inventory (branch `muhammed-update`, committed, not pushed)**:
  - Shared pager `src/components/shared/table-pagination.tsx` (`usePagination` resets to page 1 when the list length changes; `TablePagination`; `isOnPage` for print-all tables). Used by every list table: customers, expenses, orders, suppliers, notifications (server paging), debts (ledger + all debts), staff + audit log, funds ledger, stock log, full top-selling/low-inventory/top-customers pages, debt + product reports (print still shows all rows), admin requests/shops/users.
  - Products page merged into `/inventory` (tabs Products / Categories, KPI cards, status pills incl. Expired, sortable columns, Adjust stock + Edit + Delete per row, offline cache/queue kept). Modals live in `src/components/inventory/` (`product-modals`, `category-modals`, `product-badges`, `stock-adjust-modal`).
  - Edit Product no longer changes stock (read-only + "Adjust stock" link) so every stock change is logged.
  - Cashiers (SALES) can open `/inventory` read-only (no KPIs, value, cost, actions, categories). `/products` redirects to `/inventory`; notification links use `?status=low|expiring|expired`; command palette and dashboard "Add product" use `?add=1`.
  - Not browser-tested yet (pane has no login); pages compile on the dev server.

- **Batch 5: full multi-language support, English · Amharic · Afaan Oromo (branch `muhammed-update`, committed, not pushed)**:
  - Foundation: `Language = "en" | "am" | "om"` (`src/stores/language-store.ts`), per-area message files in `src/lib/i18n/messages/` (en is the source of truth, key falls back to English), `useT()` (`t(key, vars)`, plurals with `t.n`), `useFormat()` (dates/numbers; normal calendar, translated month names), 3-way `LanguageSwitch` (also on login, landing, 404, onboarding).
  - Tools: `npm run i18n:check` (missing keys / wrong placeholders) and `npm run i18n:export` (writes `i18n-review.csv`, git-ignored, for a native reviewer).
  - Every shop-app screen is converted (shell, auth, landing, settings, POS, dashboard, inventory, orders, customers, debts, suppliers, expenses, funds, reports incl. PDF/Excel headers, users, notifications). Super-admin pages stay English by decision. About 2,040 keys.
  - Backend text: `src/lib/i18n/backend-match.ts` maps ~100 known API errors and the notification templates to keys; `src/lib/api/client.ts` translates `ApiError.message` (original kept in `rawMessage`, used by login's pending-approval check); notifications panel/page use `useBackendText()`. Unknown messages stay English.
  - Amharic and Afaan Oromo wording is an AI draft: needs native review before release. Shop language setting (Settings) only offers en/am because the shop API only accepts those.
  - Not yet clicked through signed in (all 3 languages on login/landing render); check for English left over and text that is cut off.

- **Batch 6: Funds page redesign (branch `muhammed-update`, committed, not pushed)**:
  - Same data and calculations (no backend change); new layout: money now + account tiles + "you owe suppliers" reminder (`balance-overview.tsx`), tabs Activity (default) / Summary / Suppliers; old `?tab=ledger|overview` links still work.
  - Activity (`activity-list.tsx`): day-grouped list with arrow icons (down-left green = in, up-right red = out, swap = moved between own accounts), friendly titles (server labels are translated by pattern), one line per transfer (`src/lib/utils/funds-activity.ts`, unit-tested), chips All/Money in/Money out/Moved, filter popover (type, account, dates with quick chips), CSV export unchanged. `ActivityPanel` takes the records as props.
  - Summary (`summary-panel.tsx`): money in / money out lists with bars and always-visible descriptions, In − Out = Left; Suppliers (`suppliers-owed.tsx`): card per supplier with Pay and foldable restocks; new `add-money-modal.tsx` (owner money / already there) using the existing `addMoneyToAccount` API.
  - Checked with sample data only (activity list + balances in all 3 languages and phone width); not yet seen with real data or after a real Add money / Pay / Move.

- **Batch 7: supplier debts moved to Suppliers; Funds made task-first (branch `muhammed-update`, committed, not pushed)**:
  - Suppliers page: "You owe suppliers" card + Pay a supplier, count, paid in last 30 days; chips All / Owe money / Settled (`?filter=owed` opens Owe money); 4-column list (supplier, contact, you owe, actions with a ⋯ menu); suppliers owed money but typed in by name only (not in the supplier list) are shown in an amber group with Pay and "Add to suppliers" (this was a gap: they were unreachable on this page before). Row click opens `components/suppliers/supplier-detail-panel.tsx` (contact, owed restocks, payments, Pay, Edit/Delete).
  - Funds: no tabs and no supplier tab/pay button; a quiet "Owed to suppliers … Open Suppliers" link; `/funds?tab=suppliers` redirects to `/suppliers?filter=owed`; dashboard card link updated. Compact balances, `period-bar.tsx` (Today / 7 days / This month / All time / Custom, default 7 days) with In / Out / Net (tap In/Out filters the list), expandable breakdown per type (`breakdown-panel.tsx`), then the Activity list. Period totals come from the loaded records, from the summary for all time, or per-type server totals when a period has more than 500 records (`use-funds-entries.ts`, `lib/utils/funds-period.ts` with tests).
  - Seen only with sample data (preview pages, since removed) in 3 languages and phone width; not yet with real data.

- **Batch 8: supplier page, type-ahead supplier field, name-only fix (frontend branch `muhammed-update`, backend commit on `pos-backend` `main`; neither pushed)**:
  - Supplier page `/suppliers/[id]` (name, contact, You owe + Pay, unpaid restocks, payments, Edit/Delete); list rows link to it; `/suppliers/unlisted?name=…` shows debts of a name that is not in the supplier list (with "Add to suppliers"). The side panel is gone. Supplier forms (`components/suppliers/supplier-modals.tsx`) keep only name + one contact text because the server stores only those (product line, return policy, email, on-the-way and logo were never saved and are hidden).
  - Restock form: `components/suppliers/supplier-combobox.tsx` (type to see suppliers starting with the text, then containing it; "Add … as a new supplier"); a new name is created as a real supplier when the restock is saved (`lib/utils/supplier-match.ts`, tested).
  - Backend commit `5b0878d` (not pushed/deployed): `createSupplier` links earlier name-only restocks and payments with the same name (case-insensitive) to the new supplier; test added to `tests/funds.test.js` (NOT run: `.env` points at the live database); read-only dry run for Meto Birr: adding ahmed baltina links 2 restocks, metrigya miyameta 1, New sales 1 restock + 1 payment. Until deployed, "Add to suppliers" does not move old name-only debts.
- **Batch 9: loading skeletons and phone layouts (committed locally, not pushed)**: `components/shared/skeletons.tsx` has page-shaped placeholders (`TablePageSkeleton`, `DashboardSkeleton`, `FundsSkeleton`, `DetailPageSkeleton`, `PosSkeleton`, `ListSkeleton`, `CardsSkeleton`, `TableSkeleton`) with screen-reader "Loading". `LoadingState` now renders the generic table-page skeleton. Used on dashboard, POS, Funds, Debts, Reports, Users, Inventory, Suppliers (list and detail), and in-table/list loading of customers, expenses, orders, notifications, reports, stock log, activity list and Pay modal. Suppliers list and detail show cards on phones instead of tables. Skeletons were seen at 375px for Funds, table pages and POS; other tables (inventory, orders…) still scroll sideways on phones.
- **Batch 9b: phone-width pass (committed locally, not pushed)**: checked every page at 375px while signed in (shop "Apex two"). Inventory, Orders, Customers, Expenses show one card per row on phones (tables from `sm:` up). Debts (both tables), Users (both), Dashboard top-selling / low-inventory hide secondary columns on phones with `max-sm:[&>thead>tr>:nth-child(n)]:hidden` classes. Summary-card grids are two per row on phones. Not seen with real rows: Orders cards (shop has no sales this month), Debts expanded rows, Users audit log. Sorting by column header is not available on phone cards.
- **Flexible Pricing & Bargaining (frontend + `pos-backend`, uncommitted)**:
  - Backend (`pos-backend`): added `Shop.allowPriceOverride` (defaulted by `businessType` preset via `getDefaultPriceOverride`, e.g. `true` for hardware/construction/wholesale, `false` for retail/grocery) and `SaleItem.originalPrice`; updated `PATCH /shops/:id` to allow `OWNER` and `ADMIN` (restricted to `allowPriceOverride` for `ADMIN`, `403` for `SALES` or owner-only fields); updated `createSale` and `syncOfflineSales` in `saleService.js` to honor `item.unitPrice`, record `originalPrice`, and enforce `SALES` guardrails (disabled when `allowPriceOverride=false`, blocked below `costPrice`). Verified with `tests/flexible_pricing.test.js` (passed).
  - Frontend (`pos-frontend`): added `allowPriceOverride` preset in `onboarding/page.tsx`, `OWNER`/`ADMIN`-only toggle in `settings/page.tsx` (hidden from `SALES`), universal cart item `PriceOverrideModal` in `pos/page.tsx` (with cashier below-cost block, owner/admin below-cost warning, and optional "Also update product's default price"), `originalPrice → unitPrice` variance badge in `orders/page.tsx`, and `en`/`am`/`om` i18n keys. Verified with `npm run typecheck` (0 errors) and `npm run i18n:check` (2116 keys, 0 problems).

- **POS price button and deal badge (branch `fix/price-button-and-deal-badge`, not pushed)**: the cart unit price is now an outlined "Change" button; the deal badge stays when quantity changes. Flexible pricing itself is merged (frontend PR #25; `pos-backend` PR #1). Cost price is now required (product forms here, `pos-backend` branch `feat/require-cost-price`, not pushed). Open: older products without a cost price still have no floor; POS cannot warn cashiers below cost before checkout because the API hides cost from them.

## Changed POS price not saved: fixed (branch `fix/sale-price-not-saved`, not pushed)
- POS now sends `unitPrice` and the line total (`customTotal`), online and on offline sync. Reports and the receipt in sales history use sold amounts.
- Tested end to end on a temporary database: raise, lower, custom total, credit, offline sync, return.
- Sales saved before the fix hold the list price; correct from receipts or notes if any.

**Partial returns: fixed, not pushed** (`pos-backend` branch `fix/return-totals` + this branch).
- New column `SaleItem.returnedQuantity` (migration `20261229120000`); the database must get it when the backend deploys.
- Dashboard, reports, product report, sales history and top customers count sales net of returns; an item cannot be returned twice.
- 27 older partial returns have no item record: totals subtract the refunded money, but per-item figures and cost still count them in full.
- Not handled: a refund ignores a discount given on the whole sale.
- The return window shows how much comes off the debt and how much cash to give back (new Amharic/Oromo text needs native review).

## In progress
- Frontend design language fully migrated. Palette: `#5B4FE9` (Electric Indigo) + `#0F172A` (Slate-900 fills) + zinc text/surfaces + semantic status tokens.

## Next step
- End-to-end user visual review on dev server (http://localhost:3000).
- Stage and commit changes when user requests.

## Known issues
- Backend `saleService.js` no longer applies `shop.taxRate` (taxAmount is always 0; committed on backend `main` as 7f61d00, not pushed/deployed). Cloud Render backend still taxes sales until deployed.
- Cloud Render backend is running older build without `PUT /shops/:shopId/staff/:id` and without `sale.items` in `getShopDebts` until committed and deployed to the remote repo.


