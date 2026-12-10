import {
    computeDatasetFingerprint,
    createExperimentSpec,
    EXPERIMENT_SPEC_VERSION,
    extractColumnSchema,
    validateSourceIdentity
} from "./experiment-state.js";
import { extractLabels, mapChannel } from "./mapping-engine.js";
import { applyTransformations } from "./transformation-engine.js";

export function evaluateExperiment(source, specInput = {}) {
    const { normalized, schema } = extractColumnSchema(source, source?.analysis ?? null);
    const totalSourceRows = normalized.rows.length;
    const contentFingerprint = computeDatasetFingerprint(normalized, { normalized: true });

    const spec = createExperimentSpec({
        ...specInput,
        sourceId: specInput.sourceId ?? source?.id ?? null,
        sourceName: specInput.sourceName ?? source?.name ?? null,
        rowCount: specInput.rowCount ?? totalSourceRows,
        contentFingerprint: specInput.contentFingerprint ?? contentFingerprint
    });

    const identityCheck = validateSourceIdentity(source, spec, normalized);
    if (!identityCheck.valid) {
        throw new Error(`Source validation failed (${identityCheck.reason}) for experiment "${spec.id}".`);
    }

    const sourceId = source?.id ?? spec.sourceId ?? "UNKNOWN_SOURCE";
    const channelOpts = { maxCategories: spec.renderLimits.maxCategories };

    const xMapped = mapChannel(spec.channels.x, normalized, schema, spec.seed, { ...channelOpts, channelName: "x" });
    const yMapped = mapChannel(spec.channels.y, normalized, schema, spec.seed, { ...channelOpts, channelName: "y" });
    const sizeMapped = mapChannel(spec.channels.size, normalized, schema, spec.seed, { ...channelOpts, channelName: "size" });
    const colorMapped = mapChannel(spec.channels.color, normalized, schema, spec.seed, { ...channelOpts, channelName: "color" });
    const labelMapped = extractLabels(normalized, schema, spec.channels.label);

    const baseRecords = new Array(totalSourceRows);
    for (let rowIndex = 0; rowIndex < totalSourceRows; rowIndex++) {
        baseRecords[rowIndex] = {
            sourceId,
            rowIndex,
            elementIndex: rowIndex,
            label: labelMapped.labels[rowIndex],
            x: xMapped.values[rowIndex],
            y: yMapped.values[rowIndex],
            size: sizeMapped.values[rowIndex],
            color: colorMapped.values[rowIndex],
            channels: {
                x: xMapped.values[rowIndex],
                y: yMapped.values[rowIndex],
                size: sizeMapped.values[rowIndex],
                color: colorMapped.values[rowIndex]
            },
            status: {
                x: xMapped.status[rowIndex],
                y: yMapped.status[rowIndex],
                size: sizeMapped.status[rowIndex],
                color: colorMapped.status[rowIndex]
            }
        };
    }

    const { records: transformedRecords, appliedLog } = applyTransformations(
        baseRecords,
        spec.transformations,
        { seed: spec.seed }
    );

    const maxElements = spec.renderLimits.maxElements;
    const truncated = transformedRecords.length > maxElements;
    const elements = transformedRecords
        .slice(0, maxElements)
        .map((rec, idx) => ({
            ...rec,
            elementIndex: idx,
            channels: {
                ...rec.channels,
                x: rec.x,
                y: rec.y,
                size: rec.size,
                color: rec.color
            }
        }));

    const xArray = new Float64Array(elements.length);
    const yArray = new Float64Array(elements.length);
    const sizeArray = new Float64Array(elements.length);

    for (let i = 0; i < elements.length; i++) {
        const el = elements[i];
        xArray[i] = typeof el.x === "number" && Number.isFinite(el.x) ? el.x : NaN;
        yArray[i] = typeof el.y === "number" && Number.isFinite(el.y) ? el.y : NaN;
        sizeArray[i] = typeof el.size === "number" && Number.isFinite(el.size) ? el.size : NaN;
    }

    // Diagnostics cover every evaluated row, independently of the render cap.
    // Unmapped channels are intentionally excluded: an unused channel is not missing data.
    const channelDiagnostics = {};
    const rowsWithMissing = new Uint8Array(transformedRecords.length);
    const rowsWithInvalid = new Uint8Array(transformedRecords.length);

    for (const [channelName, meta] of Object.entries({
        x: xMapped,
        y: yMapped,
        size: sizeMapped,
        color: colorMapped
    })) {
        const counts = { valid: 0, missing: 0, invalid: 0, unmapped: 0, constant: 0 };
        for (let rowIndex = 0; rowIndex < transformedRecords.length; rowIndex++) {
            const status = meta.status?.[rowIndex] ?? "unmapped";
            if (Object.hasOwn(counts, status)) counts[status]++;
            if (status === "missing") rowsWithMissing[rowIndex] = 1;
            if (status === "invalid") rowsWithInvalid[rowIndex] = 1;
        }
        channelDiagnostics[channelName] = {
            column: meta.column ?? null,
            mode: meta.mode ?? "unmapped",
            ...counts
        };
    }

    const missingCount = rowsWithMissing.reduce((sum, value) => sum + value, 0);
    const invalidCount = rowsWithInvalid.reduce((sum, value) => sum + value, 0);

    const diagnostics = [];
    for (const [channelName, meta] of Object.entries({
        x: xMapped,
        y: yMapped,
        size: sizeMapped,
        color: colorMapped
    })) {
        if (meta.categoryLimitExceeded && meta.categoryLimitDiagnostic) {
            diagnostics.push({
                code: "MAX_CATEGORIES_EXCEEDED",
                channel: channelName,
                ...meta.categoryLimitDiagnostic
            });
        }
    }

    return {
        specVersion: EXPERIMENT_SPEC_VERSION,
        spec,
        sourceId,
        contentFingerprint,
        totalSourceRows,
        evaluatedCount: transformedRecords.length,
        renderedCount: elements.length,
        truncated,
        renderLimits: { ...spec.renderLimits },
        diagnostics,
        missingCount,
        invalidCount,
        channelDiagnostics,
        appliedTransformations: appliedLog,
        channelsMeta: {
            x: xMapped,
            y: yMapped,
            size: sizeMapped,
            color: colorMapped,
            label: labelMapped
        },
        arrays: {
            x: xArray,
            y: yArray,
            size: sizeArray
        },
        elements
    };
}