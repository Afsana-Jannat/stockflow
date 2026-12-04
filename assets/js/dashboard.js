import { getData, STORAGE_KEYS } from "./storage.js";
import {
    escapeHTML,
    formatCurrency,
    formatDateTime,
    getStockStatus,
    renderEmptyState,
} from "./utils.js";

const ORDER_BADGE_MAP = {
    Pending: "badge-warning",
    Processing: "badge-info",
    Shipped: "badge-primary",
    Completed: "badge-success",
    Cancelled: "badge-danger",
};

function requestNavigate(section) {
    window.dispatchEvent(
        new CustomEvent("stockflow:navigate", { detail: { section } })
    );
}

function renderRecentOrders(orders) {
    const container = document.getElementById("recent-orders");
    if (!container) return;

    if (orders.length === 0) {
        container.innerHTML = renderEmptyState({
            title: "No orders yet",
            message: "Customer orders will appear here once created.",
            actionText: "Go to Orders",
            actionAttr: 'data-nav-target="orders"',
        });
        container
            .querySelector('[data-nav-target="orders"]')
            ?.addEventListener("click", () => requestNavigate("orders"));
        return;
    }

    const recent = [...orders]
        .sort(
            (a, b) =>
                new Date(b.createdAt || 0).getTime() -
                new Date(a.createdAt || 0).getTime()
        )
        .slice(0, 5);

    container.innerHTML = `
        <div class="compact-list">
            ${recent
                .map((order) => {
                    const badgeClass =
                        ORDER_BADGE_MAP[order.status] || "badge-neutral";
                    return `
                        <div class="compact-item">
                            <div class="compact-item-main">
                                <div class="cell-primary">${escapeHTML(order.id)} — ${escapeHTML(order.customerName)}</div>
                                <div class="cell-sub">${escapeHTML(formatDateTime(order.createdAt))} · ${(order.items || []).length} item(s)</div>
                            </div>
                            <div class="compact-item-right">
                                <div class="cell-primary">${formatCurrency(order.totalAmount)}</div>
                                <span class="badge ${badgeClass}">${escapeHTML(order.status)}</span>
                            </div>
                        </div>
                    `;
                })
                .join("")}
        </div>
    `;
}

function renderTopSellingProducts(orders) {
    const container = document.getElementById("top-products");
    if (!container) return;

    const validOrders = orders.filter((order) => order.status !== "Cancelled");
    const salesMap = new Map();

    for (const order of validOrders) {
        for (const item of order.items || []) {
            const key = item.productId || item.sku || item.productName;
            const current = salesMap.get(key) || {
                name: item.productName,
                sku: item.sku,
                unitsSold: 0,
                revenue: 0,
            };
            current.unitsSold += Number(item.quantity || 0);
            current.revenue += Number(item.subtotal || 0);
            salesMap.set(key, current);
        }
    }

    const topSellers = Array.from(salesMap.values())
        .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
        .slice(0, 5);

    if (topSellers.length === 0) {
        container.innerHTML = renderEmptyState({
            title: "No sales data yet",
            message: "Top-selling products will rank here based on non-cancelled orders.",
        });
        return;
    }

    const maxUnits = Math.max(...topSellers.map((item) => item.unitsSold), 1);

    container.innerHTML = `
        <div class="compact-list">
            ${topSellers
                .map((item, idx) => {
                    const percent = Math.round((item.unitsSold / maxUnits) * 100);
                    return `
                        <div class="compact-item">
                            <span class="rank-pill">#${idx + 1}</span>
                            <div class="compact-item-main">
                                <div class="cell-primary">${escapeHTML(item.name)} <span class="cell-sub">(${escapeHTML(item.sku)})</span></div>
                                <div class="seller-bar-track">
                                    <div class="seller-bar-fill" style="width: ${percent}%"></div>
                                </div>
                            </div>
                            <div class="compact-item-right">
                                <div class="cell-primary">${escapeHTML(item.unitsSold)} sold</div>
                                <div class="cell-sub">${formatCurrency(item.revenue)}</div>
                            </div>
                        </div>
                    `;
                })
                .join("")}
        </div>
    `;
}

function renderLowStockWatchlist(products) {
    const container = document.getElementById("dashboard-low-stock");
    if (!container) return;

    const flagged = products
        .filter((p) => getStockStatus(p).key !== "in_stock")
        .sort((a, b) => Number(a.stock) - Number(b.stock));

    if (flagged.length === 0) {
        container.innerHTML = renderEmptyState({
            title: "All stock levels are healthy",
            message: "No products are currently below their low-stock threshold.",
        });
        return;
    }

    container.innerHTML = `
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Product</th>
                        <th>SKU</th>
                        <th>Current Stock</th>
                        <th>Threshold</th>
                        <th>Status</th>
                        <th>Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${flagged
                        .map((product) => {
                            const status = getStockStatus(product);
                            return `
                                <tr>
                                    <td>
                                        <div class="cell-primary">${escapeHTML(product.name)}</div>
                                        <div class="cell-sub">${escapeHTML(product.category)}</div>
                                    </td>
                                    <td><span class="sku-code">${escapeHTML(product.sku)}</span></td>
                                    <td><strong>${escapeHTML(product.stock)}</strong></td>
                                    <td>${escapeHTML(product.lowStockThreshold)}</td>
                                    <td><span class="badge ${status.badgeClass}">${status.label}</span></td>
                                    <td>
                                        <button type="button" class="btn btn-primary btn-sm" data-restock-nav="inventory">
                                            Restock
                                        </button>
                                    </td>
                                </tr>
                            `;
                        })
                        .join("")}
                </tbody>
            </table>
        </div>
    `;

    container.querySelectorAll('[data-restock-nav="inventory"]').forEach((btn) => {
        btn.addEventListener("click", () => requestNavigate("inventory"));
    });
}

export function renderDashboard() {
    const products = getData(STORAGE_KEYS.PRODUCTS);
    const orders = getData(STORAGE_KEYS.ORDERS);

    const totalProductsEl = document.getElementById("total-products");
    const totalOrdersEl = document.getElementById("total-orders");
    const totalRevenueEl = document.getElementById("total-revenue");
    const lowStockCountEl = document.getElementById("low-stock-count");
    const alertBannerEl = document.getElementById("dashboard-alert-banner");

    const validOrders = orders.filter((order) => order.status !== "Cancelled");
    const revenue = validOrders.reduce(
        (sum, order) => sum + Number(order.totalAmount || 0),
        0
    );

    const outOfStockCount = products.filter(
        (p) => getStockStatus(p).key === "out_of_stock"
    ).length;
    const lowStockCount = products.filter(
        (p) => getStockStatus(p).key === "low_stock"
    ).length;
    const totalFlagged = outOfStockCount + lowStockCount;

    if (totalProductsEl) totalProductsEl.textContent = String(products.length);
    if (totalOrdersEl) totalOrdersEl.textContent = String(orders.length);
    if (totalRevenueEl) totalRevenueEl.textContent = formatCurrency(revenue);
    if (lowStockCountEl) lowStockCountEl.textContent = String(totalFlagged);

    if (alertBannerEl) {
        if (totalFlagged > 0) {
            alertBannerEl.innerHTML = `
                <div class="alert-banner">
                    <span>
                        <strong>Smart Low-Stock Alert:</strong>
                        ${outOfStockCount} out-of-stock and ${lowStockCount} low-stock product(s) need restocking.
                    </span>
                    <button type="button" id="dash-manage-inv-btn" class="btn btn-secondary btn-sm">
                        Manage Inventory
                    </button>
                </div>
            `;
            alertBannerEl
                .querySelector("#dash-manage-inv-btn")
                ?.addEventListener("click", () => requestNavigate("inventory"));
        } else {
            alertBannerEl.innerHTML = "";
        }
    }

    renderRecentOrders(orders);
    renderTopSellingProducts(orders);
    renderLowStockWatchlist(products);
}
