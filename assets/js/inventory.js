import { getData, STORAGE_KEYS } from "./storage.js";
import { renderEmptyState } from "./utils.js";

export function renderInventory() {
    const container = document.getElementById("inventory-content");
    if (!container) return;

    const products = getData(STORAGE_KEYS.PRODUCTS);
    container.innerHTML = `
        <div class="panel">
            ${renderEmptyState({
                title: "Inventory Management (Step 3)",
                message: `${products.length} product(s) tracked. Stock adjustments, thresholds & history will be built in Step 3.`,
            })}
        </div>
    `;
}
