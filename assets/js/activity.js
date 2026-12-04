import { getData, STORAGE_KEYS } from "./storage.js";
import { renderEmptyState } from "./utils.js";

export function renderActivity() {
    const container = document.getElementById("activity-content");
    if (!container) return;

    const activities = getData(STORAGE_KEYS.ACTIVITIES);
    container.innerHTML = `
        <div class="panel">
            ${renderEmptyState({
                title: "Activity Log (Step 5)",
                message: `${activities.length} activity event(s) logged so far.`,
            })}
        </div>
    `;
}
