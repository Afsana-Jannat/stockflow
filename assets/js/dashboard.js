import { getData, STORAGE_KEYS } from "./storage.js";
import { formatCurrency, getStockStatus, renderEmptyState } from "./utils.js";

export function renderDashboard() {
    const products = getData(STORAGE_KEYS.PRODUCTS);
    const orders = getData(STORAGE_KEYS.ORDERS);

    const totalProductsEl = document.getElementById("total-products");
    const totalOrdersEl = document.getElementById("total-orders");
    const totalRevenueEl = document.getElementById("total-revenue");
    const lowStockCountEl = document.getElementById("low-stock-count");

    const validOrders = orders.filter((order) => order.status !== "Cancelled");
    const revenue = validOrders.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);
    const lowOrOutCount = products.filter((p) => getStockStatus(p).key !== "in_stock").length;

    if (totalProductsEl) totalProductsEl.textContent = String(products.length);
    if (totalOrdersEl) totalOrdersEl.textContent = String(orders.length);
    if (totalRevenueEl) totalRevenueEl.textContent = formatCurrency(revenue);
    if (lowStockCountEl) lowStockCountEl.textContent = String(lowOrOutCount);

    const recentOrdersEl = document.getElementById("recent-orders");
    const topProductsEl = document.getElementById("top-products");
    const lowStockEl = document.getElementById("dashboard-low-stock");

    if (recentOrdersEl) {
        recentOrdersEl.innerHTML = renderEmptyState({
            title: "Dashboard analytics coming in Step 5",
            message: `${orders.length} order(s) loaded in storage.`,
        });
    }
    if (topProductsEl) {
        topProductsEl.innerHTML = renderEmptyState({
            title: "Top selling chart coming in Step 5",
            message: `${products.length} product(s) loaded in storage.`,
        });
    }
    if (lowStockEl) {
        lowStockEl.innerHTML = renderEmptyState({
            title: "Low-stock watchlist coming in Step 5",
            message: `${lowOrOutCount} product(s) currently need restocking attention.`,
        });
    }
}
