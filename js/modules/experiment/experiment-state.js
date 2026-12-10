import { classifyColumns } from "../column-classifier.js";
import { normalizeDataset } from "../normalization.js";

export const EXPERIMENT_SPEC_VERSION = "0.4.0-exp.1";
export const SUPPORTED_SPEC_VERSIONS = Object.freeze(["0.4.0-exp.1", "0.4.0-exp.0", "0.3.x-legacy"]);
export const SUPPORTED_SCALES = Object.freeze(["linear", "zscore", "categorical"]);
export const SUPPORTED_TRANSFORMATION_TYPES = Object.freeze([
    "scale",
    "offset",
    "clamp",
    "jitter",
    "sort",
    "stride",
    "filter"
]);
export const SUPPORTED_FILTER_OPS = Object.freeze([
    "present",
    "valid",
    "gt",
    "gte",
    "lt",
    "lte",
    "eq"
]);

export const DEFAULT_RENDER_LIMITS = Object.freeze({
    maxElements: 5000,
    maxCategories: 64
});

export function createSeededRandom(seed = 1337) {
    let state = (Number.isFinite(Number(seed)) ? Math.floor(Number(seed)) : 1337) >>> 0;
    if (state === 0) state = 0x9e3779b9;
    return function nextRandom() {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Deterministic structural + content fingerprint (FNV-1a 32-bit x 2 = 64-bit hex digest)
 * over normalized headers and row values.
 * Limitations:
 * - Uses a non-cryptographic 64-bit hash (two 32-bit FNV-1a lanes), so adversarial
 *   collision resistance is not cryptographic.
 * - Sensitive to header/row ordering and cell values; does not inspect unnormalized
 *   raw file bytes or external metadata.
 */
export function computeDatasetFingerprint(sourceOrDataset, options = {}) {
    const rawDataset = sourceOrDataset?.dataset ?? sourceOrDataset;
    if (!rawDataset || !Array.isArray(rawDataset.headers) || !Array.isArray(rawDataset.rows)) {
        return null;
    }

    const normalized = options.normalized === true ? rawDataset : normalizeDataset(rawDataset);
    let h1 = 0x811c9dc5 >>> 0;
    let h2 = 0x01000193 >>> 0;

    function mixString(str) {
        const s = String(str);
        for (let i = 0; i < s.length; i++) {
            const code = s.charCodeAt(i);
            h1 ^= code;
            h1 = Math.imul(h1, 0x01000193) >>> 0;
            h2 ^= (code ^ (i & 0xff));
            h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
        }
        h1 ^= 0x1e;
        h1 = Math.imul(h1, 0x01000193) >>> 0;
        h2 ^= 0x1f;
        h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }

    mixString(`H:${normalized.headers.length}`);
    for (const header of normalized.headers) {
        mixString(`hdr:${header}`);
    }

    mixString(`R:${normalized.rows.length}`);
    for (let r = 0; r < normalized.rows.length; r++) {
        const row = normalized.rows[r];
        mixString(`row:${r}`);
        for (let c = 0; c < normalized.headers.length; c++) {
            const key = normalized.headers[c];
            const val = row[key];
            const tag = val === null ? "null" : val === undefined ? "undef" : typeof val;
            mixString(`c:${c}:${tag}:${String(val)}`);
        }
    }

    return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export function validateChannelSpec(channel, channelName = "channel") {
    if (channel === null || channel === undefined) {
        return null;
    }
    if (typeof channel !== "object" || Array.isArray(channel)) {
        throw new Error(`Malformed ${channelName} channel specification: expected an object or null.`);
    }
    if (channel.column !== undefined && channel.column !== null) {
        if (typeof channel.column !== "string" || channel.column.trim() === "") {
            throw new Error(`Malformed ${channelName} channel column: expected a non-empty string.`);
        }
    }

    const scale = channel.scale ?? "linear";
    const interpretation = channel.interpretation ?? null;
    if (interpretation !== null && interpretation !== "numeric") {
        throw new Error(`Unsupported interpretation "${String(interpretation)}" for ${channelName} channel.`);
    }
    if (typeof scale !== "string" || !SUPPORTED_SCALES.includes(scale)) {
        throw new Error(`Unsupported scale "${String(scale)}" for ${channelName} channel.`);
    }

    if (channel.range !== undefined && channel.range !== null) {
        if (!Array.isArray(channel.range) || channel.range.length !== 2) {
            throw new Error(`Invalid range for ${channelName} channel: expected [min, max] pair.`);
        }
        const min = Number(channel.range[0]);
        const max = Number(channel.range[1]);
        if (!Number.isFinite(min) || !Number.isFinite(max)) {
            throw new Error(`Invalid range for ${channelName} channel: bounds must be finite numbers.`);
        }
        if (min >= max) {
            throw new Error(`Invalid range [${min}, ${max}] for ${channelName} channel: min must be less than max.`);
        }
    }

    if (channel.domain !== undefined && channel.domain !== null) {
        if (!Array.isArray(channel.domain) || channel.domain.length !== 2) {
            throw new Error(`Invalid domain for ${channelName} channel: expected [min, max] pair.`);
        }
        const dMin = Number(channel.domain[0]);
        const dMax = Number(channel.domain[1]);
        if (!Number.isFinite(dMin) || !Number.isFinite(dMax) || dMin >= dMax) {
            throw new Error(`Invalid domain for ${channelName} channel: expected finite numbers with min < max.`);
        }
    }

    if (channel.palette !== undefined && channel.palette !== null) {
        if (!Array.isArray(channel.palette) || channel.palette.length === 0 || channel.palette.some(c => typeof c !== "string" || !c.trim())) {
            throw new Error(`Invalid palette for ${channelName} channel: expected a non-empty array of color strings.`);
        }
    }

    return {
        column: channel.column ?? null,
        scale,
        interpretation,
        domain: Array.isArray(channel.domain) ? [Number(channel.domain[0]), Number(channel.domain[1])] : null,
        range: Array.isArray(channel.range) ? [Number(channel.range[0]), Number(channel.range[1])] : null,
        palette: Array.isArray(channel.palette) ? [...channel.palette] : null,
        fallback: channel.fallback ?? null
    };
}

export function validateLabelSpec(label) {
    if (label === null || label === undefined) {
        return null;
    }
    if (typeof label !== "object" || Array.isArray(label)) {
        throw new Error("Malformed label channel specification: expected an object or null.");
    }
    if (label.column !== undefined && label.column !== null && (typeof label.column !== "string" || !label.column.trim())) {
        throw new Error("Malformed label column: expected a non-empty string.");
    }
    if (label.columns !== undefined && label.columns !== null) {
        if (!Array.isArray(label.columns) || label.columns.some(col => typeof col !== "string" || !col.trim())) {
            throw new Error("Malformed label columns: expected an array of non-empty strings.");
        }
    }
    return {
        column: label.column ?? null,
        columns: Array.isArray(label.columns) ? [...label.columns] : null
    };
}

export function validateTransformSpec(transform, index = 0) {
    if (!transform || typeof transform !== "object" || Array.isArray(transform)) {
        throw new Error(`Malformed transformation at index ${index}: expected an object.`);
    }
    if (typeof transform.type !== "string" || !SUPPORTED_TRANSFORMATION_TYPES.includes(transform.type)) {
        throw new Error(`Unsupported transformation type "${String(transform.type)}" at index ${index}.`);
    }
    const params = transform.params ?? {};
    if (typeof params !== "object" || Array.isArray(params)) {
        throw new Error(`Malformed transformation params at index ${index}: expected an object.`);
    }

    if (transform.type === "scale") {
        const factor = Number(params.factor ?? 1);
        if (!Number.isFinite(factor)) {
            throw new Error(`Invalid scale factor at index ${index}: must be a finite number.`);
        }
    } else if (transform.type === "offset") {
        const delta = Number(params.delta ?? 0);
        if (!Number.isFinite(delta)) {
            throw new Error(`Invalid offset delta at index ${index}: must be a finite number.`);
        }
    } else if (transform.type === "clamp") {
        const hasMin = params.min !== undefined && params.min !== null;
        const hasMax = params.max !== undefined && params.max !== null;
        const min = hasMin ? Number(params.min) : -Infinity;
        const max = hasMax ? Number(params.max) : Infinity;
        if ((hasMin && !Number.isFinite(min)) || (hasMax && !Number.isFinite(max)) || min > max) {
            throw new Error(`Invalid clamp bounds at index ${index}: expected finite bounds with min <= max.`);
        }
    } else if (transform.type === "jitter") {
        const amplitude = Number(params.amplitude ?? 0);
        if (!Number.isFinite(amplitude) || amplitude < 0) {
            throw new Error(`Invalid jitter amplitude at index ${index}: must be a non-negative finite number.`);
        }
    } else if (transform.type === "stride") {
        if (params.step !== undefined && (!Number.isFinite(Number(params.step)) || Math.floor(Number(params.step)) < 1)) {
            throw new Error(`Invalid stride step at index ${index}: must be >= 1.`);
        }
        if (params.offset !== undefined && (!Number.isFinite(Number(params.offset)) || Math.floor(Number(params.offset)) < 0)) {
            throw new Error(`Invalid stride offset at index ${index}: must be >= 0.`);
        }
    } else if (transform.type === "filter") {
        const op = params.op ?? "present";
        if (!SUPPORTED_FILTER_OPS.includes(op)) {
            throw new Error(`Unsupported filter operator "${String(op)}" at index ${index}.`);
        }
        if (["gt", "gte", "lt", "lte"].includes(op) && !Number.isFinite(Number(params.value))) {
            throw new Error(`Invalid filter threshold for operator "${op}" at index ${index}: expected a finite number.`);
        }
    }

    return {
        type: transform.type,
        params: { ...params }
    };
}

export function createExperimentSpec(options = {}) {
    if (options !== undefined && (typeof options !== "object" || options === null || Array.isArray(options))) {
        throw new Error("Experiment specification must be an object.");
    }
    const opts = options ?? {};
    const specVersion = opts.specVersion ?? EXPERIMENT_SPEC_VERSION;
    if (typeof specVersion !== "string" || !SUPPORTED_SPEC_VERSIONS.includes(specVersion)) {
        throw new Error(`Unsupported experiment specVersion "${String(specVersion)}".`);
    }

    const channels = opts.channels ?? {};
    if (typeof channels !== "object" || Array.isArray(channels)) {
        throw new Error("Malformed channels specification: expected an object.");
    }

    const rawTransforms = opts.transformations ?? [];
    if (!Array.isArray(rawTransforms)) {
        throw new Error("Malformed transformations specification: expected an array.");
    }

    const validatedChannels = {
        x: validateChannelSpec(channels.x, "x"),
        y: validateChannelSpec(channels.y, "y"),
        size: validateChannelSpec(channels.size, "size"),
        color: validateChannelSpec(channels.color, "color"),
        label: validateLabelSpec(channels.label)
    };
    for (const channelName of ["x", "y", "size"]) {
        if (validatedChannels[channelName]?.scale === "categorical") {
            throw new Error(`Categorical scale is not supported for the ${channelName.toUpperCase()} channel.`);
        }
    }

    return {
        specVersion,
        id: typeof opts.id === "string" && opts.id.trim() ? opts.id : `exp-${Date.now().toString(36)}`,
        name: String(opts.name ?? "UNTITLED_EXPERIMENT"),
        sourceId: opts.sourceId ?? null,
        sourceName: opts.sourceName ?? null,
        rowCount: Number.isInteger(opts.rowCount) ? opts.rowCount : null,
        contentFingerprint: typeof opts.contentFingerprint === "string" && opts.contentFingerprint.length > 0
            ? opts.contentFingerprint
            : null,
        seed: Number.isFinite(Number(opts.seed)) ? Math.floor(Number(opts.seed)) : 42,
        channels: validatedChannels,
        transformations: rawTransforms.map((step, idx) => validateTransformSpec(step, idx)),
        renderLimits: normalizeRenderLimits(opts.renderLimits)
    };
}

export function normalizeRenderLimits(limits = {}) {
    if (limits !== undefined && limits !== null && (typeof limits !== "object" || Array.isArray(limits))) {
        throw new Error("Malformed renderLimits: expected an object.");
    }
    const rawMaxElements = Number(limits?.maxElements);
    const rawMaxCategories = Number(limits?.maxCategories);
    if (limits?.maxElements !== undefined && (!Number.isFinite(rawMaxElements) || rawMaxElements <= 0)) {
        throw new Error("Invalid renderLimits.maxElements: must be a positive finite number.");
    }
    if (limits?.maxCategories !== undefined && (!Number.isFinite(rawMaxCategories) || rawMaxCategories <= 0)) {
        throw new Error("Invalid renderLimits.maxCategories: must be a positive finite number.");
    }
    return {
        maxElements: Number.isFinite(rawMaxElements) && rawMaxElements > 0
            ? Math.floor(rawMaxElements)
            : DEFAULT_RENDER_LIMITS.maxElements,
        maxCategories: Number.isFinite(rawMaxCategories) && rawMaxCategories > 0
            ? Math.floor(rawMaxCategories)
            : DEFAULT_RENDER_LIMITS.maxCategories
    };
}

export function createExperimentState(initial = {}) {
    const safeInitial = initial && typeof initial === "object" && !Array.isArray(initial) ? initial : {};
    const specs = Array.isArray(safeInitial.experiments)
        ? safeInitial.experiments.map(spec => createExperimentSpec(spec))
        : [];
    const activeId = safeInitial.activeExperimentId && specs.some(s => s.id === safeInitial.activeExperimentId)
        ? safeInitial.activeExperimentId
        : (specs[0]?.id ?? null);

    return {
        specVersion: EXPERIMENT_SPEC_VERSION,
        experiments: specs,
        activeExperimentId: activeId
    };
}

export function getActiveExperiment(state) {
    if (!state || !Array.isArray(state.experiments)) return null;
    return state.experiments.find(exp => exp.id === state.activeExperimentId) ?? null;
}

export function upsertExperimentSpec(state, specInput) {
    const nextState = createExperimentState(state);
    const spec = createExperimentSpec(specInput);
    const index = nextState.experiments.findIndex(item => item.id === spec.id);
    if (index >= 0) {
        nextState.experiments[index] = spec;
    } else {
        nextState.experiments.push(spec);
    }
    nextState.activeExperimentId = spec.id;
    return nextState;
}

export function validateSourceIdentity(source, spec, normalizedDataset = null) {
    if (!source || typeof source !== "object") {
        return {
            valid: false,
            reason: "MISSING_SOURCE",
            expectedSourceId: spec?.sourceId ?? null,
            actualSourceId: null
        };
    }

    const actualSourceId = source.id ?? null;
    if (spec?.sourceId && actualSourceId !== spec.sourceId) {
        return {
            valid: false,
            reason: "SOURCE_ID_MISMATCH",
            expectedSourceId: spec.sourceId,
            actualSourceId
        };
    }

    const rowCount = source.dataset?.rows?.length ?? source.analysis?.rowCount ?? 0;
    if (Number.isInteger(spec?.rowCount) && spec.rowCount !== rowCount) {
        return {
            valid: false,
            reason: "ROW_COUNT_MISMATCH",
            expectedRowCount: spec.rowCount,
            actualRowCount: rowCount
        };
    }

    const actualFingerprint = computeDatasetFingerprint(normalizedDataset ?? source, { normalized: normalizedDataset !== null });
    if (spec?.contentFingerprint && actualFingerprint && spec.contentFingerprint !== actualFingerprint) {
        return {
            valid: false,
            reason: "CONTENT_FINGERPRINT_MISMATCH",
            expectedFingerprint: spec.contentFingerprint,
            actualFingerprint
        };
    }

    return {
        valid: true,
        reason: null,
        sourceId: actualSourceId,
        rowCount,
        contentFingerprint: actualFingerprint
    };
}

export function extractColumnSchema(sourceOrDataset, existingAnalysis = null) {
    const dataset = sourceOrDataset?.dataset ?? sourceOrDataset;
    const normalized = normalizeDataset(dataset);
    const classifications = Array.isArray(existingAnalysis?.columns)
        ? existingAnalysis.columns
        : classifyColumns(normalized);

    const schema = new Map();
    for (const header of normalized.headers) {
        const match = classifications.find(col => col.name === header);
        const type = match?.type ?? "categorical";
        schema.set(header, {
            name: header,
            type,
            isLabelOnly: type === "identifier" || type === "text"
        });
    }
    return { normalized, schema };
}

export function serializeExperimentState(state) {
    const clean = createExperimentState(state);
    return {
        specVersion: clean.specVersion,
        activeExperimentId: clean.activeExperimentId,
        experiments: clean.experiments.map(spec => ({
            ...spec,
            channels: {
                x: cloneChannelSpec(spec.channels.x),
                y: cloneChannelSpec(spec.channels.y),
                size: cloneChannelSpec(spec.channels.size),
                color: cloneChannelSpec(spec.channels.color),
                label: cloneLabelSpec(spec.channels.label)
            },
            transformations: spec.transformations.map(cloneTransformSpec),
            renderLimits: { ...spec.renderLimits }
        }))
    };
}

export function deserializeExperimentState(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return createExperimentState();
    }

    const rawExperiments = Array.isArray(raw.experiments) ? raw.experiments : [];
    const migratedSpecs = [];

    for (const item of rawExperiments) {
        const migrated = migrateLegacyOrInvalidSpec(item);
        if (migrated) {
            migratedSpecs.push(migrated);
        }
    }

    const activeId = raw.activeExperimentId && migratedSpecs.some(s => s.id === raw.activeExperimentId)
        ? raw.activeExperimentId
        : (migratedSpecs[0]?.id ?? null);

    return {
        specVersion: EXPERIMENT_SPEC_VERSION,
        experiments: migratedSpecs,
        activeExperimentId: activeId
    };
}

function migrateLegacyOrInvalidSpec(item) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
        return null;
    }

    const legacyVersion = item.specVersion;
    if (legacyVersion === "0.3.x-legacy" || legacyVersion === "0.4.0-exp.0") {
        const migratedChannels = {};
        for (const key of ["x", "y", "size", "color"]) {
            const ch = item.channels?.[key];
            if (ch && typeof ch === "object") {
                const candidateScale = ch.scale ?? (key === "color" ? "categorical" : "linear");
                const safeScale = SUPPORTED_SCALES.includes(candidateScale) ? candidateScale : "linear";
                const candidateRange = Array.isArray(ch.range) && ch.range.length === 2
                    && Number.isFinite(Number(ch.range[0])) && Number.isFinite(Number(ch.range[1]))
                    && Number(ch.range[0]) < Number(ch.range[1])
                    ? [Number(ch.range[0]), Number(ch.range[1])]
                    : [0, 1];
                migratedChannels[key] = {
                    column: typeof ch.column === "string" && ch.column.trim() ? ch.column : null,
                    scale: safeScale,
                    interpretation: ch.interpretation === "numeric" ? "numeric" : null,
                    range: candidateRange,
                    palette: Array.isArray(ch.palette) && ch.palette.length > 0 ? [...ch.palette] : null,
                    fallback: ch.fallback ?? null
                };
            }
        }
        const safeTransforms = Array.isArray(item.transformations)
            ? item.transformations.filter(t => t && typeof t.type === "string" && SUPPORTED_TRANSFORMATION_TYPES.includes(t.type))
            : [];
        return createExperimentSpec({
            ...item,
            specVersion: EXPERIMENT_SPEC_VERSION,
            channels: migratedChannels,
            transformations: safeTransforms
        });
    }

    try {
        return createExperimentSpec(item);
    } catch {
        return null;
    }
}

function cloneChannelSpec(channel) {
    if (!channel || typeof channel !== "object") return null;
    return {
        column: channel.column ?? null,
        scale: channel.scale ?? "linear",
        interpretation: channel.interpretation ?? null,
        domain: Array.isArray(channel.domain) ? [...channel.domain] : null,
        range: Array.isArray(channel.range) ? [...channel.range] : null,
        palette: Array.isArray(channel.palette) ? [...channel.palette] : null,
        fallback: channel.fallback ?? null
    };
}

function cloneLabelSpec(label) {
    if (!label || typeof label !== "object") return null;
    return {
        column: label.column ?? null,
        columns: Array.isArray(label.columns) ? [...label.columns] : null
    };
}

function cloneTransformSpec(transform) {
    if (!transform || typeof transform !== "object") return null;
    return {
        type: transform.type,
        params: transform.params && typeof transform.params === "object" ? { ...transform.params } : {}
    };
}