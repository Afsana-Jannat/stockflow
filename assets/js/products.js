import { getData, STORAGE_KEYS } from "./storage.js";
import { renderEmptyState } from "./utils.js";

export function renderProducts() {
    const container = document.getElementById("products-content");
    if (!container) return;

    const products = getData(STORAGE_KEYS.PRODUCTS);
    container.innerHTML = `
        <div class="panel">
            ${renderEmptyState({
                title: "Product Management (Step 2)",
                message: `${products.length} product(s) ready in LocalStorage. Full CRUD, search, filter & sort will be built in Step 2.`,
            })}
        </div>
    `;
}
