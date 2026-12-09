import { findFormatAdapter, getFormatAdapter } from "./adapters/index.js";
import { analyzeNormalizedDataset } from "./analysis-engine.js";
import { normalizeDataset } from "./normalization.js";

const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

export async function createSourceFromFile(file) {
    if (isImageFile(file)) {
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
        if (typeof file.text !== "function") return null;
        text = await file.text();
        adapter = inferTextAdapter(text);
        if (!adapter) return null;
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
    const trimmed = text.replace(/^\uFEFF/, "").trim();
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
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}