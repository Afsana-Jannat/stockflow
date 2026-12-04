# StockFlow — Smart Inventory & Order Management System

StockFlow is a client-side internal admin platform for an e-commerce business, built strictly with **HTML5, CSS3, and Vanilla JavaScript (ES6+ Modules)** using `localStorage` for persistence. It manages product catalogs, monitors inventory thresholds and stock movement history, processes multi-item customer orders under strict business rules, and displays dynamic analytics and activity logs.

- **GitHub Repository:** https://github.com/Afsana-Jannat/stockflow
- **Live Demo (GitHub Pages):** https://afsana-jannat.github.io/stockflow/ *(enable GitHub Pages from `Settings → Pages → Deploy from branch: main / (root)`)*

---

## Implemented Modules & Features

### A. Dashboard & Analytics
- Dynamically computes **Total Products**, **Total Orders**, **Total Revenue** (excluding `Cancelled` orders), and **Low / Out-of-Stock** counts directly from `localStorage`.
- **Smart Low-Stock Alert Banner** with direct navigation to Inventory management.
- **Recent Orders** list showing the latest 5 orders with status badges and timestamps.
- **Top-Selling Products** ranked by units sold across non-cancelled orders (with revenue totals and proportional progress bars).
- **Low-Stock & Out-of-Stock Watchlist** sorted by urgency (`stock === 0` first) with quick restock shortcuts.

### B. Product Management
- Full **Add, Edit, and Delete** product workflows with confirmation modals before deletion.
- Live **search** (by name, SKU, or category), dynamic **category filtering**, and **sorting** (Newest, Name A→Z, Price Low/High, Stock Low/High).
- Inline **form validation** enforcing required fields, case-insensitive unique SKUs, positive prices (`> 0`), and non-negative integer stock & threshold values.
- **Bonus — CSV Import & Export:** Export the filtered product catalog to `.csv`, or bulk-import products via `.csv` using a downloadable sample template with row-by-row validation and duplicate SKU protection.

### C. Inventory Management
- Inventory KPI cards (`Tracked Products`, `Total Units in Stock`, `Low Stock Items`, `Out of Stock Items`) and an actionable alert banner.
- Quick `−` / `+` stock steppers and a custom **Adjust Stock** modal with adjustment type, reason, and live before/after stock preview.
- Configurable **Low-Stock Thresholds** per product with automatic status classification (`In Stock`, `Low Stock`, `Out of Stock`).
- **Strict Negative-Stock Guard:** Stock can never become negative (`stock >= 0`) at both UI and business-logic levels.
- Searchable **Stock Adjustment History** table recording previous stock, delta (`+/-`), new stock, reason, and timestamp.
- **Bonus — Inventory Report CSV Export.**

### D. Order Management & Business Rules
- **Multi-item Order Creation** with live line subtotals, grand total calculation, and customer validation.
- **Order Details Modal** showing customer info, line-item price/SKU snapshots (preserving history even if catalog items change), and totals.
- **Search, Status Filter & Sort** across orders.
- **Enforced Business Rules:**
  1. Creating an order automatically deducts stock and records stock movements + activity logs.
  2. **Atomic Stock Validation:** Aggregates quantities across duplicate product rows and verifies stock availability for *all* items before deducting any stock.
  3. **Stock Restoration on Cancellation:** Cancelling an order restores all item quantities back to inventory.
  4. **Idempotent Cancellation:** Cancelling the same order multiple times is blocked (`status === "Cancelled" || stockRestored === true`) so stock is never restored twice.
  5. **Forward-Only State Machine:** Orders progress `Pending → Processing → Shipped → Completed`. Once `Completed` (or `Cancelled`), status transitions and cancellations are locked and cannot revert to `Pending`.
- **Bonus — Orders CSV Export.**

### E. Activity Log
- Centralized audit trail tracking product creation/updates/deletions, inventory adjustments, threshold changes, order creation, status updates, and cancellations.
- Searchable and filterable by module (`Product`, `Inventory`, `Order`, `System`) with formatted timestamps.

### F. UI/UX & Bonus Enhancements
- Fully responsive layout for **Desktop, Tablet, and Mobile** (collapsible slide-over sidebar drawer on mobile).
- **Dark Mode** toggle persisted in `localStorage`.
- **Topbar Low-Stock Alert Pill** for instant visibility across all views.
- Toast notifications, empty states, inline validation errors, and confirmation modals for destructive actions.
- **Reset Demo Data** button in the sidebar footer to restore a clean, mathematically consistent sample dataset at any time.

---

## Tech Stack
- **Markup:** HTML5
- **Styling:** CSS3 (Custom Properties / CSS Variables, Flexbox, Grid, Light & Dark Themes)
- **Logic:** Vanilla JavaScript (ES6+ Modules — zero external frontend frameworks)
- **Persistence:** Browser `localStorage`
- **Version Control:** Git & GitHub

---

## Project Structure

```text
stockflow/
├── index.html
├── README.md
├── AI_USAGE.md
├── screenshots/
│   ├── dashboard.png
│   ├── products.png
│   ├── inventory.png
│   ├── orders.png
│   ├── activity.png
│   ├── dark-mode.png
│   ├── mobile.png
│   └── localstorage.png
└── assets/
    ├── css/
    │   └── style.css
    └── js/
        ├── app.js          # App bootstrap, navigation, theme toggle, topbar alerts
        ├── storage.js      # LocalStorage wrappers, demo seed dataset, activity & movement loggers
        ├── utils.js        # Formatters, XSS escaping, modals, toasts, CSV import/export helpers
        ├── dashboard.js    # Dynamic KPIs, recent orders, top-selling products, watchlist
        ├── products.js     # Product CRUD, validation, search/filter/sort, CSV import/export
        ├── inventory.js    # Stock adjustments, thresholds, negative guard, movement history
        ├── orders.js       # Multi-item orders, atomic stock check, state machine, cancel restore
        └── activity.js     # Searchable & filterable system activity log
```

---

## Local Setup Instructions

Because StockFlow uses native ES6 Modules (`<script type="module">`), browsers block module imports over the `file://` protocol due to CORS. Run the project through any local HTTP server:

### Option 1: VS Code Live Server (Recommended)
1. Clone the repository:
   ```bash
   git clone https://github.com/Afsana-Jannat/stockflow.git
   cd stockflow
   ```
2. Open the folder in **VS Code**.
3. Right-click `index.html` and select **Open with Live Server**.

### Option 2: Node.js Static Server
```bash
npx serve .
```
Then open the printed `http://localhost:...` URL in your browser.

> **Note:** On first launch, StockFlow automatically seeds `localStorage` with sample products, orders, stock movements, and activity logs. You can restore the initial state anytime using **Reset Demo Data** in the sidebar.

---

## Screenshots

| View | Screenshot |
| --- | --- |
| Dashboard Overview (Light Mode) | ![Dashboard Overview](screenshots/dashboard.png) |
| Product Management & Catalog | ![Product Management](screenshots/products.png) |
| Inventory & Stock Adjustment History | ![Inventory Management](screenshots/inventory.png) |
| Order Management & Status Flow | ![Order Management](screenshots/orders.png) |
| System Activity Log | ![Activity Log](screenshots/activity.png) |
| Dark Mode Theme | ![Dark Mode](screenshots/dark-mode.png) |
| Mobile Responsive View (`390px`) | ![Mobile View](screenshots/mobile.png) |
| LocalStorage Persistence | ![LocalStorage Data](screenshots/localstorage.png) |
