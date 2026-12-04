const currencyFormatter = new Intl.NumberFormat("en-BD", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
});

export function formatCurrency(amount) {
    const num = Number(amount);
    if (!Number.isFinite(num)) return "৳0";
    return `৳${currencyFormatter.format(num)}`;
}

export function formatDateTime(isoString) {
    if (!isoString) return "—";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
}

export function escapeHTML(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

export function getStockStatus(product) {
    const stock = Number(product?.stock ?? 0);
    const threshold = Number(product?.lowStockThreshold ?? 0);

    if (stock <= 0) {
        return { key: "out_of_stock", label: "Out of Stock", badgeClass: "badge-danger" };
    }
    if (stock <= threshold) {
        return { key: "low_stock", label: "Low Stock", badgeClass: "badge-warning" };
    }
    return { key: "in_stock", label: "In Stock", badgeClass: "badge-success" };
}

export function showToast(message, type = "info", duration = 3500) {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.setAttribute("role", "status");

    const icons = {
        success: "✓",
        error: "✕",
        warning: "!",
        info: "i",
    };

    toast.innerHTML = `
        <span class="toast-icon" aria-hidden="true">${icons[type] || icons.info}</span>
        <span class="toast-message">${escapeHTML(message)}</span>
        <button type="button" class="toast-close" aria-label="Close notification">&times;</button>
    `;

    const dismiss = () => {
        toast.classList.add("toast-exit");
        toast.addEventListener("animationend", () => toast.remove(), { once: true });
        setTimeout(() => toast.remove(), 250);
    };

    toast.querySelector(".toast-close").addEventListener("click", dismiss);
    container.appendChild(toast);

    if (duration > 0) {
        setTimeout(dismiss, duration);
    }
}

export function showConfirmModal({
    title = "Confirm Action",
    message = "Are you sure you want to continue?",
    confirmText = "Confirm",
    cancelText = "Cancel",
    isDanger = false,
} = {}) {
    const modal = document.getElementById("confirm-modal");
    const titleEl = document.getElementById("confirm-modal-title");
    const messageEl = document.getElementById("confirm-modal-message");
    const confirmBtn = document.getElementById("confirm-modal-accept");
    const cancelBtn = document.getElementById("confirm-modal-cancel");
    const closeBtn = document.getElementById("confirm-modal-close");

    if (!modal || !confirmBtn || !cancelBtn) {
        return Promise.resolve(window.confirm(message));
    }

    titleEl.textContent = title;
    messageEl.textContent = message;
    confirmBtn.textContent = confirmText;
    cancelBtn.textContent = cancelText;
    confirmBtn.className = isDanger ? "btn btn-danger" : "btn btn-primary";

    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    confirmBtn.focus();

    return new Promise((resolve) => {
        const cleanup = (result) => {
            if (document.activeElement && modal.contains(document.activeElement)) {
                document.activeElement.blur();
            }
            modal.classList.remove("open");
            modal.setAttribute("aria-hidden", "true");
            confirmBtn.removeEventListener("click", onConfirm);
            cancelBtn.removeEventListener("click", onCancel);
            closeBtn?.removeEventListener("click", onCancel);
            modal.removeEventListener("click", onBackdrop);
            document.removeEventListener("keydown", onKeyDown);
            resolve(result);
        };

        const onConfirm = () => cleanup(true);
        const onCancel = () => cleanup(false);
        const onBackdrop = (event) => {
            if (event.target === modal) cleanup(false);
        };
        const onKeyDown = (event) => {
            if (event.key === "Escape") cleanup(false);
        };

        confirmBtn.addEventListener("click", onConfirm);
        cancelBtn.addEventListener("click", onCancel);
        closeBtn?.addEventListener("click", onCancel);
        modal.addEventListener("click", onBackdrop);
        document.addEventListener("keydown", onKeyDown);
    });
}

export function openFormModal({ title, bodyHTML, onMount } = {}) {
    const modal = document.getElementById("app-modal");
    const titleEl = document.getElementById("app-modal-title");
    const bodyEl = document.getElementById("app-modal-body");
    if (!modal || !titleEl || !bodyEl) return;

    titleEl.textContent = title || "";
    bodyEl.innerHTML = bodyHTML || "";
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");

    if (typeof onMount === "function") {
        onMount(bodyEl);
    }
}

export function closeFormModal() {
    const modal = document.getElementById("app-modal");
    const bodyEl = document.getElementById("app-modal-body");
    if (!modal) return;
    if (document.activeElement && modal.contains(document.activeElement)) {
        document.activeElement.blur();
    }
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    if (bodyEl) bodyEl.innerHTML = "";
}

export function renderEmptyState({
    title = "No records found",
    message = "There is nothing to display yet.",
    actionText = "",
    actionAttr = "",
} = {}) {
    const actionButton = actionText
        ? `<button type="button" class="btn btn-primary" ${actionAttr}>${escapeHTML(actionText)}</button>`
        : "";

    return `
        <div class="empty-state">
            <div class="empty-state-icon" aria-hidden="true">📦</div>
            <h4>${escapeHTML(title)}</h4>
            <p>${escapeHTML(message)}</p>
            ${actionButton}
        </div>
    `;
}

export function renderLoadingState(message = "Loading data...") {
    return `
        <div class="loading-state" role="status">
            <span class="spinner" aria-hidden="true"></span>
            <span>${escapeHTML(message)}</span>
        </div>
    `;
}

function escapeCSVCell(value) {
    const str = String(value ?? "");
    if (/[",\n\r]/.test(str)) {
        return `"${str.replaceAll('"', '""')}"`;
    }
    return str;
}

export function exportCSV(filename, headers, rows) {
    const lines = [
        headers.map(escapeCSVCell).join(","),
        ...rows.map((row) => row.map(escapeCSVCell).join(",")),
    ];
    const csvContent = lines.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

export function parseCSV(text) {
    const rows = [];
    let currentRow = [];
    let currentCell = "";
    let inQuotes = false;

    const input = String(text ?? "").replace(/^\uFEFF/, "");

    for (let i = 0; i < input.length; i += 1) {
        const char = input[i];
        const nextChar = input[i + 1];

        if (inQuotes) {
            if (char === '"' && nextChar === '"') {
                currentCell += '"';
                i += 1;
            } else if (char === '"') {
                inQuotes = false;
            } else {
                currentCell += char;
            }
        } else if (char === '"') {
            inQuotes = true;
        } else if (char === ",") {
            currentRow.push(currentCell.trim());
            currentCell = "";
        } else if (char === "\r" && nextChar === "\n") {
            currentRow.push(currentCell.trim());
            if (currentRow.some((cell) => cell !== "")) rows.push(currentRow);
            currentRow = [];
            currentCell = "";
            i += 1;
        } else if (char === "\n" || char === "\r") {
            currentRow.push(currentCell.trim());
            if (currentRow.some((cell) => cell !== "")) rows.push(currentRow);
            currentRow = [];
            currentCell = "";
        } else {
            currentCell += char;
        }
    }

    currentRow.push(currentCell.trim());
    if (currentRow.some((cell) => cell !== "")) {
        rows.push(currentRow);
    }

    return rows;
}
