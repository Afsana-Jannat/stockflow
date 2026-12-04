const STORAGE_KEYS = {
    PRODUCTS: "stockflow_products",
    ORDERS: "stockflow_orders",
    ACTIVITIES: "stockflow_activities",
    STOCK_MOVEMENTS: "stockflow_stock_movements",
    THEME: "stockflow_theme",
};

export const generateId = (prefix = "ID") => {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
        return `${prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    }

    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
};

export const getData = (key) => {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
        console.error(`Failed to read ${key}:`, error);
        return [];
    }
};

export const saveData = (key, data) => {
    try {
        localStorage.setItem(key, JSON.stringify(data));
        return true;
    } catch (error) {
        console.error(`Failed to save ${key}:`, error);
        return false;
    }
};

function buildDemoDataset() {
    const now = Date.now();
    const hoursAgo = (h) => new Date(now - h * 60 * 60 * 1000).toISOString();

    const products = [
        {
            id: "PRD-1001",
            name: "Wireless Mouse",
            sku: "WM-001",
            category: "Electronics",
            price: 850,
            stock: 25,
            lowStockThreshold: 5,
            createdAt: hoursAgo(48),
            updatedAt: hoursAgo(12),
        },
        {
            id: "PRD-1002",
            name: "Mechanical Keyboard",
            sku: "MK-002",
            category: "Electronics",
            price: 2500,
            stock: 4,
            lowStockThreshold: 5,
            createdAt: hoursAgo(48),
            updatedAt: hoursAgo(8),
        },
        {
            id: "PRD-1003",
            name: "Office Chair",
            sku: "OC-003",
            category: "Furniture",
            price: 6500,
            stock: 12,
            lowStockThreshold: 3,
            createdAt: hoursAgo(36),
            updatedAt: hoursAgo(36),
        },
        {
            id: "PRD-1004",
            name: "USB-C Cable",
            sku: "UC-004",
            category: "Accessories",
            price: 350,
            stock: 0,
            lowStockThreshold: 10,
            createdAt: hoursAgo(36),
            updatedAt: hoursAgo(6),
        },
        {
            id: "PRD-1005",
            name: "Laptop Stand",
            sku: "LS-005",
            category: "Accessories",
            price: 1200,
            stock: 18,
            lowStockThreshold: 5,
            createdAt: hoursAgo(24),
            updatedAt: hoursAgo(24),
        },
    ];

    const orders = [
        {
            id: "ORD-1001",
            customerName: "Rahim Uddin",
            customerEmail: "rahim.uddin@example.com",
            status: "Completed",
            items: [
                {
                    productId: "PRD-1001",
                    productName: "Wireless Mouse",
                    sku: "WM-001",
                    unitPrice: 850,
                    quantity: 3,
                    subtotal: 2550,
                },
                {
                    productId: "PRD-1005",
                    productName: "Laptop Stand",
                    sku: "LS-005",
                    unitPrice: 1200,
                    quantity: 1,
                    subtotal: 1200,
                },
            ],
            totalAmount: 3750,
            createdAt: hoursAgo(12),
            updatedAt: hoursAgo(10),
        },
        {
            id: "ORD-1002",
            customerName: "Nusrat Jahan",
            customerEmail: "nusrat.jahan@example.com",
            status: "Pending",
            items: [
                {
                    productId: "PRD-1002",
                    productName: "Mechanical Keyboard",
                    sku: "MK-002",
                    unitPrice: 2500,
                    quantity: 1,
                    subtotal: 2500,
                },
            ],
            totalAmount: 2500,
            createdAt: hoursAgo(4),
            updatedAt: hoursAgo(4),
        },
    ];

    const stockMovements = [
        {
            id: "MOV-1002",
            productId: "PRD-1002",
            productName: "Mechanical Keyboard",
            sku: "MK-002",
            previousStock: 5,
            change: -1,
            newStock: 4,
            reason: "Order ORD-1002 created",
            timestamp: hoursAgo(4),
        },
        {
            id: "MOV-1001",
            productId: "PRD-1001",
            productName: "Wireless Mouse",
            sku: "WM-001",
            previousStock: 28,
            change: -3,
            newStock: 25,
            reason: "Order ORD-1001 created",
            timestamp: hoursAgo(12),
        },
    ];

    const activities = [
        {
            id: "ACT-1003",
            category: "order",
            description: "Order ORD-1002 created for Nusrat Jahan (৳2,500) — Pending",
            timestamp: hoursAgo(4),
        },
        {
            id: "ACT-1002",
            category: "order",
            description: "Order ORD-1001 status updated to Completed",
            timestamp: hoursAgo(10),
        },
        {
            id: "ACT-1001",
            category: "order",
            description: "Order ORD-1001 created for Rahim Uddin (৳3,750)",
            timestamp: hoursAgo(12),
        },
    ];

    return { products, orders, stockMovements, activities };
}

export const initializeStorage = () => {
    const isFirstVisit = localStorage.getItem(STORAGE_KEYS.PRODUCTS) === null;

    if (isFirstVisit) {
        const demo = buildDemoDataset();
        saveData(STORAGE_KEYS.PRODUCTS, demo.products);
        saveData(STORAGE_KEYS.ORDERS, demo.orders);
        saveData(STORAGE_KEYS.STOCK_MOVEMENTS, demo.stockMovements);
        saveData(STORAGE_KEYS.ACTIVITIES, demo.activities);
        return;
    }

    if (localStorage.getItem(STORAGE_KEYS.ORDERS) === null) {
        saveData(STORAGE_KEYS.ORDERS, []);
    }
    if (localStorage.getItem(STORAGE_KEYS.ACTIVITIES) === null) {
        saveData(STORAGE_KEYS.ACTIVITIES, []);
    }
    if (localStorage.getItem(STORAGE_KEYS.STOCK_MOVEMENTS) === null) {
        saveData(STORAGE_KEYS.STOCK_MOVEMENTS, []);
    }
};

export const resetDemoData = () => {
    const demo = buildDemoDataset();
    saveData(STORAGE_KEYS.PRODUCTS, demo.products);
    saveData(STORAGE_KEYS.ORDERS, demo.orders);
    saveData(STORAGE_KEYS.STOCK_MOVEMENTS, demo.stockMovements);
    saveData(STORAGE_KEYS.ACTIVITIES, demo.activities);
    addActivity("Demo dataset was reset to initial state", "system");
};

export const addActivity = (description, category = "system") => {
    const activities = getData(STORAGE_KEYS.ACTIVITIES);
    const newActivity = {
        id: generateId("ACT"),
        category,
        description,
        timestamp: new Date().toISOString(),
    };

    activities.unshift(newActivity);
    const saved = saveData(STORAGE_KEYS.ACTIVITIES, activities);
    if (!saved) {
        throw new Error("Failed to save activity.");
    }
    return newActivity;
};

export const addStockMovement = ({
    productId,
    productName,
    sku,
    previousStock,
    change,
    newStock,
    reason,
}) => {
    const movements = getData(STORAGE_KEYS.STOCK_MOVEMENTS);
    const movement = {
        id: generateId("MOV"),
        productId,
        productName,
        sku,
        previousStock: Number(previousStock),
        change: Number(change),
        newStock: Number(newStock),
        reason: reason || "Manual stock adjustment",
        timestamp: new Date().toISOString(),
    };

    movements.unshift(movement);
    const saved = saveData(STORAGE_KEYS.STOCK_MOVEMENTS, movements);
    if (!saved) {
        throw new Error("Failed to save stock movement.");
    }
    return movement;
};

export { STORAGE_KEYS };
