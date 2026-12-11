const DB_NAME = "orbe-local";
const DB_VERSION = 1;
const STORE_NAME = "projects";
const FALLBACK_KEY = "orbe-local-fallback-project";

function readFallback() {
    try {
        const raw = localStorage.getItem(FALLBACK_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (error) {
        throw new Error("No se pudo leer el respaldo local: " + error.message);
    }
}

function writeFallback(project) {
    try {
        localStorage.setItem(FALLBACK_KEY, JSON.stringify(project));
        return true;
    } catch (error) {
        throw new Error("No se pudo guardar el proyecto en el almacenamiento local. Puede que el navegador no tenga espacio disponible. " + error.message);
    }
}

function openDatabase() {
    return new Promise((resolve, reject) => {
        if (!globalThis.indexedDB) {
            reject(new Error("IndexedDB no disponible en este navegador."));
            return;
        }
        let request;
        try {
            request = indexedDB.open(DB_NAME, DB_VERSION);
        } catch (error) {
            reject(error);
            return;
        }
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "id" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("No se pudo abrir IndexedDB."));
        request.onblocked = () => reject(new Error("IndexedDB está bloqueado por otra pestaña. Cierra las otras pestañas de ORBE e inténtalo de nuevo."));
    });
}

export async function saveProject(project) {
    try {
        const db = await openDatabase();
        return await new Promise((resolve, reject) => {
            let transaction;
            try {
                transaction = db.transaction(STORE_NAME, "readwrite");
                transaction.objectStore(STORE_NAME).put(project);
            } catch (error) {
                db.close();
                reject(error);
                return;
            }
            transaction.oncomplete = () => { db.close(); resolve(true); };
            transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("Falló la transacción de guardado.")); };
            transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("El guardado fue cancelado.")); };
        });
    } catch (error) {
        try {
            return writeFallback(project);
        } catch (fallbackError) {
            throw new Error(`${error.message} ${fallbackError.message}`);
        }
    }
}

export async function loadLatestProject() {
    try {
        const db = await openDatabase();
        let stored;
        try {
            stored = await new Promise((resolve, reject) => {
                const transaction = db.transaction(STORE_NAME, "readonly");
                const request = transaction.objectStore(STORE_NAME).getAll();
                request.onsuccess = () => resolve(request.result ?? []);
                request.onerror = () => reject(request.error ?? new Error("No se pudieron leer los proyectos."));
                transaction.onabort = () => reject(transaction.error ?? new Error("La lectura fue cancelada."));
            });
        } finally {
            db.close();
        }
        const projects = stored.filter(project => project && Number.isFinite(project.updatedAt))
            .sort((a, b) => b.updatedAt - a.updatedAt);
        if (projects.length) return projects[0];
    } catch (error) {
        console.warn("IndexedDB no está disponible; se usará el respaldo local.", error);
    }
    return readFallback();
}
