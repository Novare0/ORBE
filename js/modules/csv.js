import { parseCSV as parseDelimitedCSV } from "./adapters/csv.js";
import { parseJSON } from "./adapters/json.js";
import { parseStructuredTXT as parseStructuredText } from "./adapters/structured-txt.js";

export { analyzeDataset } from "./analysis-engine.js";
export { previewRows } from "./normalization.js";
export { parseJSON };

export function parseStructuredTXT(text) {
    try {
        return parseStructuredText(text);
    } catch {
        return parseDelimitedCSV(text);
    }
}

export function parseCSV(text) {
    const clean = text.replace(/^\uFEFF/, "");
    const trimmed = clean.trim();
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
        try {
            return parseJSON(clean);
        } catch { /* Continue with structured text and delimited parsing. */ }
    }
    if (trimmed.includes(":") && /(?:^|\r?\n)\s*(?:-{3,}|={3,})\s*(?:\r?\n|$)/.test(trimmed)) {
        try {
            return parseStructuredText(clean);
        } catch { /* Fall back to delimited parsing. */ }
    }
    return parseDelimitedCSV(clean);
}