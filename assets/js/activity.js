import { getData, STORAGE_KEYS } from "./storage.js";
import { escapeHTML, formatDateTime, renderEmptyState } from "./utils.js";

const CATEGORY_BADGE_MAP = {
    product: "badge-info",
    inventory: "badge-warning",
    order: "badge-success",
    system: "badge-neutral",
};

const filterState = {
    search: "",
    category: "all",
};

function getFilteredActivities(activities) {
    const query = filterState.search.trim().toLowerCase();

    return activities.filter((act) => {
        const category = (act.category || "system").toLowerCase();
        if (filterState.category !== "all" && category !== filterState.category) {
            return false;
        }
        if (!query) return true;

        return (
            (act.description || "").toLowerCase().includes(query) ||
            category.includes(query)
        );
    });
}

function renderActivityList() {
    const region = document.getElementById("activity-list-region");
    const countMeta = document.getElementById("activity-count-meta");
    if (!region) return;

    const activities = getData(STORAGE_KEYS.ACTIVITIES);
    const visible = getFilteredActivities(activities);

    if (countMeta) {
        countMeta.textContent = `Showing ${visible.length} of ${activities.length} event(s)`;
    }

    if (activities.length === 0) {
        region.innerHTML = renderEmptyState({
            title: "No activity recorded yet",
            message: "Product edits, stock adjustments, and order actions will appear here automatically.",
        });
        return;
    }

    if (visible.length === 0) {
        region.innerHTML = renderEmptyState({
            title: "No matching activity logs",
            message: "Try another search keyword or category filter.",
            actionText: "Clear Filters",
            actionAttr: 'data-action="clear-activity-filters"',
        });
        region
            .querySelector('[data-action="clear-activity-filters"]')
            ?.addEventListener("click", () => {
                filterState.search = "";
                filterState.category = "all";
                const searchEl = document.getElementById("activity-search-input");
                const categoryEl = document.getElementById("activity-category-filter");
                if (searchEl) searchEl.value = "";
                if (categoryEl) categoryEl.value = "all";
                renderActivityList();
            });
        return;
    }

    const rowsHTML = visible
        .map((act) => {
            const cat = (act.category || "system").toLowerCase();
            const badgeClass = CATEGORY_BADGE_MAP[cat] || "badge-neutral";
            const label = cat.charAt(0).toUpperCase() + cat.slice(1);

            return `
                <tr>
                    <td>
                        <span class="badge ${badgeClass}">${escapeHTML(label)}</span>
                    </td>
                    <td>${escapeHTML(act.description)}</td>
                    <td style="white-space: nowrap;">${escapeHTML(formatDateTime(act.timestamp))}</td>
                </tr>
            `;
        })
        .join("");

    region.innerHTML = `
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Module</th>
                        <th>Description</th>
                        <th>Timestamp</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHTML}
                </tbody>
            </table>
        </div>
    `;
}

function mountActivityShell(container) {
    container.innerHTML = `
        <div class="section-toolbar">
            <div class="filter-group">
                <input
                    type="search"
                    id="activity-search-input"
                    class="input search-input"
                    placeholder="Search activity logs..."
                    value="${escapeHTML(filterState.search)}"
                    aria-label="Search activity logs"
                />

                <select id="activity-category-filter" class="select" aria-label="Filter activity by module">
                    <option value="all">All Modules</option>
                    <option value="product">Product</option>
                    <option value="inventory">Inventory</option>
                    <option value="order">Order</option>
                    <option value="system">System</option>
                </select>
            </div>
        </div>

        <div class="panel">
            <div class="panel-header">
                <h3>System Activity History</h3>
                <span id="activity-count-meta" class="results-meta"></span>
            </div>
            <div id="activity-list-region"></div>
        </div>
    `;

    const searchInput = document.getElementById("activity-search-input");
    const categorySelect = document.getElementById("activity-category-filter");

    if (categorySelect) categorySelect.value = filterState.category;

    searchInput?.addEventListener("input", (event) => {
        filterState.search = event.target.value;
        renderActivityList();
    });

    categorySelect?.addEventListener("change", (event) => {
        filterState.category = event.target.value;
        renderActivityList();
    });
}

export function renderActivity() {
    const container = document.getElementById("activity-content");
    if (!container) return;

    if (!container.querySelector("#activity-list-region")) {
        mountActivityShell(container);
    }

    renderActivityList();
}
