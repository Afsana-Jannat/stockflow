import {
    addActivity,
    addStockMovement,
    generateId,
    getData,
    saveData,
    STORAGE_KEYS,
} from "./storage.js";
import {
    closeFormModal,
    escapeHTML,
    exportCSV,
    formatCurrency,
    getStockStatus,
    openFormModal,
    parseCSV,
    renderEmptyState,
    showConfirmModal,
    showToast,
} from "./utils.js";

const DEFAULT_CATEGORIES = [
    "Electronics",
    "Accessories",
    "Furniture",
    "Stationery",
    "Apparel",
];

const filterState = {
    search: "",
    category: "all",
    sort: "newest",
};

function emitDataChanged() {
    window.dispatchEvent(new CustomEvent("stockflow:data-changed"));
}

function getUniqueCategories(products) {
    const set = new Set(
        products
            .map((p) => (p.category || "").trim())
            .filter(Boolean)
    );
    return Array.from(set).sort((a, b) => a.localeCompare(b));
}

function getFilteredAndSortedProducts(products) {
    const query = filterState.search.trim().toLowerCase();

    const filtered = products.filter((product) => {
        const matchesCategory =
            filterState.category === "all" ||
            product.category.toLowerCase() === filterState.category.toLowerCase();

        if (!matchesCategory) return false;
        if (!query) return true;

        return (
            product.name.toLowerCase().includes(query) ||
            product.sku.toLowerCase().includes(query) ||
            product.category.toLowerCase().includes(query)
        );
    });

    const sorted = [...filtered];
    switch (filterState.sort) {
        case "price-asc":
            sorted.sort((a, b) => Number(a.price) - Number(b.price));
            break;
        case "price-desc":
            sorted.sort((a, b) => Number(b.price) - Number(a.price));
            break;
        case "stock-asc":
            sorted.sort((a, b) => Number(a.stock) - Number(b.stock));
            break;
        case "stock-desc":
            sorted.sort((a, b) => Number(b.stock) - Number(a.stock));
            break;
        case "name-asc":
            sorted.sort((a, b) => a.name.localeCompare(b.name));
            break;
        case "newest":
        default:
            sorted.sort(
                (a, b) =>
                    new Date(b.createdAt || 0).getTime() -
                    new Date(a.createdAt || 0).getTime()
            );
            break;
    }

    return sorted;
}

function validateProductInput(values, products, editingId = null) {
    const errors = {};

    const name = values.name.trim();
    const sku = values.sku.trim().toUpperCase();
    const category = values.category.trim();
    const price = Number(values.price);
    const stock = Number(values.stock);
    const lowStockThreshold = Number(values.lowStockThreshold);

    if (name.length < 2) {
        errors.name = "Product name must be at least 2 characters.";
    }

    if (sku.length < 2) {
        errors.sku = "SKU must be at least 2 characters.";
    } else {
        const duplicate = products.some(
            (p) => p.sku.toLowerCase() === sku.toLowerCase() && p.id !== editingId
        );
        if (duplicate) {
            errors.sku = `SKU "${sku}" is already used by another product.`;
        }
    }

    if (category.length < 2) {
        errors.category = "Category must be at least 2 characters.";
    }

    if (!Number.isFinite(price) || price <= 0) {
        errors.price = "Price must be a valid number greater than 0.";
    }

    if (values.stock === "" || !Number.isInteger(stock) || stock < 0) {
        errors.stock = "Stock quantity must be a whole number (0 or more).";
    }

    if (
        values.lowStockThreshold === "" ||
        !Number.isInteger(lowStockThreshold) ||
        lowStockThreshold < 0
    ) {
        errors.lowStockThreshold = "Low-stock threshold must be a whole number (0 or more).";
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
        sanitized: {
            name,
            sku,
            category,
            price: Math.round(price * 100) / 100,
            stock,
            lowStockThreshold,
        },
    };
}

function openProductFormModal(product = null) {
    const isEdit = Boolean(product);
    const products = getData(STORAGE_KEYS.PRODUCTS);
    const categorySuggestions = Array.from(
        new Set([...DEFAULT_CATEGORIES, ...getUniqueCategories(products)])
    ).sort((a, b) => a.localeCompare(b));

    const datalistOptions = categorySuggestions
        .map((cat) => `<option value="${escapeHTML(cat)}"></option>`)
        .join("");

    openFormModal({
        title: isEdit ? `Edit Product — ${product.name}` : "Add New Product",
        bodyHTML: `
            <form id="product-form" novalidate>
                <div class="form-grid">
                    <div class="form-field full-width">
                        <label for="prod-name">Product Name *</label>
                        <input
                            id="prod-name"
                            name="name"
                            type="text"
                            class="input"
                            placeholder="e.g., Wireless Mouse"
                            value="${escapeHTML(product?.name || "")}"
                            required
                        />
                        <span class="form-error" data-error-for="name"></span>
                    </div>

                    <div class="form-field">
                        <label for="prod-sku">SKU *</label>
                        <input
                            id="prod-sku"
                            name="sku"
                            type="text"
                            class="input"
                            placeholder="e.g., WM-001"
                            value="${escapeHTML(product?.sku || "")}"
                            required
                        />
                        <span class="form-error" data-error-for="sku"></span>
                    </div>

                    <div class="form-field">
                        <label for="prod-category">Category *</label>
                        <input
                            id="prod-category"
                            name="category"
                            type="text"
                            class="input"
                            list="product-category-options"
                            placeholder="e.g., Electronics"
                            value="${escapeHTML(product?.category || "")}"
                            required
                        />
                        <datalist id="product-category-options">
                            ${datalistOptions}
                        </datalist>
                        <span class="form-error" data-error-for="category"></span>
                    </div>

                    <div class="form-field">
                        <label for="prod-price">Price (৳) *</label>
                        <input
                            id="prod-price"
                            name="price"
                            type="number"
                            step="0.01"
                            min="0.01"
                            class="input"
                            placeholder="0.00"
                            value="${product ? escapeHTML(product.price) : ""}"
                            required
                        />
                        <span class="form-error" data-error-for="price"></span>
                    </div>

                    <div class="form-field">
                        <label for="prod-stock">Stock Quantity *</label>
                        <input
                            id="prod-stock"
                            name="stock"
                            type="number"
                            step="1"
                            min="0"
                            class="input"
                            placeholder="0"
                            value="${product ? escapeHTML(product.stock) : "0"}"
                            required
                        />
                        <span class="form-error" data-error-for="stock"></span>
                    </div>

                    <div class="form-field full-width">
                        <label for="prod-threshold">Low-Stock Threshold *</label>
                        <input
                            id="prod-threshold"
                            name="lowStockThreshold"
                            type="number"
                            step="1"
                            min="0"
                            class="input"
                            placeholder="5"
                            value="${product ? escapeHTML(product.lowStockThreshold) : "5"}"
                            required
                        />
                        <span class="form-error" data-error-for="lowStockThreshold"></span>
                    </div>
                </div>

                <div class="modal-footer">
                    <button type="button" id="product-form-cancel" class="btn btn-secondary">Cancel</button>
                    <button type="submit" class="btn btn-primary">
                        ${isEdit ? "Save Changes" : "Create Product"}
                    </button>
                </div>
            </form>
        `,
        onMount: (bodyEl) => {
            const form = bodyEl.querySelector("#product-form");
            const cancelBtn = bodyEl.querySelector("#product-form-cancel");
            const nameInput = bodyEl.querySelector("#prod-name");

            nameInput?.focus();
            cancelBtn?.addEventListener("click", closeFormModal);

            form?.addEventListener("submit", (event) => {
                event.preventDefault();

                const formData = new FormData(form);
                const rawValues = {
                    name: String(formData.get("name") ?? ""),
                    sku: String(formData.get("sku") ?? ""),
                    category: String(formData.get("category") ?? ""),
                    price: String(formData.get("price") ?? "").trim(),
                    stock: String(formData.get("stock") ?? "").trim(),
                    lowStockThreshold: String(formData.get("lowStockThreshold") ?? "").trim(),
                };

                const currentProducts = getData(STORAGE_KEYS.PRODUCTS);
                const { isValid, errors, sanitized } = validateProductInput(
                    rawValues,
                    currentProducts,
                    product?.id || null
                );

                form.querySelectorAll(".form-error").forEach((el) => {
                    el.textContent = "";
                });
                form.querySelectorAll(".input").forEach((el) => {
                    el.classList.remove("input-invalid");
                });

                if (!isValid) {
                    Object.entries(errors).forEach(([field, msg]) => {
                        const errorEl = form.querySelector(`[data-error-for="${field}"]`);
                        const inputEl = form.querySelector(`[name="${field}"]`);
                        if (errorEl) errorEl.textContent = msg;
                        if (inputEl) inputEl.classList.add("input-invalid");
                    });
                    showToast("Please fix the validation errors in the form.", "error");
                    return;
                }

                const now = new Date().toISOString();

                if (isEdit) {
                    const index = currentProducts.findIndex((p) => p.id === product.id);
                    if (index === -1) {
                        showToast("Product no longer exists.", "error");
                        closeFormModal();
                        renderProductsTable();
                        return;
                    }

                    const previousStock = Number(currentProducts[index].stock);
                    const updatedProduct = {
                        ...currentProducts[index],
                        ...sanitized,
                        updatedAt: now,
                    };

                    currentProducts[index] = updatedProduct;
                    saveData(STORAGE_KEYS.PRODUCTS, currentProducts);

                    if (previousStock !== sanitized.stock) {
                        addStockMovement({
                            productId: updatedProduct.id,
                            productName: updatedProduct.name,
                            sku: updatedProduct.sku,
                            previousStock,
                            change: sanitized.stock - previousStock,
                            newStock: sanitized.stock,
                            reason: "Updated via Product Edit",
                        });
                    }

                    addActivity(
                        `Updated product "${updatedProduct.name}" (${updatedProduct.sku})`,
                        "product"
                    );
                    showToast(`"${updatedProduct.name}" updated successfully.`, "success");
                } else {
                    const newProduct = {
                        id: generateId("PRD"),
                        ...sanitized,
                        createdAt: now,
                        updatedAt: now,
                    };

                    currentProducts.unshift(newProduct);
                    saveData(STORAGE_KEYS.PRODUCTS, currentProducts);

                    if (newProduct.stock > 0) {
                        addStockMovement({
                            productId: newProduct.id,
                            productName: newProduct.name,
                            sku: newProduct.sku,
                            previousStock: 0,
                            change: newProduct.stock,
                            newStock: newProduct.stock,
                            reason: "Initial stock on product creation",
                        });
                    }

                    addActivity(
                        `Created product "${newProduct.name}" (${newProduct.sku}) — Stock: ${newProduct.stock}`,
                        "product"
                    );
                    showToast(`"${newProduct.name}" added to catalog.`, "success");
                }

                closeFormModal();
                syncCategorySelect();
                renderProductsTable();
                emitDataChanged();
            });
        },
    });
}

async function handleDeleteProduct(productId) {
    const products = getData(STORAGE_KEYS.PRODUCTS);
    const target = products.find((p) => p.id === productId);
    if (!target) {
        showToast("Product not found.", "error");
        renderProductsTable();
        return;
    }

    const orders = getData(STORAGE_KEYS.ORDERS);
    const hasOrders = orders.some((order) =>
        (order.items || []).some((item) => item.productId === productId)
    );

    const extraNote = hasOrders
        ? " Past orders referencing this item will retain their saved snapshot."
        : "";

    const confirmed = await showConfirmModal({
        title: "Delete Product",
        message: `Are you sure you want to delete "${target.name}" (${target.sku})?${extraNote}`,
        confirmText: "Delete Product",
        isDanger: true,
    });

    if (!confirmed) return;

    const updatedProducts = products.filter((p) => p.id !== productId);
    saveData(STORAGE_KEYS.PRODUCTS, updatedProducts);

    addActivity(
        `Deleted product "${target.name}" (${target.sku})`,
        "product"
    );
    showToast(`"${target.name}" was deleted.`, "success");

    syncCategorySelect();
    renderProductsTable();
    emitDataChanged();
}

function handleExportProductsCSV() {
    const products = getFilteredAndSortedProducts(getData(STORAGE_KEYS.PRODUCTS));
    if (products.length === 0) {
        showToast("No products to export.", "warning");
        return;
    }

    exportCSV(
        `stockflow-products-${new Date().toISOString().slice(0, 10)}.csv`,
        ["ID", "Name", "SKU", "Category", "Price", "Stock", "LowStockThreshold"],
        products.map((p) => [
            p.id,
            p.name,
            p.sku,
            p.category,
            p.price,
            p.stock,
            p.lowStockThreshold,
        ])
    );
    showToast(`Exported ${products.length} product(s) to CSV.`, "success");
}

function openImportProductsModal() {
    openFormModal({
        title: "Import Products from CSV",
        bodyHTML: `
            <form id="import-csv-form" novalidate>
                <div class="form-grid">
                    <div class="form-field full-width">
                        <p class="cell-sub">
                            Required CSV columns: <strong>name, sku, category, price, stock, lowStockThreshold</strong>
                        </p>
                    </div>

                    <div class="form-field full-width">
                        <label for="csv-file-input">Select CSV File *</label>
                        <input
                            id="csv-file-input"
                            type="file"
                            accept=".csv,text/csv"
                            class="input"
                            required
                        />
                        <span class="form-error" data-error-for="csvFile"></span>
                    </div>
                </div>

                <div id="import-result-region"></div>

                <div class="modal-footer">
                    <button type="button" id="download-sample-csv-btn" class="btn btn-secondary">
                        Download Sample CSV
                    </button>
                    <button type="button" id="import-close-btn" class="btn btn-secondary">
                        Close
                    </button>
                    <button type="submit" class="btn btn-primary">
                        Import Products
                    </button>
                </div>
            </form>
        `,
        onMount: (bodyEl) => {
            const form = bodyEl.querySelector("#import-csv-form");
            const fileInput = bodyEl.querySelector("#csv-file-input");
            const errorEl = bodyEl.querySelector('[data-error-for="csvFile"]');
            const resultEl = bodyEl.querySelector("#import-result-region");
            const sampleBtn = bodyEl.querySelector("#download-sample-csv-btn");
            const closeBtn = bodyEl.querySelector("#import-close-btn");

            closeBtn?.addEventListener("click", closeFormModal);

            sampleBtn?.addEventListener("click", () => {
                exportCSV(
                    "stockflow-products-sample.csv",
                    ["name", "sku", "category", "price", "stock", "lowStockThreshold"],
                    [
                        ["Ergonomic Mouse Pad", "EMP-101", "Accessories", "450", "30", "8"],
                        ["27-inch Monitor", "MON-202", "Electronics", "18500", "6", "3"],
                    ]
                );
                showToast("Sample CSV template downloaded.", "info");
            });

            form?.addEventListener("submit", async (event) => {
                event.preventDefault();
                errorEl.textContent = "";
                resultEl.innerHTML = "";

                const file = fileInput?.files?.[0];
                if (!file) {
                    errorEl.textContent = "Please choose a .csv file first.";
                    return;
                }

                const text = await file.text();
                const rows = parseCSV(text);
                if (rows.length < 2) {
                    errorEl.textContent = "CSV must contain a header row and at least one product row.";
                    return;
                }

                const normalizeHeader = (h) =>
                    String(h || "")
                        .trim()
                        .toLowerCase()
                        .replace(/[\s_-]+/g, "");

                const headers = rows[0].map(normalizeHeader);
                const colIndex = {
                    name: headers.indexOf("name"),
                    sku: headers.indexOf("sku"),
                    category: headers.indexOf("category"),
                    price: headers.indexOf("price"),
                    stock: headers.indexOf("stock"),
                    lowStockThreshold: headers.indexOf("lowstockthreshold"),
                };

                const missingCols = Object.entries(colIndex)
                    .filter(([, idx]) => idx === -1)
                    .map(([key]) => key);

                if (missingCols.length > 0) {
                    errorEl.textContent = `Missing required column(s): ${missingCols.join(", ")}`;
                    return;
                }

                const existingProducts = getData(STORAGE_KEYS.PRODUCTS);
                const workingProducts = [...existingProducts];
                const imported = [];
                const rowErrors = [];
                const now = new Date().toISOString();

                for (let r = 1; r < rows.length; r += 1) {
                    const row = rows[r];
                    const rawValues = {
                        name: row[colIndex.name] ?? "",
                        sku: row[colIndex.sku] ?? "",
                        category: row[colIndex.category] ?? "",
                        price: String(row[colIndex.price] ?? "").trim(),
                        stock: String(row[colIndex.stock] ?? "").trim(),
                        lowStockThreshold: String(row[colIndex.lowStockThreshold] ?? "").trim(),
                    };

                    const check = validateProductInput(rawValues, workingProducts, null);
                    if (!check.isValid) {
                        const reasons = Object.values(check.errors).join(" ");
                        rowErrors.push(`Row ${r + 1}: ${reasons}`);
                        continue;
                    }

                    const newProduct = {
                        id: generateId("PRD"),
                        ...check.sanitized,
                        createdAt: now,
                        updatedAt: now,
                    };

                    workingProducts.unshift(newProduct);
                    imported.push(newProduct);

                    if (newProduct.stock > 0) {
                        addStockMovement({
                            productId: newProduct.id,
                            productName: newProduct.name,
                            sku: newProduct.sku,
                            previousStock: 0,
                            change: newProduct.stock,
                            newStock: newProduct.stock,
                            reason: "Imported via CSV",
                        });
                    }
                }

                if (imported.length > 0) {
                    saveData(STORAGE_KEYS.PRODUCTS, workingProducts);
                    addActivity(
                        `Imported ${imported.length} product(s) from CSV (${rowErrors.length} skipped)`,
                        "product"
                    );
                    syncCategorySelect();
                    renderProductsTable();
                    emitDataChanged();
                    showToast(`Imported ${imported.length} product(s) from CSV.`, "success");
                } else {
                    showToast("No valid rows were imported from CSV.", "warning");
                }

                const errorsListHTML = rowErrors.length
                    ? `<ul class="import-error-list">${rowErrors
                          .map((msg) => `<li>${escapeHTML(msg)}</li>`)
                          .join("")}</ul>`
                    : "";

                resultEl.innerHTML = `
                    <div class="import-summary-box">
                        <strong>Import Summary:</strong> ${imported.length} imported, ${rowErrors.length} skipped.
                        ${errorsListHTML}
                    </div>
                `;
            });
        },
    });
}

function syncCategorySelect() {
    const categorySelect = document.getElementById("product-category-filter");
    if (!categorySelect) return;

    const products = getData(STORAGE_KEYS.PRODUCTS);
    const categories = getUniqueCategories(products);

    if (
        filterState.category !== "all" &&
        !categories.some((c) => c.toLowerCase() === filterState.category.toLowerCase())
    ) {
        filterState.category = "all";
    }

    categorySelect.innerHTML = [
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

function renderProductsTable() {
    const region = document.getElementById("products-table-region");
    const countMeta = document.getElementById("products-count-meta");
    if (!region) return;

    const allProducts = getData(STORAGE_KEYS.PRODUCTS);
    const visibleProducts = getFilteredAndSortedProducts(allProducts);

    if (countMeta) {
        countMeta.textContent = `Showing ${visibleProducts.length} of ${allProducts.length} product(s)`;
    }

    if (allProducts.length === 0) {
        region.innerHTML = renderEmptyState({
            title: "No products in catalog",
            message: "Add your first product to start tracking inventory and orders.",
            actionText: "+ Add Product",
            actionAttr: 'data-action="empty-add-product"',
        });
        region
            .querySelector('[data-action="empty-add-product"]')
            ?.addEventListener("click", () => openProductFormModal());
        return;
    }

    if (visibleProducts.length === 0) {
        region.innerHTML = renderEmptyState({
            title: "No matching products",
            message: "Try adjusting your search query or category filter.",
            actionText: "Clear Filters",
            actionAttr: 'data-action="clear-product-filters"',
        });
        region
            .querySelector('[data-action="clear-product-filters"]')
            ?.addEventListener("click", () => {
                filterState.search = "";
                filterState.category = "all";
                filterState.sort = "newest";

                const searchInput = document.getElementById("product-search-input");
                const categorySelect = document.getElementById("product-category-filter");
                const sortSelect = document.getElementById("product-sort-select");
                if (searchInput) searchInput.value = "";
                if (categorySelect) categorySelect.value = "all";
                if (sortSelect) sortSelect.value = "newest";

                renderProductsTable();
            });
        return;
    }

    const rowsHTML = visibleProducts
        .map((product) => {
            const status = getStockStatus(product);
            return `
                <tr>
                    <td>
                        <div class="cell-primary">${escapeHTML(product.name)}</div>
                        <div class="cell-sub">${escapeHTML(product.id)}</div>
                    </td>
                    <td><span class="sku-code">${escapeHTML(product.sku)}</span></td>
                    <td>${escapeHTML(product.category)}</td>
                    <td>${formatCurrency(product.price)}</td>
                    <td>
                        <div class="cell-primary">${escapeHTML(product.stock)}</div>
                        <span class="badge ${status.badgeClass}">${status.label}</span>
                    </td>
                    <td>${escapeHTML(product.lowStockThreshold)}</td>
                    <td>
                        <div class="table-actions">
                            <button
                                type="button"
                                class="btn btn-secondary btn-sm"
                                data-edit-product="${escapeHTML(product.id)}"
                            >
                                Edit
                            </button>
                            <button
                                type="button"
                                class="btn btn-danger btn-sm"
                                data-delete-product="${escapeHTML(product.id)}"
                            >
                                Delete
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
                        <th>Category</th>
                        <th>Price</th>
                        <th>Stock</th>
                        <th>Threshold</th>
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

function mountProductsShell(container) {
    container.innerHTML = `
        <div class="section-toolbar">
            <div class="filter-group">
                <input
                    type="search"
                    id="product-search-input"
                    class="input search-input"
                    placeholder="Search by name, SKU, or category..."
                    value="${escapeHTML(filterState.search)}"
                    aria-label="Search products"
                />

                <select id="product-category-filter" class="select" aria-label="Filter by category">
                    <option value="all">All Categories</option>
                </select>

                <select id="product-sort-select" class="select" aria-label="Sort products">
                    <option value="newest">Sort: Newest</option>
                    <option value="name-asc">Name: A → Z</option>
                    <option value="price-asc">Price: Low → High</option>
                    <option value="price-desc">Price: High → Low</option>
                    <option value="stock-asc">Stock: Low → High</option>
                    <option value="stock-desc">Stock: High → Low</option>
                </select>
            </div>

            <div class="action-group">
                <button type="button" id="import-products-csv-btn" class="btn btn-secondary">
                    Import CSV
                </button>
                <button type="button" id="export-products-csv-btn" class="btn btn-secondary">
                    Export CSV
                </button>
                <button type="button" id="add-product-btn" class="btn btn-primary">
                    + Add Product
                </button>
            </div>
        </div>

        <div class="panel">
            <div class="panel-header">
                <h3>Product Catalog</h3>
                <span id="products-count-meta" class="results-meta"></span>
            </div>
            <div id="products-table-region"></div>
        </div>
    `;

    const searchInput = document.getElementById("product-search-input");
    const categorySelect = document.getElementById("product-category-filter");
    const sortSelect = document.getElementById("product-sort-select");
    const addBtn = document.getElementById("add-product-btn");
    const importCsvBtn = document.getElementById("import-products-csv-btn");
    const exportCsvBtn = document.getElementById("export-products-csv-btn");
    const tableRegion = document.getElementById("products-table-region");

    if (sortSelect) sortSelect.value = filterState.sort;

    searchInput?.addEventListener("input", (event) => {
        filterState.search = event.target.value;
        renderProductsTable();
    });

    categorySelect?.addEventListener("change", (event) => {
        filterState.category = event.target.value;
        renderProductsTable();
    });

    sortSelect?.addEventListener("change", (event) => {
        filterState.sort = event.target.value;
        renderProductsTable();
    });

    addBtn?.addEventListener("click", () => openProductFormModal());
    importCsvBtn?.addEventListener("click", openImportProductsModal);
    exportCsvBtn?.addEventListener("click", handleExportProductsCSV);

    tableRegion?.addEventListener("click", (event) => {
        const editBtn = event.target.closest("[data-edit-product]");
        if (editBtn) {
            const products = getData(STORAGE_KEYS.PRODUCTS);
            const product = products.find((p) => p.id === editBtn.dataset.editProduct);
            if (product) openProductFormModal(product);
            return;
        }

        const deleteBtn = event.target.closest("[data-delete-product]");
        if (deleteBtn) {
            handleDeleteProduct(deleteBtn.dataset.deleteProduct);
        }
    });
}

export function renderProducts() {
    const container = document.getElementById("products-content");
    if (!container) return;

    if (!container.querySelector("#products-table-region")) {
        mountProductsShell(container);
    }

    syncCategorySelect();
    renderProductsTable();
}
