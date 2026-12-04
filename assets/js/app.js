import {
    initializeStorage,
    resetDemoData,
    getData,
    STORAGE_KEYS,
} from "./storage.js";
import {
    closeFormModal,
    getStockStatus,
    showConfirmModal,
    showToast,
} from "./utils.js";
import { renderDashboard } from "./dashboard.js";
import { renderProducts } from "./products.js";
import { renderInventory } from "./inventory.js";
import { renderOrders } from "./orders.js";
import { renderActivity } from "./activity.js";

const SECTION_META = {
    dashboard: {
        title: "Dashboard",
        subtitle: "Real-time business overview & alerts",
        render: renderDashboard,
    },
    products: {
        title: "Products",
        subtitle: "Manage product catalog, pricing, and SKUs",
        render: renderProducts,
    },
    inventory: {
        title: "Inventory",
        subtitle: "Monitor stock levels, thresholds, and adjustment history",
        render: renderInventory,
    },
    orders: {
        title: "Orders",
        subtitle: "Create customer orders and track fulfillment status",
        render: renderOrders,
    },
    activity: {
        title: "Activity Log",
        subtitle: "Complete audit trail of system actions",
        render: renderActivity,
    },
};

let activeSection = "dashboard";

export function updateTopbarAlerts() {
    const products = getData(STORAGE_KEYS.PRODUCTS);
    const alertBtn = document.getElementById("low-stock-alert-btn");
    const alertText = document.getElementById("low-stock-alert-text");
    if (!alertBtn || !alertText) return;

    const lowCount = products.filter((p) => getStockStatus(p).key !== "in_stock").length;
    alertText.textContent =
        lowCount === 0 ? "All Stock Healthy" : `${lowCount} Low / Out of Stock`;
    alertBtn.classList.toggle("has-alerts", lowCount > 0);
}

export function navigateTo(sectionKey) {
    if (!SECTION_META[sectionKey]) return;
    activeSection = sectionKey;

    document.querySelectorAll(".nav-link").forEach((link) => {
        link.classList.toggle("active", link.dataset.section === sectionKey);
    });

    document.querySelectorAll(".page-section").forEach((section) => {
        section.classList.toggle("active", section.id === sectionKey);
    });

    const pageTitle = document.getElementById("page-title");
    const pageSubtitle = document.getElementById("page-subtitle");
    if (pageTitle) pageTitle.textContent = SECTION_META[sectionKey].title;
    if (pageSubtitle) pageSubtitle.textContent = SECTION_META[sectionKey].subtitle;

    refreshApp();
    closeMobileSidebar();
}

export function refreshApp() {
    updateTopbarAlerts();
    SECTION_META[activeSection]?.render();
}

function applyTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    const toggleBtn = document.getElementById("theme-toggle");
    if (toggleBtn) {
        toggleBtn.textContent = isDark ? "☀️" : "🌙";
        toggleBtn.title = isDark ? "Switch to light mode" : "Switch to dark mode";
    }
}

function initTheme() {
    const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || "light";
    applyTheme(savedTheme);

    document.getElementById("theme-toggle")?.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme") || "light";
        const next = current === "dark" ? "light" : "dark";
        localStorage.setItem(STORAGE_KEYS.THEME, next);
        applyTheme(next);
    });
}

function openMobileSidebar() {
    document.getElementById("sidebar")?.classList.add("open");
    document.getElementById("sidebar-backdrop")?.classList.add("open");
    document.getElementById("sidebar-toggle")?.setAttribute("aria-expanded", "true");
}

function closeMobileSidebar() {
    document.getElementById("sidebar")?.classList.remove("open");
    document.getElementById("sidebar-backdrop")?.classList.remove("open");
    document.getElementById("sidebar-toggle")?.setAttribute("aria-expanded", "false");
}

function initModalEvents() {
    const appModal = document.getElementById("app-modal");
    document.getElementById("app-modal-close")?.addEventListener("click", closeFormModal);
    appModal?.addEventListener("click", (event) => {
        if (event.target === appModal) closeFormModal();
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && appModal?.classList.contains("open")) {
            closeFormModal();
        }
    });
}

function initApp() {
    initializeStorage();
    initTheme();
    initModalEvents();

    document.querySelectorAll(".nav-link").forEach((link) => {
        link.addEventListener("click", () => navigateTo(link.dataset.section));
    });

    document.getElementById("low-stock-alert-btn")?.addEventListener("click", () => {
        navigateTo("inventory");
    });

    document.getElementById("sidebar-toggle")?.addEventListener("click", () => {
        const isOpen = document.getElementById("sidebar")?.classList.contains("open");
        if (isOpen) {
            closeMobileSidebar();
        } else {
            openMobileSidebar();
        }
    });

    document.getElementById("sidebar-backdrop")?.addEventListener("click", closeMobileSidebar);

    window.addEventListener("stockflow:data-changed", () => {
        updateTopbarAlerts();
    });

    window.addEventListener("stockflow:navigate", (event) => {
        if (event.detail?.section) {
            navigateTo(event.detail.section);
        }
    });

    document.getElementById("reset-demo-btn")?.addEventListener("click", async () => {
        const confirmed = await showConfirmModal({
            title: "Reset Demo Data",
            message: "This will replace all current products, orders, stock movements, and activity logs with the initial demo dataset.",
            confirmText: "Reset Data",
            isDanger: true,
        });

        if (!confirmed) return;

        resetDemoData();
        refreshApp();
        showToast("Demo data has been reset successfully.", "success");
    });

    navigateTo("dashboard");
}

initApp();
