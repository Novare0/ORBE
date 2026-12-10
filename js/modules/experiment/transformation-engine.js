import { createSeededRandom, validateTransformSpec } from "./experiment-state.js";
import { hashStringDeterministic } from "./mapping-engine.js";

const CHANNEL_KEYS = ["x", "y", "size", "color"];

export function applyTransformations(records, transformations = [], options = {}) {
    if (!Array.isArray(transformations)) {
        throw new Error("Transformations must be an array.");
    }
    const seed = Number.isFinite(Number(options.seed)) ? Math.floor(Number(options.seed)) : 42;
    let current = records.map(syncRecordChannels);
    const appliedLog = [];

    for (let stepIndex = 0; stepIndex < transformations.length; stepIndex++) {
        const validatedStep = validateTransformSpec(transformations[stepIndex], stepIndex);
        const stepSeed = (seed + Math.imul(stepIndex + 1, 7919)) >>> 0;
        const result = applySingleTransformation(current, validatedStep, stepSeed);
        current = result.records.map(syncRecordChannels);
        appliedLog.push({
            index: stepIndex,
            type: validatedStep.type,
            outputCount: current.length,
            meta: result.meta ?? {}
        });
    }

    return {
        records: current,
        appliedLog
    };
}

export function applySingleTransformation(records, step, seed = 42) {
    const validated = validateTransformSpec(step, 0);
    const params = validated.params;
    switch (validated.type) {
        case "scale":
            return transformNumericField(records, params, (v, p) => v * Number(p.factor ?? 1));
        case "offset":
            return transformNumericField(records, params, (v, p) => v + Number(p.delta ?? 0));
        case "clamp": {
            const min = params.min !== undefined && params.min !== null ? Number(params.min) : -Infinity;
            const max = params.max !== undefined && params.max !== null ? Number(params.max) : Infinity;
            return transformNumericField(records, params, v => Math.min(max, Math.max(min, v)));
        }
        case "jitter": {
            const amplitude = Number(params.amplitude ?? 0);
            const field = params.field ?? "y";
            let transformedCount = 0;
            const next = records.map((record, index) => {
                const copy = syncRecordChannels(record);
                const currentValue = copy[field];
                if (typeof currentValue === "number" && Number.isFinite(currentValue)) {
                    const identity = `${copy.sourceId ?? ""}:${copy.rowIndex ?? index}`;
                    const rowSeed = hashStringDeterministic(`${seed}:${identity}`);
                    const random = createSeededRandom(rowSeed)();
                    const updated = currentValue + ((random * 2) - 1) * amplitude;
                    copy[field] = updated;
                    if (CHANNEL_KEYS.includes(field)) copy.channels[field] = updated;
                    transformedCount++;
                }
                return copy;
            });
            return { records: next, meta: { field, transformedCount, identityStable: true } };
        }
        case "sort":
            return transformSort(records, params);
        case "stride":
            return transformStride(records, params);
        case "filter":
            return transformFilter(records, params);
        default:
            throw new Error(`Unsupported transformation type: "${validated.type}".`);
    }
}

function transformNumericField(records, params, fn) {
    const field = params.field ?? "y";
    let transformedCount = 0;
    const next = records.map(rec => {
        const copy = syncRecordChannels(rec);
        const currentVal = copy[field];
        if (typeof currentVal === "number" && Number.isFinite(currentVal)) {
            const updated = fn(currentVal, params);
            copy[field] = updated;
            if (CHANNEL_KEYS.includes(field)) {
                copy.channels[field] = updated;
            }
            transformedCount++;
        }
        return copy;
    });
    return { records: next, meta: { field, transformedCount } };
}

function transformSort(records, params) {
    const field = params.field ?? "y";
    const direction = params.direction === "desc" ? -1 : 1;
    const sorted = [...records].map(syncRecordChannels).sort((a, b) => {
        const av = a[field];
        const bv = b[field];
        if (typeof av === "number" && Number.isFinite(av) && typeof bv === "number" && Number.isFinite(bv)) {
            if (av !== bv) return (av - bv) * direction;
        } else {
            const sa = String(av ?? "");
            const sb = String(bv ?? "");
            if (sa !== sb) return sa.localeCompare(sb) * direction;
        }
        const idCmp = String(a.sourceId).localeCompare(String(b.sourceId));
        return idCmp !== 0 ? idCmp : a.rowIndex - b.rowIndex;
    });
    return { records: sorted, meta: { field, direction: direction === 1 ? "asc" : "desc" } };
}

function transformStride(records, params) {
    const stepSize = Math.max(1, Math.floor(Number(params.step ?? 1) || 1));
    const offset = Math.max(0, Math.floor(Number(params.offset ?? 0) || 0));
    const sliced = [];
    for (let i = offset; i < records.length; i += stepSize) {
        sliced.push(syncRecordChannels(records[i]));
    }
    return { records: sliced, meta: { step: stepSize, offset } };
}

function transformFilter(records, params) {
    const field = params.field ?? "y";
    const op = params.op ?? "present";
    const target = params.value;

    const filtered = records.filter(rec => {
        const val = rec[field];
        switch (op) {
            case "present":
                return val !== null && val !== undefined && !(typeof val === "number" && Number.isNaN(val));
            case "valid":
                return rec.status?.[field] === "valid" || (typeof val === "number" && Number.isFinite(val));
            case "gt":
                return typeof val === "number" && Number.isFinite(val) && val > Number(target);
            case "gte":
                return typeof val === "number" && Number.isFinite(val) && val >= Number(target);
            case "lt":
                return typeof val === "number" && Number.isFinite(val) && val < Number(target);
            case "lte":
                return typeof val === "number" && Number.isFinite(val) && val <= Number(target);
            case "eq":
                return val === target;
            default:
                throw new Error(`Unsupported filter operator: "${op}".`);
        }
    }).map(syncRecordChannels);

    return { records: filtered, meta: { field, op } };
}

function syncRecordChannels(record) {
    const channels = {
        ...(record.channels ? record.channels : {}),
        x: record.x,
        y: record.y,
        size: record.size,
        color: record.color
    };
    return {
        ...record,
        channels,
        status: record.status ? { ...record.status } : {}
    };
}