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
    formatDateTime,
    openFormModal,
    renderEmptyState,
    showConfirmModal,
    showToast,
} from "./utils.js";

const ORDER_STATUSES = [
    "Pending",
    "Processing",
    "Shipped",
    "Completed",
    "Cancelled",
];

// Forward-only state machine; terminal states (Completed, Cancelled) cannot transition.
const ALLOWED_STATUS_TRANSITIONS = {
    Pending: ["Processing", "Shipped", "Completed"],
    Processing: ["Shipped", "Completed"],
    Shipped: ["Completed"],
    Completed: [],
    Cancelled: [],
};

const STATUS_BADGE_MAP = {
    Pending: "badge-warning",
    Processing: "badge-info",
    Shipped: "badge-primary",
    Completed: "badge-success",
    Cancelled: "badge-danger",
};

const filterState = {
    search: "",
    status: "all",
    sort: "newest",
};

function emitDataChanged() {
    window.dispatchEvent(new CustomEvent("stockflow:data-changed"));
}

function getStatusBadgeClass(status) {
    return STATUS_BADGE_MAP[status] || "badge-neutral";
}

function getFilteredOrders(orders) {
    const query = filterState.search.trim().toLowerCase();

    const filtered = orders.filter((order) => {
        if (filterState.status !== "all" && order.status !== filterState.status) {
            return false;
        }
        if (!query) return true;

        const matchesMeta =
            (order.id || "").toLowerCase().includes(query) ||
            (order.customerName || "").toLowerCase().includes(query) ||
            (order.customerEmail || "").toLowerCase().includes(query);

        const matchesItems = (order.items || []).some(
            (item) =>
                (item.productName || "").toLowerCase().includes(query) ||
                (item.sku || "").toLowerCase().includes(query)
        );

        return matchesMeta || matchesItems;
    });

    const sorted = [...filtered];
    switch (filterState.sort) {
        case "oldest":
            sorted.sort(
                (a, b) =>
                    new Date(a.createdAt || 0).getTime() -
                    new Date(b.createdAt || 0).getTime()
            );
            break;
        case "total-desc":
            sorted.sort((a, b) => Number(b.totalAmount) - Number(a.totalAmount));
            break;
        case "total-asc":
            sorted.sort((a, b) => Number(a.totalAmount) - Number(b.totalAmount));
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

function createOrderWithStockCheck({ customerName, customerEmail, rawItems }) {
    const products = getData(STORAGE_KEYS.PRODUCTS);
    const orders = getData(STORAGE_KEYS.ORDERS);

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
        aggregatedMap.set(
            item.productId,
            (aggregatedMap.get(item.productId) || 0) + qty
        );
    }

    if (aggregatedMap.size === 0) {
        return { ok: false, error: "Please add at least one product to the order." };
    }

    // Atomic validation: verify ALL products have enough stock before mutating anything.
    const productIndexMap = new Map();
    const orderItems = [];

    for (const [productId, totalQty] of aggregatedMap.entries()) {
        const pIndex = products.findIndex((p) => p.id === productId);
        if (pIndex === -1) {
            return { ok: false, error: "One of the selected products no longer exists." };
        }

        const product = products[pIndex];
        const available = Number(product.stock);

        if (available < totalQty) {
            return {
                ok: false,
                error: `Insufficient stock for "${product.name}" (${product.sku}): requested ${totalQty}, available ${available}.`,
            };
        }

        productIndexMap.set(productId, pIndex);
        orderItems.push({
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            unitPrice: Number(product.price),
            quantity: totalQty,
            subtotal: Math.round(Number(product.price) * totalQty * 100) / 100,
        });
    }

    const now = new Date().toISOString();
    const orderId = generateId("ORD");
    const totalAmount =
        Math.round(
            orderItems.reduce((sum, item) => sum + item.subtotal, 0) * 100
        ) / 100;

    // Deduct stock for all items now that atomic validation passed.
    for (const item of orderItems) {
        const pIndex = productIndexMap.get(item.productId);
        const product = products[pIndex];
        const previousStock = Number(product.stock);
        const newStock = previousStock - item.quantity;

        products[pIndex] = {
            ...product,
            stock: newStock,
            updatedAt: now,
        };

        addStockMovement({
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            previousStock,
            change: -item.quantity,
            newStock,
            reason: `Order ${orderId} created`,
        });
    }

    const newOrder = {
        id: orderId,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        status: "Pending",
        stockRestored: false,
        items: orderItems,
        totalAmount,
        createdAt: now,
        updatedAt: now,
    };

    orders.unshift(newOrder);
    saveData(STORAGE_KEYS.PRODUCTS, products);
    saveData(STORAGE_KEYS.ORDERS, orders);

    addActivity(
        `Created order ${orderId} for ${newOrder.customerName} (${formatCurrency(totalAmount)}, ${orderItems.length} item(s))`,
        "order"
    );

    emitDataChanged();
    return { ok: true, order: newOrder };
}

function updateOrderStatus(orderId, nextStatus) {
    const orders = getData(STORAGE_KEYS.ORDERS);
    const index = orders.findIndex((o) => o.id === orderId);
    if (index === -1) {
        showToast("Order not found.", "error");
        return false;
    }

    const order = orders[index];
    const currentStatus = order.status;

    if (currentStatus === nextStatus) {
        return false;
    }

    const allowedNext = ALLOWED_STATUS_TRANSITIONS[currentStatus] || [];
    if (!allowedNext.includes(nextStatus)) {
        showToast(
            `Cannot change order ${order.id} from "${currentStatus}" to "${nextStatus}".`,
            "error"
        );
        return false;
    }

    orders[index] = {
        ...order,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
    };

    saveData(STORAGE_KEYS.ORDERS, orders);
    addActivity(
        `Updated order ${order.id} status from ${currentStatus} to ${nextStatus}`,
        "order"
    );
    emitDataChanged();
    showToast(`Order ${order.id} moved to ${nextStatus}.`, "success");
    return true;
}

async function handleCancelOrder(orderId) {
    const orders = getData(STORAGE_KEYS.ORDERS);
    const index = orders.findIndex((o) => o.id === orderId);
    if (index === -1) {
        showToast("Order not found.", "error");
        return;
    }

    const order = orders[index];

    if (order.status === "Cancelled" || order.stockRestored === true) {
        showToast(`Order ${order.id} is already cancelled.`, "warning");
        return;
    }

    if (order.status === "Completed") {
        showToast("Completed orders cannot be cancelled.", "error");
        return;
    }

    const confirmed = await showConfirmModal({
        title: `Cancel Order ${order.id}`,
        message: `Are you sure you want to cancel this order for "${order.customerName}"? All item quantities will be restored to inventory.`,
        confirmText: "Cancel Order & Restore Stock",
        isDanger: true,
    });

    if (!confirmed) return;

    // Re-read fresh state right before mutating to guarantee idempotency.
    const freshOrders = getData(STORAGE_KEYS.ORDERS);
    const freshIndex = freshOrders.findIndex((o) => o.id === orderId);
    if (freshIndex === -1) return;

    const freshOrder = freshOrders[freshIndex];
    if (freshOrder.status === "Cancelled" || freshOrder.stockRestored === true) {
        showToast(`Order ${freshOrder.id} was already cancelled.`, "warning");
        renderOrdersDynamic();
        return;
    }

    if (freshOrder.status === "Completed") {
        showToast("Completed orders cannot be cancelled.", "error");
        renderOrdersDynamic();
        return;
    }

    const products = getData(STORAGE_KEYS.PRODUCTS);
    const now = new Date().toISOString();
    let missingProductCount = 0;

    for (const item of freshOrder.items || []) {
        const pIndex = products.findIndex((p) => p.id === item.productId);
        if (pIndex === -1) {
            missingProductCount += 1;
            continue;
        }

        const product = products[pIndex];
        const previousStock = Number(product.stock);
        const newStock = previousStock + Number(item.quantity);

        products[pIndex] = {
            ...product,
            stock: newStock,
            updatedAt: now,
        };

        addStockMovement({
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            previousStock,
            change: Number(item.quantity),
            newStock,
            reason: `Order ${freshOrder.id} cancelled — stock restored`,
        });
    }

    freshOrders[freshIndex] = {
        ...freshOrder,
        status: "Cancelled",
        stockRestored: true,
        updatedAt: now,
    };

    saveData(STORAGE_KEYS.PRODUCTS, products);
    saveData(STORAGE_KEYS.ORDERS, freshOrders);

    const missingNote =
        missingProductCount > 0
            ? ` (${missingProductCount} deleted catalog item(s) skipped)`
            : "";

    addActivity(
        `Cancelled order ${freshOrder.id} and restored stock${missingNote}`,
        "order"
    );

    emitDataChanged();
    renderOrdersDynamic();
    showToast(`Order ${freshOrder.id} cancelled and stock restored.`, "success");
}

function openCreateOrderModal() {
    const products = getData(STORAGE_KEYS.PRODUCTS);
    if (products.length === 0) {
        showToast("Add at least one product before creating an order.", "warning");
        return;
    }

    const buildProductOptions = (selectedId = "") => {
        return [
            `<option value="">Select product...</option>`,
            ...products.map((p) => {
                const stockLabel =
                    Number(p.stock) <= 0 ? "Out of stock" : `Stock: ${p.stock}`;
                return `
                    <option
                        value="${escapeHTML(p.id)}"
                        ${p.id === selectedId ? "selected" : ""}
                    >
                        ${escapeHTML(p.name)} (${escapeHTML(p.sku)}) — ${formatCurrency(p.price)} [${stockLabel}]
                    </option>
                `;
            }),
        ].join("");
    };

    const createRowElement = () => {
        const row = document.createElement("div");
        row.className = "order-item-row";
        row.innerHTML = `
            <select class="select order-item-product" aria-label="Order product">
                ${buildProductOptions()}
            </select>
            <input
                type="number"
                class="input order-item-qty"
                min="1"
                step="1"
                value="1"
                aria-label="Order quantity"
            />
            <span class="order-item-subtotal">৳0</span>
            <button type="button" class="btn btn-danger btn-sm order-remove-row" aria-label="Remove item">
                &times;
            </button>
        `;
        return row;
    };

    openFormModal({
        title: "Create Customer Order",
        bodyHTML: `
            <form id="create-order-form" novalidate>
                <div class="form-grid">
                    <div class="form-field">
                        <label for="order-customer-name">Customer Name *</label>
                        <input
                            id="order-customer-name"
                            name="customerName"
                            type="text"
                            class="input"
                            placeholder="e.g., Tanvir Ahmed"
                            required
                        />
                        <span class="form-error" data-error-for="customerName"></span>
                    </div>

                    <div class="form-field">
                        <label for="order-customer-email">Customer Email (optional)</label>
                        <input
                            id="order-customer-email"
                            name="customerEmail"
                            type="email"
                            class="input"
                            placeholder="e.g., tanvir@example.com"
                        />
                        <span class="form-error" data-error-for="customerEmail"></span>
                    </div>

                    <div class="form-field full-width">
                        <div class="panel-header" style="margin-bottom: 6px;">
                            <label>Order Items *</label>
                            <button type="button" id="add-order-item-btn" class="btn btn-secondary btn-sm">
                                + Add Item
                            </button>
                        </div>
                        <div id="order-items-container" class="order-items-box"></div>
                        <span class="form-error" data-error-for="items"></span>
                    </div>

                    <div class="form-field full-width">
                        <div class="order-total-bar">
                            <span>Order Total</span>
                            <span id="order-live-total">৳0</span>
                        </div>
                    </div>
                </div>

                <div class="modal-footer">
                    <button type="button" id="order-cancel-modal-btn" class="btn btn-secondary">Cancel</button>
                    <button type="submit" class="btn btn-primary">Place Order</button>
                </div>
            </form>
        `,
        onMount: (bodyEl) => {
            const form = bodyEl.querySelector("#create-order-form");
            const itemsContainer = bodyEl.querySelector("#order-items-container");
            const addItemBtn = bodyEl.querySelector("#add-order-item-btn");
            const totalEl = bodyEl.querySelector("#order-live-total");
            const cancelBtn = bodyEl.querySelector("#order-cancel-modal-btn");
            const customerInput = bodyEl.querySelector("#order-customer-name");

            const productMap = new Map(products.map((p) => [p.id, p]));

            const updateTotalsAndButtons = () => {
                const rows = Array.from(itemsContainer.querySelectorAll(".order-item-row"));
                let grandTotal = 0;

                rows.forEach((row) => {
                    const productId = row.querySelector(".order-item-product").value;
                    const qty = Number(row.querySelector(".order-item-qty").value);
                    const subtotalEl = row.querySelector(".order-item-subtotal");
                    const removeBtn = row.querySelector(".order-remove-row");

                    removeBtn.disabled = rows.length <= 1;

                    const prod = productMap.get(productId);
                    if (prod && Number.isInteger(qty) && qty > 0) {
                        const sub = Number(prod.price) * qty;
                        grandTotal += sub;
                        subtotalEl.textContent = formatCurrency(sub);
                    } else {
                        subtotalEl.textContent = "৳0";
                    }
                });

                totalEl.textContent = formatCurrency(grandTotal);
                const itemsErrorEl = form.querySelector('[data-error-for="items"]');
                if (itemsErrorEl) itemsErrorEl.textContent = "";
            };

            const appendRow = () => {
                itemsContainer.appendChild(createRowElement());
                updateTotalsAndButtons();
            };

            appendRow();
            customerInput?.focus();

            addItemBtn?.addEventListener("click", appendRow);
            cancelBtn?.addEventListener("click", closeFormModal);

            itemsContainer.addEventListener("change", (event) => {
                if (event.target.matches(".order-item-product, .order-item-qty")) {
                    updateTotalsAndButtons();
                }
            });

            itemsContainer.addEventListener("input", (event) => {
                if (event.target.matches(".order-item-qty")) {
                    updateTotalsAndButtons();
                }
            });

            itemsContainer.addEventListener("click", (event) => {
                const removeBtn = event.target.closest(".order-remove-row");
                if (!removeBtn) return;
                const rows = itemsContainer.querySelectorAll(".order-item-row");
                if (rows.length <= 1) return;
                removeBtn.closest(".order-item-row")?.remove();
                updateTotalsAndButtons();
            });

            form?.addEventListener("submit", (event) => {
                event.preventDefault();

                form.querySelectorAll(".form-error").forEach((el) => {
                    el.textContent = "";
                });
                form.querySelectorAll(".input").forEach((el) => {
                    el.classList.remove("input-invalid");
                });

                const customerName = String(customerInput.value ?? "").trim();
                const emailInput = form.querySelector("#order-customer-email");
                const customerEmail = String(emailInput.value ?? "").trim();

                let hasError = false;
                if (customerName.length < 2) {
                    form.querySelector('[data-error-for="customerName"]').textContent =
                        "Customer name must be at least 2 characters.";
                    customerInput.classList.add("input-invalid");
                    hasError = true;
                }

                if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
                    form.querySelector('[data-error-for="customerEmail"]').textContent =
                        "Please enter a valid email address or leave it blank.";
                    emailInput.classList.add("input-invalid");
                    hasError = true;
                }

                const rawItems = Array.from(
                    itemsContainer.querySelectorAll(".order-item-row")
                ).map((row) => ({
                    productId: row.querySelector(".order-item-product").value,
                    quantity: row.querySelector(".order-item-qty").value.trim(),
                }));

                if (hasError) {
                    showToast("Please fix the customer fields.", "error");
                    return;
                }

                const result = createOrderWithStockCheck({
                    customerName,
                    customerEmail,
                    rawItems,
                });

                if (!result.ok) {
                    form.querySelector('[data-error-for="items"]').textContent = result.error;
                    showToast(result.error, "error");
                    return;
                }

                closeFormModal();
                renderOrdersDynamic();
                showToast(
                    `Order ${result.order.id} created! Stock updated automatically.`,
                    "success"
                );
            });
        },
    });
}

function openOrderDetailsModal(order) {
    const itemsRows = (order.items || [])
        .map(
            (item) => `
                <tr>
                    <td>
                        <div class="cell-primary">${escapeHTML(item.productName)}</div>
                        <div class="cell-sub">${escapeHTML(item.sku)}</div>
                    </td>
                    <td>${formatCurrency(item.unitPrice)}</td>
                    <td>${escapeHTML(item.quantity)}</td>
                    <td><strong>${formatCurrency(item.subtotal)}</strong></td>
                </tr>
            `
        )
        .join("");

    openFormModal({
        title: `Order Details — ${order.id}`,
        bodyHTML: `
            <div class="order-detail-grid">
                <div>
                    <span>Customer</span>
                    <strong>${escapeHTML(order.customerName)}</strong>
                </div>
                <div>
                    <span>Email</span>
                    <strong>${escapeHTML(order.customerEmail || "Not provided")}</strong>
                </div>
                <div>
                    <span>Status</span>
                    <strong class="badge ${getStatusBadgeClass(order.status)}">${escapeHTML(order.status)}</strong>
                </div>
                <div>
                    <span>Created At</span>
                    <strong>${escapeHTML(formatDateTime(order.createdAt))}</strong>
                </div>
            </div>

            <div class="table-wrapper">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Product</th>
                            <th>Unit Price</th>
                            <th>Qty</th>
                            <th>Subtotal</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsRows}
                    </tbody>
                </table>
            </div>

            <div class="order-total-bar mt-20">
                <span>Total Amount</span>
                <span>${formatCurrency(order.totalAmount)}</span>
            </div>

            <div class="modal-footer">
                <button type="button" id="close-order-detail-btn" class="btn btn-primary">Close</button>
            </div>
        `,
        onMount: (bodyEl) => {
            bodyEl
                .querySelector("#close-order-detail-btn")
                ?.addEventListener("click", closeFormModal);
        },
    });
}

function renderOrderKPIs(orders) {
    const totalEl = document.getElementById("ord-total-count");
    const pendingEl = document.getElementById("ord-pending-count");
    const completedEl = document.getElementById("ord-completed-count");
    const cancelledEl = document.getElementById("ord-cancelled-count");

    if (totalEl) totalEl.textContent = String(orders.length);
    if (pendingEl) {
        pendingEl.textContent = String(
            orders.filter((o) => o.status === "Pending" || o.status === "Processing" || o.status === "Shipped").length
        );
    }
    if (completedEl) {
        completedEl.textContent = String(orders.filter((o) => o.status === "Completed").length);
    }
    if (cancelledEl) {
        cancelledEl.textContent = String(orders.filter((o) => o.status === "Cancelled").length);
    }
}

function renderOrdersTable() {
    const region = document.getElementById("orders-table-region");
    const countMeta = document.getElementById("orders-count-meta");
    if (!region) return;

    const allOrders = getData(STORAGE_KEYS.ORDERS);
    const visible = getFilteredOrders(allOrders);

    if (countMeta) {
        countMeta.textContent = `Showing ${visible.length} of ${allOrders.length} order(s)`;
    }

    if (allOrders.length === 0) {
        region.innerHTML = renderEmptyState({
            title: "No customer orders yet",
            message: "Create your first order to automatically deduct stock and track fulfillment.",
            actionText: "+ Create Order",
            actionAttr: 'data-action="empty-create-order"',
        });
        region
            .querySelector('[data-action="empty-create-order"]')
            ?.addEventListener("click", openCreateOrderModal);
        return;
    }

    if (visible.length === 0) {
        region.innerHTML = renderEmptyState({
            title: "No matching orders",
            message: "No orders matched your current search or status filter.",
            actionText: "Clear Filters",
            actionAttr: 'data-action="clear-order-filters"',
        });
        region
            .querySelector('[data-action="clear-order-filters"]')
            ?.addEventListener("click", () => {
                filterState.search = "";
                filterState.status = "all";
                filterState.sort = "newest";

                const searchEl = document.getElementById("order-search-input");
                const statusEl = document.getElementById("order-status-filter");
                const sortEl = document.getElementById("order-sort-select");
                if (searchEl) searchEl.value = "";
                if (statusEl) statusEl.value = "all";
                if (sortEl) sortEl.value = "newest";

                renderOrdersTable();
            });
        return;
    }

    const rowsHTML = visible
        .map((order) => {
            const allowedNext = ALLOWED_STATUS_TRANSITIONS[order.status] || [];
            const isTerminal =
                order.status === "Completed" || order.status === "Cancelled";
            const totalUnits = (order.items || []).reduce(
                (sum, item) => sum + Number(item.quantity || 0),
                0
            );

            const statusOptions = [order.status, ...allowedNext]
                .map(
                    (st) =>
                        `<option value="${escapeHTML(st)}" ${
                            st === order.status ? "selected" : ""
                        }>${escapeHTML(st)}</option>`
                )
                .join("");

            const cancelButton = isTerminal
                ? ""
                : `<button
                        type="button"
                        class="btn btn-danger btn-sm"
                        data-cancel-order="${escapeHTML(order.id)}"
                    >
                        Cancel
                    </button>`;

            return `
                <tr>
                    <td>
                        <div class="cell-primary">${escapeHTML(order.id)}</div>
                        <div class="cell-sub">${escapeHTML(formatDateTime(order.createdAt))}</div>
                    </td>
                    <td>
                        <div class="cell-primary">${escapeHTML(order.customerName)}</div>
                        <div class="cell-sub">${escapeHTML(order.customerEmail || "—")}</div>
                    </td>
                    <td>${(order.items || []).length} product(s) (${totalUnits} unit(s))</td>
                    <td><strong>${formatCurrency(order.totalAmount)}</strong></td>
                    <td>
                        <span class="badge ${getStatusBadgeClass(order.status)}">${escapeHTML(order.status)}</span>
                    </td>
                    <td>
                        <div class="table-actions">
                            <button
                                type="button"
                                class="btn btn-secondary btn-sm"
                                data-view-order="${escapeHTML(order.id)}"
                            >
                                Details
                            </button>
                            <select
                                class="select status-select-inline"
                                data-status-order="${escapeHTML(order.id)}"
                                aria-label="Update status for ${escapeHTML(order.id)}"
                                ${isTerminal ? "disabled" : ""}
                            >
                                ${statusOptions}
                            </select>
                            ${cancelButton}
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
                        <th>Order ID</th>
                        <th>Customer</th>
                        <th>Items</th>
                        <th>Total</th>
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

function renderOrdersDynamic() {
    const orders = getData(STORAGE_KEYS.ORDERS);
    renderOrderKPIs(orders);
    renderOrdersTable();
}

function mountOrdersShell(container) {
    container.innerHTML = `
        <div class="stats-grid">
            <article class="stat-card">
                <p>Total Orders</p>
                <h3 id="ord-total-count">0</h3>
            </article>
            <article class="stat-card">
                <p>Active Orders</p>
                <h3 id="ord-pending-count">0</h3>
            </article>
            <article class="stat-card">
                <p>Completed Orders</p>
                <h3 id="ord-completed-count">0</h3>
            </article>
            <article class="stat-card">
                <p>Cancelled Orders</p>
                <h3 id="ord-cancelled-count">0</h3>
            </article>
        </div>

        <div class="section-toolbar">
            <div class="filter-group">
                <input
                    type="search"
                    id="order-search-input"
                    class="input search-input"
                    placeholder="Search by order ID, customer, or product..."
                    value="${escapeHTML(filterState.search)}"
                    aria-label="Search orders"
                />

                <select id="order-status-filter" class="select" aria-label="Filter by order status">
                    <option value="all">All Statuses</option>
                    ${ORDER_STATUSES.map(
                        (status) =>
                            `<option value="${escapeHTML(status)}">${escapeHTML(status)}</option>`
                    ).join("")}
                </select>

                <select id="order-sort-select" class="select" aria-label="Sort orders">
                    <option value="newest">Sort: Newest</option>
                    <option value="oldest">Sort: Oldest</option>
                    <option value="total-desc">Total: High → Low</option>
                    <option value="total-asc">Total: Low → High</option>
                </select>
            </div>

            <div class="action-group">
                <button type="button" id="export-orders-csv-btn" class="btn btn-secondary">
                    Export CSV
                </button>
                <button type="button" id="create-order-btn" class="btn btn-primary">
                    + Create Order
                </button>
            </div>
        </div>

        <div class="panel">
            <div class="panel-header">
                <h3>Customer Orders</h3>
                <span id="orders-count-meta" class="results-meta"></span>
            </div>
            <div id="orders-table-region"></div>
        </div>
    `;

    const searchInput = document.getElementById("order-search-input");
    const statusSelect = document.getElementById("order-status-filter");
    const sortSelect = document.getElementById("order-sort-select");
    const createBtn = document.getElementById("create-order-btn");
    const tableRegion = document.getElementById("orders-table-region");

    if (statusSelect) statusSelect.value = filterState.status;
    if (sortSelect) sortSelect.value = filterState.sort;

    searchInput?.addEventListener("input", (event) => {
        filterState.search = event.target.value;
        renderOrdersTable();
    });

    statusSelect?.addEventListener("change", (event) => {
        filterState.status = event.target.value;
        renderOrdersTable();
    });

    sortSelect?.addEventListener("change", (event) => {
        filterState.sort = event.target.value;
        renderOrdersTable();
    });

    createBtn?.addEventListener("click", openCreateOrderModal);

    document
        .getElementById("export-orders-csv-btn")
        ?.addEventListener("click", () => {
            const orders = getFilteredOrders(getData(STORAGE_KEYS.ORDERS));
            if (orders.length === 0) {
                showToast("No orders to export.", "warning");
                return;
            }
            exportCSV(
                `stockflow-orders-${new Date().toISOString().slice(0, 10)}.csv`,
                ["Order ID", "Customer Name", "Customer Email", "Items Count", "Total Amount", "Status", "Created At"],
                orders.map((o) => [
                    o.id,
                    o.customerName,
                    o.customerEmail || "",
                    (o.items || []).reduce((sum, i) => sum + Number(i.quantity || 0), 0),
                    o.totalAmount,
                    o.status,
                    o.createdAt,
                ])
            );
            showToast(`Exported ${orders.length} order(s) to CSV.`, "success");
        });

    tableRegion?.addEventListener("click", (event) => {
        const viewBtn = event.target.closest("[data-view-order]");
        if (viewBtn) {
            const orders = getData(STORAGE_KEYS.ORDERS);
            const order = orders.find((o) => o.id === viewBtn.dataset.viewOrder);
            if (order) openOrderDetailsModal(order);
            return;
        }

        const cancelBtn = event.target.closest("[data-cancel-order]");
        if (cancelBtn) {
            handleCancelOrder(cancelBtn.dataset.cancelOrder);
        }
    });

    tableRegion?.addEventListener("change", (event) => {
        const statusSelectEl = event.target.closest("[data-status-order]");
        if (!statusSelectEl) return;

        const orderId = statusSelectEl.dataset.statusOrder;
        const nextStatus = statusSelectEl.value;
        updateOrderStatus(orderId, nextStatus);
        renderOrdersDynamic();
    });
}

export function renderOrders() {
    const container = document.getElementById("orders-content");
    if (!container) return;

    if (!container.querySelector("#orders-table-region")) {
        mountOrdersShell(container);
    }

    renderOrdersDynamic();
}
