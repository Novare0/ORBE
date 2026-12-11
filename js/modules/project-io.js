import { parseCSV, analyzeDataset } from "./csv.js";

const MAX_PROJECT_BYTES = 80 * 1024 * 1024;
const MAX_TEXT_SOURCE_CHARS = 50 * 1024 * 1024;
const MAX_IMAGE_DATA_URL_CHARS = 28 * 1024 * 1024;
const IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml|bmp|avif);base64,[a-z0-9+/=\s]+$/i;
const VALID_MODES = new Set(["discovery", "experiment", "composition"]);

function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requireString(value, label, maxLength = 240) {
    if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
        throw new Error(`El proyecto contiene un campo «${label}» inválido.`);
    }
    return value.trim();
}

export async function readProjectFile(file) {
    if (!file || typeof file.text !== "function") throw new TypeError("Selecciona un archivo de proyecto válido.");
    if (!file.size || file.size > MAX_PROJECT_BYTES) {
        throw new Error("El proyecto está vacío o supera el límite de 80 MB.");
    }
    let payload;
    try {
        payload = JSON.parse(await file.text());
    } catch (error) {
        throw new Error("No se pudo leer el proyecto JSON: " + error.message);
    }
    return hydrateProjectPayload(payload);
}

export function hydrateProjectPayload(payload) {
    if (!isRecord(payload) || payload.format !== "ORBE_PROJECT" || payload.version !== 1) {
        throw new Error("Este archivo no es un proyecto ORBE compatible (se requiere ORBE_PROJECT versión 1).");
    }
    if (!Array.isArray(payload.sources) || payload.sources.length > 100) {
        throw new Error("La lista de fuentes del proyecto no es válida (máximo 100).");
    }

    const ids = new Set();
    const sources = payload.sources.map((item, index) => {
        if (!isRecord(item)) throw new Error(`La fuente ${index + 1} no tiene un formato válido.`);
        const id = requireString(item.id, `sources[${index}].id`, 120);
        if (ids.has(id)) throw new Error(`El proyecto contiene un ID de fuente duplicado: ${id}.`);
        ids.add(id);
        const name = requireString(item.name, `sources[${index}].name`);
        if (item.type === "image") {
            if (typeof item.dataUrl !== "string" || item.dataUrl.length > MAX_IMAGE_DATA_URL_CHARS || !IMAGE_DATA_URL.test(item.dataUrl)) {
                throw new Error(`La imagen «${name}» no contiene datos de imagen válidos o supera el límite de 20 MB.`);
            }
            return { id, name, type: "image", dataUrl: item.dataUrl };
        }
        if (item.type !== "csv" || typeof item.text !== "string" || !item.text.trim()) {
            throw new Error(`La fuente «${name}» no es una imagen ni un dataset de texto válido.`);
        }
        if (item.text.length > MAX_TEXT_SOURCE_CHARS) {
            throw new Error(`El dataset «${name}» supera el límite de 50 MB.`);
        }
        const dataset = parseCSV(item.text);
        const analysis = analyzeDataset(dataset);
        const format = item.format ?? (dataset.delimiter === "json" ? "json" : dataset.delimiter === "txt" ? "txt" : "csv");
        if (!["csv", "json", "txt"].includes(format)) throw new Error(`Formato no compatible en «${name}».`);
        return { id, name, type: "csv", format, text: item.text, dataset, analysis };
    });

    const id = typeof payload.id === "string" && payload.id.trim() ? payload.id.trim().slice(0, 120) : crypto.randomUUID();
    const name = typeof payload.name === "string" && payload.name.trim()
        ? payload.name.trim().slice(0, 120)
        : "IMPORTED_PROJECT";
    const mode = VALID_MODES.has(payload.mode) ? payload.mode : "discovery";
    const activeSourceId = ids.has(payload.activeSourceId) ? payload.activeSourceId : null;
    const layout = isRecord(payload.layout) ? payload.layout : null;
    const rawSpec = payload.experimentSpec;
    const experimentSpec = isRecord(rawSpec) && isRecord(rawSpec.channels) && Array.isArray(rawSpec.transformations)
        ? {
            ...rawSpec,
            channels: Object.fromEntries(["x", "y", "size", "color"].map(key => [key, isRecord(rawSpec.channels[key]) ? rawSpec.channels[key] : null])),
            transformations: rawSpec.transformations.filter(isRecord).map(step => ({ ...step, params: isRecord(step.params) ? step.params : {} }))
        }
        : null;

    return {
        id, name, updatedAt: Date.now(), mode, activeSourceId,
        experimentSpec, layout, sources
    };
}
