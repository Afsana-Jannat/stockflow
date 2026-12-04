import {
    addActivity,
    addStockMovement,
    getData,
    saveData,
    STORAGE_KEYS,
} from "./storage.js";
import {
    closeFormModal,
    escapeHTML,
    exportCSV,
    formatDateTime,
    getStockStatus,
    openFormModal,
    renderEmptyState,
    showToast,
} from "./utils.js";

const filterState = {
    search: "",
    status: "all",
    category: "all",
    movementSearch: "",
};

function emitDataChanged() {
    window.dispatchEvent(new CustomEvent("stockflow:data-changed"));
}

function getUniqueCategories(products) {
    const set = new Set(
        products.map((p) => (p.category || "").trim()).filter(Boolean)
    );
    return Array.from(set).sort((a, b) => a.localeCompare(b));
}

function getFilteredProducts(products) {
    const query = filterState.search.trim().toLowerCase();

    return products.filter((product) => {
        const status = getStockStatus(product).key;

        if (filterState.status === "alerts" && status === "in_stock") return false;
        if (filterState.status === "low_stock" && status !== "low_stock") return false;
        if (filterState.status === "out_of_stock" && status !== "out_of_stock") return false;
        if (filterState.status === "in_stock" && status !== "in_stock") return false;

        if (
            filterState.category !== "all" &&
            product.category.toLowerCase() !== filterState.category.toLowerCase()
        ) {
            return false;
        }

        if (!query) return true;

        return (
            product.name.toLowerCase().includes(query) ||
            product.sku.toLowerCase().includes(query) ||
            product.category.toLowerCase().includes(query)
        );
    });
}

function applyStockChange(productId, delta, reason) {
    const products = getData(STORAGE_KEYS.PRODUCTS);
    const index = products.findIndex((p) => p.id === productId);

    if (index === -1) {
        showToast("Product not found.", "error");
        return false;
    }

    const product = products[index];
    const previousStock = Number(product.stock);
    const newStock = previousStock + delta;

    if (!Number.isInteger(delta) || delta === 0) {
        showToast("Stock adjustment must be a non-zero whole number.", "error");
        return false;
    }

    if (newStock < 0) {
        showToast(
            `Cannot reduce "${product.name}" below 0 (current stock: ${previousStock}).`,
            "error"
        );
        return false;
    }

    products[index] = {
        ...product,
        stock: newStock,
        updatedAt: new Date().toISOString(),
    };

    saveData(STORAGE_KEYS.PRODUCTS, products);

    addStockMovement({
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        previousStock,
        change: delta,
        newStock,
        reason,
    });

    const sign = delta > 0 ? `+${delta}` : `${delta}`;
    addActivity(
        `Adjusted stock for "${product.name}" (${product.sku}): ${previousStock} → ${newStock} (${sign}) — ${reason}`,
        "inventory"
    );

    emitDataChanged();
    return true;
}

function openAdjustStockModal(product) {
    openFormModal({
        title: `Adjust Stock — ${product.name}`,
        bodyHTML: `
            <form id="adjust-stock-form" novalidate>
                <div class="form-grid">
                    <div class="form-field">
                        <label for="adj-type">Adjustment Type *</label>
                        <select id="adj-type" name="type" class="select">
                            <option value="increase">Increase Stock (+)</option>
                            <option value="decrease">Decrease Stock (-)</option>
                        </select>
                    </div>

                    <div class="form-field">
                        <label for="adj-qty">Quantity *</label>
                        <input
                            id="adj-qty"
                            name="quantity"
                            type="number"
                            min="1"
                            step="1"
                            class="input"
                            value="1"
                            required
                        />
                        <span class="form-error" data-error-for="quantity"></span>
                    </div>

                    <div class="form-field full-width">
                        <label for="adj-reason">Reason *</label>
                        <input
                            id="adj-reason"
                            name="reason"
                            type="text"
                            class="input"
                            list="stock-reason-options"
                            placeholder="e.g., Supplier restock, Damaged item, Audit count"
                            value="Supplier restock"
                            required
                        />
                        <datalist id="stock-reason-options">
                            <option value="Supplier restock"></option>
                            <option value="Customer return"></option>
                            <option value="Damaged / defective"></option>
                            <option value="Inventory audit correction"></option>
                        </datalist>
                        <span class="form-error" data-error-for="reason"></span>
                    </div>

                    <div class="form-field full-width">
                        <div class="preview-box" id="stock-preview-box">
                            <span>Current Stock: <strong>${escapeHTML(product.stock)}</strong></span>
                            <span>New Stock: <strong id="preview-new-stock">${Number(product.stock) + 1}</strong></span>
                        </div>
                    </div>
                </div>

                <div class="modal-footer">
                    <button type="button" id="adj-cancel-btn" class="btn btn-secondary">Cancel</button>
                    <button type="submit" class="btn btn-primary">Apply Adjustment</button>
                </div>
            </form>
        `,
        onMount: (bodyEl) => {
            const form = bodyEl.querySelector("#adjust-stock-form");
            const typeSelect = bodyEl.querySelector("#adj-type");
            const qtyInput = bodyEl.querySelector("#adj-qty");
            const reasonInput = bodyEl.querySelector("#adj-reason");
            const previewEl = bodyEl.querySelector("#preview-new-stock");
            const cancelBtn = bodyEl.querySelector("#adj-cancel-btn");

            const updatePreview = () => {
                const qty = Number(qtyInput.value);
                const isDecrease = typeSelect.value === "decrease";
                if (!Number.isInteger(qty) || qty <= 0) {
                    previewEl.textContent = "—";
                    previewEl.className = "";
                    return;
                }
                const next = Number(product.stock) + (isDecrease ? -qty : qty);
                previewEl.textContent = String(next);
                previewEl.className = next < 0 ? "text-danger" : "text-success";
            };

            typeSelect?.addEventListener("change", () => {
                if (typeSelect.value === "decrease" && reasonInput.value === "Supplier restock") {
                    reasonInput.value = "Damaged / defective";
                } else if (typeSelect.value === "increase" && reasonInput.value === "Damaged / defective") {
                    reasonInput.value = "Supplier restock";
                }
                updatePreview();
            });

            qtyInput?.addEventListener("input", updatePreview);
            cancelBtn?.addEventListener("click", closeFormModal);
            qtyInput?.focus();

            form?.addEventListener("submit", (event) => {
                event.preventDefault();

                const type = typeSelect.value;
                const qtyRaw = String(qtyInput.value ?? "").trim();
                const qty = Number(qtyRaw);
                const reason = String(reasonInput.value ?? "").trim();

                form.querySelectorAll(".form-error").forEach((el) => {
                    el.textContent = "";
                });
                form.querySelectorAll(".input").forEach((el) => {
                    el.classList.remove("input-invalid");
                });

                let hasError = false;
                if (qtyRaw === "" || !Number.isInteger(qty) || qty <= 0) {
                    form.querySelector('[data-error-for="quantity"]').textContent =
                        "Quantity must be a positive whole number.";
                    qtyInput.classList.add("input-invalid");
                    hasError = true;
                } else if (type === "decrease" && Number(product.stock) - qty < 0) {
                    form.querySelector('[data-error-for="quantity"]').textContent =
                        `Cannot decrease by ${qty}. Only ${product.stock} unit(s) available (stock cannot be negative).`;
                    qtyInput.classList.add("input-invalid");
                    hasError = true;
                }

                if (reason.length < 2) {
                    form.querySelector('[data-error-for="reason"]').textContent =
                        "Please provide a short reason (at least 2 characters).";
                    reasonInput.classList.add("input-invalid");
                    hasError = true;
                }

                if (hasError) {
                    showToast("Please fix the stock adjustment errors.", "error");
                    return;
                }

                const delta = type === "decrease" ? -qty : qty;
                const ok = applyStockChange(product.id, delta, reason);
                if (ok) {
                    closeFormModal();
                    renderInventoryDynamic();
                    showToast(`Stock updated for "${product.name}".`, "success");
                }
            });
        },
    });
}

function openThresholdModal(product) {
    openFormModal({
        title: `Low-Stock Threshold — ${product.name}`,
        bodyHTML: `
            <form id="threshold-form" novalidate>
                <div class="form-grid">
                    <div class="form-field full-width">
                        <label for="threshold-value">Low-Stock Alert Threshold *</label>
                        <input
                            id="threshold-value"
                            name="threshold"
                            type="number"
                            min="0"
                            step="1"
                            class="input"
                            value="${escapeHTML(product.lowStockThreshold)}"
                            required
                        />
                        <span class="form-error" data-error-for="threshold"></span>
                    </div>
                </div>

                <div class="modal-footer">
                    <button type="button" id="threshold-cancel-btn" class="btn btn-secondary">Cancel</button>
                    <button type="submit" class="btn btn-primary">Save Threshold</button>
                </div>
            </form>
        `,
        onMount: (bodyEl) => {
            const form = bodyEl.querySelector("#threshold-form");
            const input = bodyEl.querySelector("#threshold-value");
            const cancelBtn = bodyEl.querySelector("#threshold-cancel-btn");

            input?.focus();
            cancelBtn?.addEventListener("click", closeFormModal);

            form?.addEventListener("submit", (event) => {
                event.preventDefault();
                const raw = String(input.value ?? "").trim();
                const value = Number(raw);
                const errorEl = form.querySelector('[data-error-for="threshold"]');

                errorEl.textContent = "";
                input.classList.remove("input-invalid");

                if (raw === "" || !Number.isInteger(value) || value < 0) {
                    errorEl.textContent = "Threshold must be a whole number (0 or more).";
                    input.classList.add("input-invalid");
                    showToast("Invalid threshold value.", "error");
                    return;
                }

                const products = getData(STORAGE_KEYS.PRODUCTS);
                const index = products.findIndex((p) => p.id === product.id);
                if (index === -1) {
                    showToast("Product no longer exists.", "error");
                    closeFormModal();
                    renderInventoryDynamic();
                    return;
                }

                const previousThreshold = products[index].lowStockThreshold;
                products[index] = {
                    ...products[index],
                    lowStockThreshold: value,
                    updatedAt: new Date().toISOString(),
                };
                saveData(STORAGE_KEYS.PRODUCTS, products);

                addActivity(
                    `Updated low-stock threshold for "${product.name}" (${product.sku}) from ${previousThreshold} to ${value}`,
                    "inventory"
                );
                emitDataChanged();
                closeFormModal();
                renderInventoryDynamic();
                showToast(`Threshold updated to ${value} for "${product.name}".`, "success");
            });
        },
    });
}

function renderInventoryKPIs(products) {
    const totalSKUsEl = document.getElementById("inv-total-skus");
    const totalUnitsEl = document.getElementById("inv-total-units");
    const lowStockEl = document.getElementById("inv-low-count");
    const outStockEl = document.getElementById("inv-out-count");
    const bannerEl = document.getElementById("inventory-alert-banner");

    const totalUnits = products.reduce((sum, p) => sum + Number(p.stock || 0), 0);
    const lowCount = products.filter((p) => getStockStatus(p).key === "low_stock").length;
    const outCount = products.filter((p) => getStockStatus(p).key === "out_of_stock").length;

    if (totalSKUsEl) totalSKUsEl.textContent = String(products.length);
    if (totalUnitsEl) totalUnitsEl.textContent = String(totalUnits);
    if (lowStockEl) lowStockEl.textContent = String(lowCount);
    if (outStockEl) outStockEl.textContent = String(outCount);

    if (bannerEl) {
        if (lowCount > 0 || outCount > 0) {
            bannerEl.innerHTML = `
                <div class="alert-banner">
                    <span>
                        <strong>Inventory Alert:</strong>
                        ${outCount} out-of-stock and ${lowCount} low-stock product(s) require attention.
                    </span>
                    <button type="button" id="inv-show-alerts-btn" class="btn btn-secondary btn-sm">
                        View Alerts Only
                    </button>
                </div>
            `;
            bannerEl
                .querySelector("#inv-show-alerts-btn")
                ?.addEventListener("click", () => {
                    filterState.status = "alerts";
                    const statusSelect = document.getElementById("inventory-status-filter");
                    if (statusSelect) statusSelect.value = "alerts";
                    renderInventoryTable();
                });
        } else {
            bannerEl.innerHTML = "";
        }
    }
}

function syncCategoryFilter(products) {
    const select = document.getElementById("inventory-category-filter");
    if (!select) return;

    const categories = getUniqueCategories(products);
    if (
        filterState.category !== "all" &&
        !categories.some((c) => c.toLowerCase() === filterState.category.toLowerCase())
    ) {
        filterState.category = "all";
    }

    select.innerHTML = [
        `<option value="all">All Categories</option>`,
        ...categories.map(
            (cat) =>
                `<option value="${escapeHTML(cat)}" ${
                    filterState.category.toLowerCase() === cat.toLowerCase()
                        ? "selected"
                        : ""
                }>${escapeHTML(cat)}</option>`
        ),
    ].join("");
}

function renderInventoryTable() {
    const region = document.getElementById("inventory-table-region");
    const countMeta = document.getElementById("inventory-count-meta");
    if (!region) return;

    const products = getData(STORAGE_KEYS.PRODUCTS);
    const visible = getFilteredProducts(products);

    if (countMeta) {
        countMeta.textContent = `Showing ${visible.length} of ${products.length} item(s)`;
    }

    if (products.length === 0) {
        region.innerHTML = renderEmptyState({
            title: "No inventory items yet",
            message: "Add products in the Products section to manage their stock levels here.",
        });
        return;
    }

    if (visible.length === 0) {
        region.innerHTML = renderEmptyState({
            title: "No matching inventory items",
            message: "No products match your current stock status or search filters.",
            actionText: "Reset Filters",
            actionAttr: 'data-action="reset-inv-filters"',
        });
        region
            .querySelector('[data-action="reset-inv-filters"]')
            ?.addEventListener("click", () => {
                filterState.search = "";
                filterState.status = "all";
                filterState.category = "all";

                const searchEl = document.getElementById("inventory-search-input");
                const statusEl = document.getElementById("inventory-status-filter");
                const categoryEl = document.getElementById("inventory-category-filter");
                if (searchEl) searchEl.value = "";
                if (statusEl) statusEl.value = "all";
                if (categoryEl) categoryEl.value = "all";
                renderInventoryTable();
            });
        return;
    }

    const rowsHTML = visible
        .map((product) => {
            const status = getStockStatus(product);
            const isOut = Number(product.stock) <= 0;

            return `
                <tr>
                    <td>
                        <div class="cell-primary">${escapeHTML(product.name)}</div>
                        <div class="cell-sub">${escapeHTML(product.category)}</div>
                    </td>
                    <td><span class="sku-code">${escapeHTML(product.sku)}</span></td>
                    <td>
                        <div class="stock-stepper">
                            <button
                                type="button"
                                class="btn btn-secondary btn-step"
                                data-quick-delta="-1"
                                data-product-id="${escapeHTML(product.id)}"
                                aria-label="Decrease stock for ${escapeHTML(product.name)}"
                                ${isOut ? "disabled" : ""}
                            >
                                −
                            </button>
                            <span class="stock-qty-value">${escapeHTML(product.stock)}</span>
                            <button
                                type="button"
                                class="btn btn-secondary btn-step"
                                data-quick-delta="1"
                                data-product-id="${escapeHTML(product.id)}"
                                aria-label="Increase stock for ${escapeHTML(product.name)}"
                            >
                                +
                            </button>
                        </div>
                    </td>
                    <td>${escapeHTML(product.lowStockThreshold)}</td>
                    <td><span class="badge ${status.badgeClass}">${status.label}</span></td>
                    <td>
                        <div class="table-actions">
                            <button
                                type="button"
                                class="btn btn-primary btn-sm"
                                data-adjust-stock="${escapeHTML(product.id)}"
                            >
                                Adjust
                            </button>
                            <button
                                type="button"
                                class="btn btn-secondary btn-sm"
                                data-edit-threshold="${escapeHTML(product.id)}"
                            >
                                Threshold
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        })
        .join("");

    region.innerHTML = `
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Product</th>
                        <th>SKU</th>
                        <th>Current Stock</th>
                        <th>Low Threshold</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHTML}
                </tbody>
            </table>
        </div>
    `;
}

function renderStockMovements() {
    const region = document.getElementById("stock-movements-region");
    const countMeta = document.getElementById("movements-count-meta");
    if (!region) return;

    const movements = getData(STORAGE_KEYS.STOCK_MOVEMENTS);
    const query = filterState.movementSearch.trim().toLowerCase();

    const filtered = query
        ? movements.filter(
              (m) =>
                  (m.productName || "").toLowerCase().includes(query) ||
                  (m.sku || "").toLowerCase().includes(query) ||
                  (m.reason || "").toLowerCase().includes(query)
          )
        : movements;

    if (countMeta) {
        countMeta.textContent = `${filtered.length} record(s)`;
    }

    if (movements.length === 0) {
        region.innerHTML = renderEmptyState({
            title: "No stock adjustments recorded yet",
            message: "All manual restocks, deductions, and order stock changes will appear here.",
        });
        return;
    }

    if (filtered.length === 0) {
        region.innerHTML = renderEmptyState({
            title: "No matching movement records",
            message: "Try another search term for product name, SKU, or reason.",
        });
        return;
    }

    const rowsHTML = filtered
        .map((m) => {
            const delta = Number(m.change);
            const isPositive = delta > 0;
            const deltaLabel = isPositive ? `+${delta}` : String(delta);
            const badgeClass = isPositive ? "badge-success" : "badge-danger";

            return `
                <tr>
                    <td>${escapeHTML(formatDateTime(m.timestamp))}</td>
                    <td>
                        <div class="cell-primary">${escapeHTML(m.productName)}</div>
                        <div class="cell-sub">${escapeHTML(m.sku)}</div>
                    </td>
                    <td><span class="badge ${badgeClass}">${escapeHTML(deltaLabel)}</span></td>
                    <td>${escapeHTML(m.previousStock)} → <strong>${escapeHTML(m.newStock)}</strong></td>
                    <td>${escapeHTML(m.reason)}</td>
                </tr>
            `;
        })
        .join("");

    region.innerHTML = `
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Date &amp; Time</th>
                        <th>Product</th>
                        <th>Change</th>
                        <th>Stock Level</th>
                        <th>Reason</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHTML}
                </tbody>
            </table>
        </div>
    `;
}

function renderInventoryDynamic() {
    const products = getData(STORAGE_KEYS.PRODUCTS);
    renderInventoryKPIs(products);
    syncCategoryFilter(products);
    renderInventoryTable();
    renderStockMovements();
}

function mountInventoryShell(container) {
    container.innerHTML = `
        <div class="stats-grid">
            <article class="stat-card">
                <p>Tracked Products</p>
                <h3 id="inv-total-skus">0</h3>
            </article>
            <article class="stat-card">
                <p>Total Units in Stock</p>
                <h3 id="inv-total-units">0</h3>
            </article>
            <article class="stat-card">
                <p>Low Stock Items</p>
                <h3 id="inv-low-count">0</h3>
            </article>
            <article class="stat-card">
                <p>Out of Stock Items</p>
                <h3 id="inv-out-count">0</h3>
            </article>
        </div>

        <div id="inventory-alert-banner"></div>

        <div class="section-toolbar">
            <div class="filter-group">
                <input
                    type="search"
                    id="inventory-search-input"
                    class="input search-input"
                    placeholder="Search inventory by name or SKU..."
                    value="${escapeHTML(filterState.search)}"
                    aria-label="Search inventory"
                />

                <select id="inventory-status-filter" class="select" aria-label="Filter by stock status">
                    <option value="all">All Stock Statuses</option>
                    <option value="alerts">Low &amp; Out of Stock</option>
                    <option value="low_stock">Low Stock Only</option>
                    <option value="out_of_stock">Out of Stock Only</option>
                    <option value="in_stock">In Stock Only</option>
                </select>

                <select id="inventory-category-filter" class="select" aria-label="Filter inventory by category">
                    <option value="all">All Categories</option>
                </select>
            </div>

            <div class="action-group">
                <button type="button" id="export-inventory-csv-btn" class="btn btn-secondary">
                    Export Report (CSV)
                </button>
            </div>
        </div>

        <div class="panel">
            <div class="panel-header">
                <h3>Stock Levels &amp; Thresholds</h3>
                <span id="inventory-count-meta" class="results-meta"></span>
            </div>
            <div id="inventory-table-region"></div>
        </div>

        <div class="panel mt-20">
            <div class="panel-header">
                <h3>Stock Adjustment History</h3>
                <div class="action-group">
                    <input
                        type="search"
                        id="movement-search-input"
                        class="input"
                        placeholder="Filter history..."
                        value="${escapeHTML(filterState.movementSearch)}"
                        aria-label="Filter stock adjustment history"
                    />
                    <span id="movements-count-meta" class="results-meta"></span>
                </div>
            </div>
            <div id="stock-movements-region"></div>
        </div>
    `;

    const searchInput = document.getElementById("inventory-search-input");
    const statusSelect = document.getElementById("inventory-status-filter");
    const categorySelect = document.getElementById("inventory-category-filter");
    const movementSearchInput = document.getElementById("movement-search-input");
    const tableRegion = document.getElementById("inventory-table-region");

    if (statusSelect) statusSelect.value = filterState.status;

    searchInput?.addEventListener("input", (event) => {
        filterState.search = event.target.value;
        renderInventoryTable();
    });

    statusSelect?.addEventListener("change", (event) => {
        filterState.status = event.target.value;
        renderInventoryTable();
    });

    categorySelect?.addEventListener("change", (event) => {
        filterState.category = event.target.value;
        renderInventoryTable();
    });

    document
        .getElementById("export-inventory-csv-btn")
        ?.addEventListener("click", () => {
            const products = getData(STORAGE_KEYS.PRODUCTS);
            const filtered = getFilteredProducts(products);
            if (filtered.length === 0) {
                showToast("No inventory items to export.", "warning");
                return;
            }
            exportCSV(
                `stockflow-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
                ["ID", "Name", "SKU", "Category", "Price", "Current Stock", "Low Threshold", "Status"],
                filtered.map((p) => [
                    p.id,
                    p.name,
                    p.sku,
                    p.category,
                    p.price,
                    p.stock,
                    p.lowStockThreshold,
                    getStockStatus(p).label,
                ])
            );
            showToast(`Exported ${filtered.length} inventory item(s) to CSV.`, "success");
        });

    movementSearchInput?.addEventListener("input", (event) => {
        filterState.movementSearch = event.target.value;
        renderStockMovements();
    });

    tableRegion?.addEventListener("click", (event) => {
        const quickBtn = event.target.closest("[data-quick-delta]");
        if (quickBtn) {
            const delta = Number(quickBtn.dataset.quickDelta);
            const productId = quickBtn.dataset.productId;
            const reason =
                delta > 0 ? "Quick stock increase (+1)" : "Quick stock decrease (-1)";
            const ok = applyStockChange(productId, delta, reason);
            if (ok) {
                renderInventoryDynamic();
                showToast(`Stock ${delta > 0 ? "increased" : "decreased"} by 1.`, "success");
            }
            return;
        }

        const adjustBtn = event.target.closest("[data-adjust-stock]");
        if (adjustBtn) {
            const products = getData(STORAGE_KEYS.PRODUCTS);
            const product = products.find((p) => p.id === adjustBtn.dataset.adjustStock);
            if (product) openAdjustStockModal(product);
            return;
        }

        const thresholdBtn = event.target.closest("[data-edit-threshold]");
        if (thresholdBtn) {
            const products = getData(STORAGE_KEYS.PRODUCTS);
            const product = products.find((p) => p.id === thresholdBtn.dataset.editThreshold);
            if (product) openThresholdModal(product);
        }
    });
}

export function renderInventory() {
    const container = document.getElementById("inventory-content");
    if (!container) return;

    if (!container.querySelector("#inventory-table-region")) {
        mountInventoryShell(container);
    }

    renderInventoryDynamic();
}
