import { parseBooleanValue, parseDateTimeValue, parseNumericValue } from "../column-classifier.js";
import { createSeededRandom, DEFAULT_RENDER_LIMITS } from "./experiment-state.js";
import { normalizeCategoryKey } from "../statistics.js";

export const DEFAULT_CATEGORICAL_PALETTE = Object.freeze([
    "#BD93F9", "#8BE9FD", "#FF79C6", "#50FA7B",
    "#F1FA8C", "#FFB86C", "#FF5555", "#6272A4",
    "#A6E3A1", "#89DCEB", "#F38BA8", "#FAB387",
    "#CBA6F7", "#74C7EC", "#94E2D5", "#EBA0AC"
]);

export function isMissingCell(value) {
    return value === null || value === undefined || String(value).trim() === "";
}

export function normalizeCategoryToken(value) {
    return normalizeCategoryKey(String(value));
}

export function formatCategoryDisplay(value) {
    return String(value).trim().replace(/\s+/g, " ");
}

export function hashStringDeterministic(input) {
    const str = String(input);
    let hash = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

export function colorForCategory(categoryKey, palette = DEFAULT_CATEGORICAL_PALETTE) {
    const activePalette = Array.isArray(palette) && palette.length > 0
        ? palette
        : DEFAULT_CATEGORICAL_PALETTE;
    const index = hashStringDeterministic(normalizeCategoryToken(categoryKey)) % activePalette.length;
    return activePalette[index];
}

export function extractColumnValues(normalizedDataset, schemaMap, columnName, options = {}) {
    const rows = normalizedDataset.rows;
    const count = rows.length;
    const fieldMeta = schemaMap.get(columnName) ?? {
        name: columnName,
        type: "categorical",
        isLabelOnly: false
    };

    const rawValues = new Array(count);
    const missingMask = new Uint8Array(count);
    const invalidMask = new Uint8Array(count);
    const validMask = new Uint8Array(count);

    for (let i = 0; i < count; i++) {
        const raw = rows[i][columnName];
        rawValues[i] = raw;
        if (isMissingCell(raw)) {
            missingMask[i] = 1;
        }
    }

    if (fieldMeta.isLabelOnly && options.allowAsData !== true) {
        const labels = new Array(count);
        for (let i = 0; i < count; i++) {
            labels[i] = missingMask[i] ? null : String(rawValues[i]).trim();
            if (!missingMask[i]) validMask[i] = 1;
        }
        return {
            column: columnName,
            role: "label-only",
            declaredType: fieldMeta.type,
            count,
            rawValues,
            labels,
            missingMask,
            invalidMask,
            validMask
        };
    }

    if (options.kind === "numeric" || (options.kind !== "categorical" && fieldMeta.type === "numeric")) {
        const numeric = new Float64Array(count);
        numeric.fill(NaN);
        let min = Infinity;
        let max = -Infinity;
        let validCount = 0;
        let invalidCount = 0;

        for (let i = 0; i < count; i++) {
            if (missingMask[i]) continue;
            const parsed = parseNumericValue(rawValues[i]);
            if (parsed === null || !Number.isFinite(parsed)) {
                invalidMask[i] = 1;
                invalidCount++;
            } else {
                numeric[i] = parsed;
                validMask[i] = 1;
                validCount++;
                if (parsed < min) min = parsed;
                if (parsed > max) max = parsed;
            }
        }

        const missingCount = count - validCount - invalidCount;

        return {
            column: columnName,
            role: "numeric",
            declaredType: fieldMeta.type,
            count,
            validCount,
            missingCount,
            invalidCount,
            rawValues,
            numeric,
            min: validCount > 0 ? min : null,
            max: validCount > 0 ? max : null,
            missingMask,
            invalidMask,
            validMask
        };
    }

    const categories = new Array(count);
    const categoryKeys = new Array(count);
    const distinctMap = new Map();
    let validCount = 0;
    let invalidCount = 0;

    for (let i = 0; i < count; i++) {
        if (missingMask[i]) {
            categories[i] = null;
            categoryKeys[i] = null;
            continue;
        }

        if (fieldMeta.type === "datetime") {
            const dt = parseDateTimeValue(rawValues[i]);
            if (!dt) {
                invalidMask[i] = 1;
                invalidCount++;
                categories[i] = null;
                categoryKeys[i] = null;
                continue;
            }
        }

        if (fieldMeta.type === "boolean") {
            const boolVal = parseBooleanValue(rawValues[i]);
            if (boolVal === null) {
                invalidMask[i] = 1;
                invalidCount++;
                categories[i] = null;
                categoryKeys[i] = null;
                continue;
            }
        }

        const display = formatCategoryDisplay(rawValues[i]);
        const key = normalizeCategoryToken(rawValues[i]);
        categories[i] = display;
        categoryKeys[i] = key;
        validMask[i] = 1;
        validCount++;

        if (!distinctMap.has(key)) {
            distinctMap.set(key, {
                key,
                label: display,
                count: 0,
                color: colorForCategory(key, options.palette)
            });
        }
        distinctMap.get(key).count++;
    }

    const uniqueCategories = [...distinctMap.values()].sort((a, b) => a.key.localeCompare(b.key));
    const missingCount = count - validCount - invalidCount;
    const maxCategories = Number.isFinite(Number(options.maxCategories)) && Number(options.maxCategories) > 0
        ? Math.floor(Number(options.maxCategories))
        : DEFAULT_RENDER_LIMITS.maxCategories;
    const categoryLimitExceeded = uniqueCategories.length > maxCategories;

    return {
        column: columnName,
        role: "categorical",
        declaredType: fieldMeta.type,
        count,
        validCount,
        missingCount,
        invalidCount,
        rawValues,
        categories,
        categoryKeys,
        uniqueCategories,
        maxCategories,
        categoryLimitExceeded,
        categoryLimitDiagnostic: categoryLimitExceeded
            ? {
                column: columnName,
                maxCategories,
                observedCount: uniqueCategories.length,
                exceededBy: uniqueCategories.length - maxCategories,
                mergedIntoOther: false
            }
            : null,
        missingMask,
        invalidMask,
        validMask
    };
}

export function normalizeNumericArray(numericArray, validMask, options = {}) {
    const count = numericArray.length;
    const normalized = new Float64Array(count);
    normalized.fill(NaN);

    const mode = options.mode ?? "minmax";
    const outMin = Number.isFinite(options.outMin) ? options.outMin : 0;
    const outMax = Number.isFinite(options.outMax) ? options.outMax : 1;

    let domainMin = Infinity;
    let domainMax = -Infinity;
    let sum = 0;
    let validCount = 0;

    for (let i = 0; i < count; i++) {
        if (!validMask[i] || !Number.isFinite(numericArray[i])) continue;
        const v = numericArray[i];
        validCount++;
        sum += v;
        if (v < domainMin) domainMin = v;
        if (v > domainMax) domainMax = v;
    }

    if (Array.isArray(options.domain) && options.domain.length === 2) {
        if (Number.isFinite(options.domain[0])) domainMin = options.domain[0];
        if (Number.isFinite(options.domain[1])) domainMax = options.domain[1];
    }

    const mean = validCount > 0 ? sum / validCount : 0;
    let variance = 0;
    if (mode === "zscore" && validCount > 0) {
        let sqDiffSum = 0;
        for (let i = 0; i < count; i++) {
            if (!validMask[i] || !Number.isFinite(numericArray[i])) continue;
            const diff = numericArray[i] - mean;
            sqDiffSum += diff * diff;
        }
        variance = sqDiffSum / validCount;
    }
    const stdDev = Math.sqrt(variance);
    const span = domainMax - domainMin;

    for (let i = 0; i < count; i++) {
        if (!validMask[i] || !Number.isFinite(numericArray[i])) continue;
        const v = numericArray[i];
        if (mode === "zscore") {
            normalized[i] = stdDev === 0 ? 0 : (v - mean) / stdDev;
        } else {
            const unit = span === 0 ? 0.5 : (v - domainMin) / span;
            normalized[i] = outMin + unit * (outMax - outMin);
        }
    }

    return {
        values: normalized,
        domainMin: validCount > 0 ? domainMin : null,
        domainMax: validCount > 0 ? domainMax : null
    };
}

export function mapChannel(channelSpec, normalizedDataset, schemaMap, seed = 42, options = {}) {
    const count = normalizedDataset.rows.length;
    const resultValues = new Array(count);
    const numericValues = new Float64Array(count);
    numericValues.fill(NaN);
    const status = new Array(count).fill("missing");
    const maxCategories = options.maxCategories ?? DEFAULT_RENDER_LIMITS.maxCategories;

    if (!channelSpec || !channelSpec.column) {
        const fallback = channelSpec?.fallback ?? null;
        for (let i = 0; i < count; i++) {
            resultValues[i] = fallback;
            status[i] = fallback !== null ? "constant" : "unmapped";
        }
        return {
            column: null,
            mode: "unmapped",
            values: resultValues,
            numericValues,
            status,
            categories: [],
            categoryLimitExceeded: false,
            categoryLimitDiagnostic: null
        };
    }

    const fieldMeta = schemaMap.get(channelSpec.column);
    if (!fieldMeta) {
        throw new Error(`Column "${channelSpec.column}" does not exist in dataset.`);
    }

    if (fieldMeta.isLabelOnly) {
        throw new Error(`Column "${channelSpec.column}" (${fieldMeta.type}) is label-only and cannot be mapped to a visual channel.`);
    }

    const channelName = options.channelName ?? null;
    const isNumeric = fieldMeta.type === "numeric" || channelSpec.interpretation === "numeric";
    if (["x", "y", "size"].includes(channelName) && !isNumeric) {
        throw new Error(`Column "${channelSpec.column}" (${fieldMeta.type}) cannot be mapped to the ${channelName.toUpperCase()} channel: numeric data is required.`);
    }

    const scale = channelSpec.scale ?? "linear";
    if (channelName === "color" && !isNumeric && scale !== "categorical") {
        throw new Error(`Column "${channelSpec.column}" (${fieldMeta.type}) requires a categorical scale for the COLOR channel.`);
    }
    const range = Array.isArray(channelSpec.range) && channelSpec.range.length === 2
        ? [Number(channelSpec.range[0]), Number(channelSpec.range[1])]
        : [0, 1];

    if (scale === "categorical") {
        const extracted = extractColumnValues(normalizedDataset, schemaMap, channelSpec.column, {
            kind: "categorical",
            palette: channelSpec.palette,
            maxCategories
        });
        const palette = Array.isArray(channelSpec.palette) && channelSpec.palette.length > 0
            ? channelSpec.palette
            : DEFAULT_CATEGORICAL_PALETTE;

        for (let i = 0; i < count; i++) {
            if (extracted.missingMask[i]) {
                status[i] = "missing";
                resultValues[i] = channelSpec.fallback ?? null;
            } else if (extracted.invalidMask[i]) {
                status[i] = "invalid";
                resultValues[i] = channelSpec.fallback ?? null;
            } else {
                status[i] = "valid";
                const key = extracted.categoryKeys[i];
                const mappedColor = colorForCategory(key, palette);
                resultValues[i] = mappedColor;
                const idx = extracted.uniqueCategories.findIndex(item => item.key === key);
                numericValues[i] = idx >= 0 ? idx : 0;
            }
        }

        return {
            column: channelSpec.column,
            mode: "categorical",
            declaredType: extracted.declaredType,
            values: resultValues,
            numericValues,
            status,
            categories: extracted.uniqueCategories,
            categoryLimitExceeded: extracted.categoryLimitExceeded,
            categoryLimitDiagnostic: extracted.categoryLimitDiagnostic,
            missingCount: extracted.missingCount,
            invalidCount: extracted.invalidCount,
            missingMask: extracted.missingMask,
            invalidMask: extracted.invalidMask,
            validMask: extracted.validMask
        };
    }

    const extracted = extractColumnValues(normalizedDataset, schemaMap, channelSpec.column, {
        kind: "numeric"
    });
    const norm = normalizeNumericArray(extracted.numeric, extracted.validMask, {
        mode: scale === "zscore" ? "zscore" : "minmax",
        domain: channelSpec.domain,
        outMin: range[0],
        outMax: range[1],
        seed
    });

    for (let i = 0; i < count; i++) {
        if (extracted.missingMask[i]) {
            status[i] = "missing";
            resultValues[i] = channelSpec.fallback ?? null;
        } else if (extracted.invalidMask[i]) {
            status[i] = "invalid";
            resultValues[i] = channelSpec.fallback ?? null;
        } else {
            status[i] = "valid";
            const v = norm.values[i];
            resultValues[i] = v;
            numericValues[i] = v;
        }
    }

    return {
        column: channelSpec.column,
        mode: scale,
        declaredType: extracted.declaredType,
        values: resultValues,
        numericValues,
        status,
        domain: [norm.domainMin, norm.domainMax],
        range,
        validCount: extracted.validCount,
        missingCount: extracted.missingCount,
        invalidCount: extracted.invalidCount,
        numeric: extracted.numeric,
        missingMask: extracted.missingMask,
        invalidMask: extracted.invalidMask,
        validMask: extracted.validMask,
        categoryLimitExceeded: false,
        categoryLimitDiagnostic: null
    };
}

export function extractLabels(normalizedDataset, schemaMap, labelSpec) {
    const count = normalizedDataset.rows.length;
    const labels = new Array(count);
    const columns = Array.isArray(labelSpec?.columns) && labelSpec.columns.length > 0
        ? labelSpec.columns
        : (labelSpec?.column ? [labelSpec.column] : []);

    for (let i = 0; i < count; i++) {
        if (!columns.length) {
            labels[i] = `ROW-${String(i + 1).padStart(4, "0")}`;
            continue;
        }
        const parts = [];
        for (const col of columns) {
            if (!schemaMap.has(col)) {
                throw new Error(`Label column "${col}" does not exist in dataset.`);
            }
            const val = normalizedDataset.rows[i][col];
            if (!isMissingCell(val)) {
                parts.push(String(val).trim());
            }
        }
        labels[i] = parts.length > 0 ? parts.join(" · ") : `ROW-${String(i + 1).padStart(4, "0")}`;
    }

    return { columns, labels };
}

export function resolveSeededOrder(count, seed = 42) {
    const rng = createSeededRandom(seed);
    const indices = Array.from({ length: count }, (_, idx) => idx);
    for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = indices[i];
        indices[i] = indices[j];
        indices[j] = tmp;
    }
    return indices;
}