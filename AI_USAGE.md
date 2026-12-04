# AI Usage Documentation (`AI_USAGE.md`)

This document records how AI coding assistance was used throughout the development of **StockFlow**, including prompts, generated code snippets, manual modifications, verification steps, and an example where an initial AI approach was corrected.

---

## 1. Meaningful Prompts Used

### Prompt 1 — Core Architecture, Responsive Shell & LocalStorage Foundation
> *"Design the core architecture for StockFlow using strictly HTML5, CSS3, and Vanilla ES6+ JavaScript modules with LocalStorage persistence (no frameworks). Create a responsive sidebar + topbar shell in `index.html` and `style.css` supporting desktop, tablet, and mobile drawer navigation, plus a Dark Mode toggle and topbar low-stock alert indicator. Build `storage.js` with consistent demo seed data, `addActivity()`, `addStockMovement()`, and `resetDemoData()`, and `utils.js` with formatters, `escapeHTML()`, Promise-based confirmation modal, form modal helpers, toast notifications, and `getStockStatus()`."*

### Prompt 2 — Product Management Module
> *"Implement the Product Management module in `products.js` using Vanilla ES6+ JavaScript. Support Add, Edit, and Delete with confirmation modals, live search by name/SKU/category, dynamic category filtering, and price/stock sorting without losing search input focus. Add strict inline form validation (required fields, case-insensitive unique SKU check, positive price, non-negative integer stock and threshold), log product actions via `addActivity()`, record stock changes via `addStockMovement()`, and notify `app.js` to refresh topbar alerts."*

### Prompt 3 — Inventory Management & Stock History
> *"Build the Inventory Management module in `inventory.js` with Vanilla JS. Display inventory KPIs, a smart alert banner for low/out-of-stock products, search/status/category filters, quick +/- steppers, a custom Stock Adjustment modal (with reason, live stock preview, and strict non-negative validation), and a Low-Stock Threshold editor. Record every adjustment via `addStockMovement()` and `addActivity()`, and display a searchable Stock Adjustment History table."*

### Prompt 4 — Order Management & Strict Business Rules
> *"Implement the Order Management module in `orders.js` using Vanilla JS with strict business rules. Support multi-item order creation with live totals, order details modal, and search/filter/sort. Enforce atomic stock validation across aggregated line items before deducting stock, automatic stock restoration upon order cancellation with an idempotent `stockRestored` guard, and a forward-only status state machine that locks `Completed` and `Cancelled` orders from reverting to `Pending`. Log every order creation, status update, and cancellation to stock movements and activity logs."*

### Prompt 5 — Dynamic Dashboard, Activity Log, Bonus CSV & Accessibility Polish
> *"Implement the dynamic Dashboard (`dashboard.js`) and Activity Log (`activity.js`) modules, plus bonus CSV Export/Import utilities. Ensure Dashboard Total Revenue and Top-Selling Products exclude cancelled orders, include a Low-Stock Watchlist and Recent Orders list, support module/search filtering in Activity Log, add RFC-4180 CSV export across Products/Inventory/Orders and validated CSV product import with a downloadable sample template, and fix modal `aria-hidden` focus warnings and missing favicon 404s."*

---

## 2. Examples of AI-Generated Code Used

### A. Atomic Stock Validation & Order Creation (`assets/js/orders.js`)
```javascript
// Aggregate quantities per productId so duplicate rows cannot bypass stock checks.
const aggregatedMap = new Map();
for (const item of rawItems) {
    const qty = Number(item.quantity);
    if (!item.productId) {
        return { ok: false, error: "Please select a product for every order line." };
    }
    if (!Number.isInteger(qty) || qty <= 0) {
        return { ok: false, error: "Every item quantity must be a positive whole number." };
    }
    aggregatedMap.set(item.productId, (aggregatedMap.get(item.productId) || 0) + qty);
}

// Atomic validation: verify ALL products have enough stock before mutating anything.
for (const [productId, totalQty] of aggregatedMap.entries()) {
    const pIndex = products.findIndex((p) => p.id === productId);
    if (pIndex === -1) {
        return { ok: false, error: "One of the selected products no longer exists." };
    }
    const product = products[pIndex];
    if (Number(product.stock) < totalQty) {
        return {
            ok: false,
            error: `Insufficient stock for "${product.name}" (${product.sku}): requested ${totalQty}, available ${product.stock}.`,
        };
    }
}
```

### B. Forward-Only Order Status State Machine (`assets/js/orders.js`)
```javascript
const ALLOWED_STATUS_TRANSITIONS = {
    Pending: ["Processing", "Shipped", "Completed"],
    Processing: ["Shipped", "Completed"],
    Shipped: ["Completed"],
    Completed: [],
    Cancelled: [],
};
```

### C. Negative-Stock Guard in Inventory Adjustments (`assets/js/inventory.js`)
```javascript
const previousStock = Number(product.stock);
const newStock = previousStock + delta;

if (newStock < 0) {
    showToast(
        `Cannot reduce "${product.name}" below 0 (current stock: ${previousStock}).`,
        "error"
    );
    return false;
}
```

---

## 3. Modifications Made to AI-Generated Code

1. **Fixed Broken Folder Path (`assests` → `assets`):**
   - Early project files lived inside a misspelled `assests/` directory while `index.html` referenced `assets/css/style.css` and `assets/js/app.js`. Consolidated all modules under `assets/` and removed the duplicate `assests/` folder so CSS and ES6 module scripts resolved cleanly.
2. **Decoupled Cross-Module Updates with Custom DOM Events:**
   - Instead of creating circular imports between `app.js` and feature modules (`products.js`, `inventory.js`, `orders.js`, `dashboard.js`), added `stockflow:data-changed` and `stockflow:navigate` custom events so modules update the topbar alert badge and switch tabs cleanly.
3. **Preserved Search Input Focus During Live Filtering:**
   - Separated shell mounting (`mountProductsShell`, `mountInventoryShell`, `mountOrdersShell`, `mountActivityShell`) from table re-rendering so typing in search inputs does not destroy the DOM input and lose cursor focus.
4. **Fixed Chrome Accessibility & Network Console Warnings:**
   - Added `document.activeElement.blur()` before applying `aria-hidden="true"` when closing `#app-modal` and `#confirm-modal` in `utils.js`, eliminating Chrome's `Blocked aria-hidden on an element because its descendant retained focus` warning.
   - Added an inline SVG favicon in `index.html` to eliminate the `404 Not Found` console error for `/favicon.ico`.
   - Cleared stale inline item-validation errors in the Create Order modal (`orders.js`) as soon as the user updates product selections or quantities.

---

## 4. How the Generated Code Was Tested

1. **Static Syntax Verification:**
   - Ran `node --check` on every ES6 module inside `assets/js/` after each implementation step to verify zero syntax errors.
2. **Live End-to-End Browser Testing (Chrome DevTools on `http://127.0.0.1:5511`):**
   - **Product CRUD & Validation:** Tested empty submissions, duplicate case-insensitive SKUs (`wm-001` vs `WM-001`), negative/zero prices, decimal stock rejection, edit without false SKU conflict, search + category filter + sort combinations, and delete confirmation.
   - **Inventory Rules:** Tested disabled `−` stepper at `stock === 0`, blocked custom decrease below `0` (`0 - 1` and `4 - 10`), stock increases, threshold updates reclassifying status badges, and Stock Adjustment History logging.
   - **Order Business Rules:**
     - Tested **atomic rejection** by ordering `Office Chair` (qty `2`, stock `12`) alongside out-of-stock `USB-C Cable` (qty `1`, stock `0`), confirming `Office Chair` stock remained `12`.
     - Tested **duplicate-row aggregation** by adding `Wireless Mouse` twice (`15 + 15 = 30` against `25` available) and verifying rejection.
     - Tested valid multi-item order creation (`Wireless Mouse` × 3 + `Laptop Stand` × 2 = `৳4,950`) and verified automatic stock deduction (`25 → 22` and `18 → 16`).
     - Tested state progression `Pending → Processing → Shipped → Completed`, verifying `Pending` disappeared and `Completed` locked both dropdown and cancellation.
     - Tested cancelling `ORD-1002`, confirming `Mechanical Keyboard` stock restored (`4 → 5`) and the Cancel button was removed to prevent double restoration.
   - **Dashboard & Activity Log:** Verified `Total Revenue` dropped from `৳6,250` to `৳3,750` when `ORD-1002` (`৳2,500`) was cancelled, `Top Selling Products` excluded cancelled items, and Activity Log module/keyword filtering worked.
   - **Theme & Mobile Responsiveness:** Verified Dark Mode toggle persistence and mobile drawer navigation at `375×812` viewport with zero horizontal overflow (`scrollWidth === 375`).

---

## 5. Example of an Incorrect AI Suggestion and How It Was Handled

- **Issue:** An initial naive approach to order validation checked each line item's stock sequentially inside the same loop that deducted stock, and allowed all `<option>` values in the order status `<select>` without aggregating duplicate product rows or enforcing a strict state machine.
- **Why It Was Wrong:**
  1. If Item 1 had sufficient stock (`Office Chair`) and Item 2 did not (`USB-C Cable`), a single-pass loop would deduct Item 1's stock before failing on Item 2—leaving corrupted partial inventory deductions in `localStorage`.
  2. If a user added the same product in two separate rows of an order (`15` + `15` when only `25` were in stock), per-row checking would pass each row individually (`15 <= 25`) even though the combined quantity (`30`) exceeded available stock.
  3. Leaving all status options enabled in the dropdown could allow a `Completed` order to be moved back to `Pending` or cancelled twice.
- **How It Was Fixed:**
  - Refactored `createOrderWithStockCheck()` in `assets/js/orders.js` into a **two-phase atomic flow**: first aggregating quantities per `productId` in a `Map` and validating *every* item before mutating anything, and only then deducting stock and writing `localStorage`.
  - Replaced free-form status options with `ALLOWED_STATUS_TRANSITIONS`, disabled controls on terminal states (`Completed`, `Cancelled`), and added a `stockRestored` boolean guard inside `handleCancelOrder()` to guarantee idempotency.
