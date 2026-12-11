import { findFormatAdapter, getFormatAdapter } from "./adapters/index.js";
import { analyzeNormalizedDataset } from "./analysis-engine.js";
import { normalizeDataset } from "./normalization.js";

const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;
const MAX_TEXT_FILE_BYTES = 50 * 1024 * 1024;
const MAX_IMAGE_FILE_BYTES = 20 * 1024 * 1024;

export async function createSourceFromFile(file) {
    if (!file || typeof file.name !== "string") throw new TypeError("No se recibió un archivo válido.");
    if (!Number.isFinite(file.size) || file.size <= 0) throw new Error("El archivo está vacío.");
    const image = isImageFile(file);
    const limit = image ? MAX_IMAGE_FILE_BYTES : MAX_TEXT_FILE_BYTES;
    if (file.size > limit) {
        const limitMB = Math.round(limit / 1024 / 1024);
        throw new Error(`El archivo supera el límite de ${limitMB} MB. Usa un archivo más pequeño.`);
    }

    if (image) {
        return {
            id: crypto.randomUUID(),
            name: file.name,
            type: "image",
            dataUrl: await readAsDataURL(file)
        };
    }

    let adapter = findFormatAdapter(file);
    let text = null;
    let parsed;
    if (!adapter) {
        if (typeof file.text !== "function") throw new Error("Este navegador no puede leer el archivo.");
        text = await file.text();
        adapter = inferTextAdapter(text);
        if (!adapter) throw new Error("Formato no compatible. Importa CSV, TSV, JSON, TXT estructurado o una imagen.");
    }

    if (typeof adapter.parseFile === "function") {
        parsed = await adapter.parseFile(file);
    } else {
        if (text === null) text = await file.text();
        try {
            parsed = await adapter.parse(text);
        } catch (error) {
            if (adapter.id !== "txt") throw error;
            adapter = getFormatAdapter("csv");
            parsed = await adapter.parse(text);
        }
    }

    const dataset = normalizeDataset(parsed);
    if (!dataset.headers.length || !dataset.rows.length) {
        throw new Error("El archivo no contiene columnas y registros suficientes para analizar.");
    }
    return {
        id: crypto.randomUUID(),
        name: file.name,
        type: "csv",
        format: adapter.id,
        text,
        dataset,
        analysis: analyzeNormalizedDataset(dataset)
    };
}

function inferTextAdapter(text) {
    const trimmed = String(text ?? "").replace(/^\uFEFF/, "").trim();
    if (!trimmed) throw new Error("El archivo no contiene texto.");
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) return getFormatAdapter("json");
    if (trimmed.includes(":") && /(?:^|\r?\n)\s*(?:-{3,}|={3,})\s*(?:\r?\n|$)/.test(trimmed)) {
        return getFormatAdapter("txt");
    }
    if (/[\t;,]/.test(trimmed) && /\r?\n/.test(trimmed)) return getFormatAdapter("csv");
    return null;
}

function isImageFile(file) {
    return String(file.type ?? "").toLowerCase().startsWith("image/") || IMAGE_EXTENSION.test(file.name ?? "");
}

function readAsDataURL(file) {
    return new Promise((resolve, reject) => {
        if (typeof FileReader === "undefined") {
            reject(new Error("La lectura de imágenes no está disponible en este navegador."));
            return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error ?? new Error("No se pudo leer la imagen."));
        reader.onabort = () => reject(new Error("La lectura de la imagen fue cancelada."));
        reader.readAsDataURL(file);
    });
}
