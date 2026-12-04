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

    const getSellerIcon = (idx) => {
        if (idx === 0) {
            return `
                <span class="seller-icon-badge tier-gold" title="Top Seller" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/>
                        <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>
                        <path d="M4 22h16"/>
                        <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/>
                        <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/>
                        <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>
                    </svg>
                </span>
            `;
        }
        if (idx === 1) {
            return `
                <span class="seller-icon-badge tier-silver" title="High Demand" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/>
                        <polyline points="16 7 22 7 22 13"/>
                    </svg>
                </span>
            `;
        }
        return `
            <span class="seller-icon-badge tier-bronze" title="Popular Product" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="m7.5 4.27 9 5.15"/>
                    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/>
                    <path d="m3.3 7 8.7 5 8.7-5"/>
                    <path d="M12 22V12"/>
                </svg>
            </span>
        `;
    };

    container.innerHTML = `
        <div class="compact-list">
            ${topSellers
                .map((item, idx) => {
                    const percent = Math.round((item.unitsSold / maxUnits) * 100);
                    return `
                        <div class="compact-item">
                            ${getSellerIcon(idx)}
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
