import { getData, STORAGE_KEYS } from "./storage.js";
import { renderEmptyState } from "./utils.js";

export function renderOrders() {
    const container = document.getElementById("orders-content");
    if (!container) return;

    const orders = getData(STORAGE_KEYS.ORDERS);
    container.innerHTML = `
        <div class="panel">
            ${renderEmptyState({
                title: "Order Management (Step 4)",
                message: `${orders.length} order(s) stored. Order creation, stock deduction & cancellation rules will be built in Step 4.`,
            })}
        </div>
    `;
}
