
const STORAGE_KEYS = {
    PRODUCTS: "stockflow_products",
    ORDERS: "stockflow_orders",
    ACTIVITIES: "stockflow_activities",
    STOCK_MOVEMENTS: "stockflow_stock_movements",
};

// Generate unique IDs
export const generateId = (prefix = "ID") => {
    if (crypto.randomUUID) {
        return `${prefix}-${crypto.randomUUID()}`;
    }

    return `${prefix}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 9)}`;
};

// Read data from LocalStorage
export const getData = (key) => {
    try {
        const data = localStorage.getItem(key);
        return data ? JSON.parse(data) : [];
    } catch (error) {
        console.error(`Failed to read ${key}:`, error);
        return [];
    }
};

// Save data to LocalStorage
export const saveData = (key, data) => {
    try {
        localStorage.setItem(key, JSON.stringify(data));
        return true;
    } catch (error) {
        console.error(`Failed to save ${key}:`, error);
        return false;
    }
};

// Initialize application data
export const initializeStorage = () => {
    const demoProducts = [
        {
            id: generateId("PRD"),
            name: "Wireless Mouse",
            sku: "WM-001",
            category: "Electronics",
            price: 850,
            stock: 25,
            lowStockThreshold: 5,
        },
        {
            id: generateId("PRD"),
            name: "Mechanical Keyboard",
            sku: "MK-002",
            category: "Electronics",
            price: 2500,
            stock: 4,
            lowStockThreshold: 5,
        },
        {
            id: generateId("PRD"),
            name: "Office Chair",
            sku: "OC-003",
            category: "Furniture",
            price: 6500,
            stock: 12,
            lowStockThreshold: 3,
        },
        {
            id: generateId("PRD"),
            name: "USB-C Cable",
            sku: "UC-004",
            category: "Accessories",
            price: 350,
            stock: 0,
            lowStockThreshold: 10,
        },
        {
            id: generateId("PRD"),
            name: "Laptop Stand",
            sku: "LS-005",
            category: "Accessories",
            price: 1200,
            stock: 18,
            lowStockThreshold: 5,
        },
    ];

    // Create initial data only if it does not exist
    if (localStorage.getItem(STORAGE_KEYS.PRODUCTS) === null) {
        saveData(STORAGE_KEYS.PRODUCTS, demoProducts);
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

// Add an activity record
export const addActivity = (description) => {
    const activities = getData(STORAGE_KEYS.ACTIVITIES);

    const newActivity = {
        id: generateId("ACT"),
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

export { STORAGE_KEYS };
