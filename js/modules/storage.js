const DB_NAME = "orbe-local";
const DB_VERSION = 1;
const STORE_NAME = "projects";
const FALLBACK_KEY = "orbe-local-fallback-project";

function openDatabase() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
            reject(new Error("IndexedDB no disponible en este navegador."));
            return;
        }
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "id" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

export async function saveProject(project) {
    try {
        const db = await openDatabase();
        return await new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE_NAME, "readwrite");
            transaction.objectStore(STORE_NAME).put(project);
            transaction.oncomplete = () => { db.close(); resolve(true); };
            transaction.onerror = () => { db.close(); reject(transaction.error); };
        });
    } catch (err) {
        localStorage.setItem(FALLBACK_KEY, JSON.stringify(project));
        return true;
    }
}

export async function loadLatestProject() {
    try {
        const db = await openDatabase();
        return await new Promise((resolve, reject) => {
            const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
            request.onsuccess = () => {
                db.close();
                const projects = request.result.sort((a, b) => b.updatedAt - a.updatedAt);
                resolve(projects[0] ?? null);
            };
            request.onerror = () => { db.close(); reject(request.error); };
        });
    } catch (err) {
        const raw = localStorage.getItem(FALLBACK_KEY);
        return raw ? JSON.parse(raw) : null;
    }
}
