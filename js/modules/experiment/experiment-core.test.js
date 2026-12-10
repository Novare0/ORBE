import test from "node:test";
import assert from "node:assert/strict";

import {
    computeDatasetFingerprint,
    createExperimentSpec,
    createExperimentState,
    deserializeExperimentState,
    serializeExperimentState,
    upsertExperimentSpec,
    validateSourceIdentity
} from "./experiment-state.js";
import { colorForCategory } from "./mapping-engine.js";
import { applyTransformations } from "./transformation-engine.js";
import { evaluateExperiment } from "./experiment-engine.js";

function makeSampleSource(overrides = {}) {
    const dataset = {
        headers: ["id", "category", "amount", "notes", "flag"],
        delimiter: ",",
        rows: [
            { id: "ID-100", category: "Alpha", amount: "10", notes: "First long note for testing label-only behavior", flag: "true" },
            { id: "ID-101", category: "  alpha  ", amount: "20", notes: "Second long note for testing label-only behavior", flag: "false" },
            { id: "ID-102", category: "Beta", amount: "", notes: "Third long note for testing label-only behavior", flag: "true" },
            { id: "ID-103", category: "Gamma", amount: "NOT_A_NUM", notes: "Fourth long note for testing label-only behavior", flag: "false" },
            { id: "ID-104", category: "Beta", amount: "40", notes: "Fifth long note for testing label-only behavior", flag: "true" }
        ]
    };
    return {
        id: "src-001",
        name: "sample.csv",
        type: "csv",
        format: "csv",
        dataset,
        ...overrides
    };
}

test("extracts numeric and categorical columns while preserving missing and invalid markers", () => {
    const source = makeSampleSource();
    const evaluated = evaluateExperiment(source, {
        channels: {
            x: { column: "amount", interpretation: "numeric", scale: "linear", range: [0, 100] },
            color: { column: "category", scale: "categorical" }
        }
    });

    const numCol = evaluated.channelsMeta.x;
    assert.equal(numCol.declaredType, "categorical");
    assert.equal(numCol.validCount, 3);
    assert.equal(numCol.missingCount, 1);
    assert.equal(numCol.invalidCount, 1);
    assert.equal(numCol.missingMask[2], 1);
    assert.equal(numCol.invalidMask[3], 1);
    assert.equal(Number.isNaN(numCol.numeric[2]), true);
    assert.equal(Number.isNaN(numCol.numeric[3]), true);

    const catCol = evaluated.channelsMeta.color;
    assert.equal(catCol.categories.length, 3);
    assert.equal(catCol.categories.some(c => c.key === "other"), false);
});

test("deterministic normalization, category colors, and label-only enforcement", () => {
    const source = makeSampleSource();
    const spec = createExperimentSpec({
        sourceId: source.id,
        seed: 99,
        channels: {
            x: { column: "amount", interpretation: "numeric", scale: "linear", range: [10, 50] },
            color: { column: "category", scale: "categorical" },
            label: { columns: ["id", "notes"] }
        }
    });

    const runA = evaluateExperiment(source, spec);
    const runB = evaluateExperiment(source, spec);

    assert.deepEqual(runA.elements, runB.elements);
    assert.deepEqual(Array.from(runA.arrays.x), Array.from(runB.arrays.x));
    assert.equal(colorForCategory("Alpha"), colorForCategory("  ALPHA  "));

    assert.throws(() => {
        evaluateExperiment(source, {
            channels: { x: { column: "id", scale: "linear" } }
        });
    }, /label-only/);

    assert.throws(() => {
        evaluateExperiment(source, {
            channels: { x: { column: "notes", scale: "linear" } }
        });
    }, /label-only/);

    assert.throws(() => {
        createExperimentSpec({ channels: { x: { column: "amount", interpretation: "automatic" } } });
    }, /Unsupported interpretation/);
});

test("preserves sourceId and rowIndex, keeps record.channels synchronized, and does not mutate input", () => {
    const source = makeSampleSource();
    const snapshotBefore = JSON.stringify(source);

    const evaluated = evaluateExperiment(source, {
        seed: 7,
        channels: {
            x: { column: "amount", interpretation: "numeric", scale: "linear", range: [0, 50] },
            y: { column: "amount", interpretation: "numeric", scale: "linear", range: [0, 10] },
            size: { column: "amount", interpretation: "numeric", scale: "linear", range: [2, 8] },
            color: { column: "category", scale: "categorical" }
        },
        transformations: [
            { type: "scale", params: { field: "y", factor: 2 } },
            { type: "offset", params: { field: "y", delta: 3 } },
            { type: "clamp", params: { field: "y", min: 0, max: 20 } },
            { type: "jitter", params: { field: "x", amplitude: 1.5 } },
            { type: "sort", params: { field: "y", direction: "desc" } }
        ]
    });

    assert.equal(JSON.stringify(source), snapshotBefore);
    assert.equal(evaluated.elements.length, 5);
    for (const el of evaluated.elements) {
        assert.equal(el.sourceId, "src-001");
        assert.equal(Number.isInteger(el.rowIndex), true);
        assert.equal(el.rowIndex >= 0 && el.rowIndex < 5, true);
        assert.equal(el.channels.x, el.x);
        assert.equal(el.channels.y, el.y);
        assert.equal(el.channels.size, el.size);
        assert.equal(el.channels.color, el.color);
    }

    const { records: strided } = applyTransformations(evaluated.elements, [
        { type: "stride", params: { step: 2, offset: 1 } }
    ]);
    assert.equal(strided.length, 2);
    assert.equal(strided[0].sourceId, "src-001");
    assert.equal(Number.isInteger(strided[0].rowIndex), true);
    assert.equal(strided[0].channels.y, strided[0].y);
});

test("maxCategories returns explicit diagnostic without merging into other", () => {
    const source = makeSampleSource();
    const evaluated = evaluateExperiment(source, {
        channels: {
            color: { column: "category", scale: "categorical" }
        },
        renderLimits: { maxElements: 100, maxCategories: 2 }
    });

    const catMeta = evaluated.channelsMeta.color;
    assert.equal(catMeta.categoryLimitExceeded, true);
    assert.deepEqual(catMeta.categoryLimitDiagnostic, {
        column: "category",
        maxCategories: 2,
        observedCount: 3,
        exceededBy: 1,
        mergedIntoOther: false
    });
    assert.equal(catMeta.categories.length, 3);
    assert.equal(catMeta.categories.some(c => c.key === "other"), false);
    assert.equal(evaluated.diagnostics.length, 1);
    assert.equal(evaluated.diagnostics[0].code, "MAX_CATEGORIES_EXCEEDED");
});

test("enforces explicit renderLimits and validates source identity including changed content with same ID and rowCount", () => {
    const source = makeSampleSource();
    const limited = evaluateExperiment(source, {
        channels: { y: { column: "amount", interpretation: "numeric", scale: "linear" } },
        renderLimits: { maxElements: 2, maxCategories: 10 }
    });
    assert.equal(limited.renderedCount, 2);
    assert.equal(limited.evaluatedCount, 5);
    assert.equal(limited.truncated, true);
    assert.equal(limited.missingCount, 1);
    assert.equal(limited.invalidCount, 1);
    assert.ok(typeof limited.contentFingerprint === "string" && limited.contentFingerprint.length > 0);

    const state = upsertExperimentSpec(createExperimentState(), limited.spec);
    const restored = deserializeExperimentState(serializeExperimentState(state));
    const active = restored.experiments[0];
    assert.equal(active.channels.y.interpretation, "numeric");

    assert.equal(validateSourceIdentity(source, active).valid, true);

    const otherSource = { ...source, id: "src-different" };
    assert.equal(validateSourceIdentity(otherSource, active).valid, false);
    assert.equal(validateSourceIdentity(otherSource, active).reason, "SOURCE_ID_MISMATCH");

    const shorterSource = {
        ...source,
        dataset: { ...source.dataset, rows: source.dataset.rows.slice(0, 2) }
    };
    assert.equal(validateSourceIdentity(shorterSource, active).valid, false);
    assert.equal(validateSourceIdentity(shorterSource, active).reason, "ROW_COUNT_MISMATCH");

    // Same sourceId and same rowCount (5 rows), but modified cell content
    const mutatedContentSource = {
        ...source,
        dataset: {
            ...source.dataset,
            rows: source.dataset.rows.map((row, idx) => idx === 0 ? { ...row, amount: "999" } : { ...row })
        }
    };
    assert.notEqual(computeDatasetFingerprint(source), computeDatasetFingerprint(mutatedContentSource));
    const contentCheck = validateSourceIdentity(mutatedContentSource, active);
    assert.equal(contentCheck.valid, false);
    assert.equal(contentCheck.reason, "CONTENT_FINGERPRINT_MISMATCH");
});

test("rejects invalid specs, unsupported transformations, bad ranges, bad scales, and deserializes safely", () => {
    const source = makeSampleSource();

    assert.throws(() => {
        evaluateExperiment(source, {
            channels: { x: { column: "amount", scale: "logarithmic" } }
        });
    }, /Unsupported scale/);

    assert.throws(() => {
        evaluateExperiment(source, {
            channels: { x: { column: "amount", interpretation: "numeric", scale: "linear", range: [100, 10] } }
        });
    }, /Invalid range/);

    assert.throws(() => {
        evaluateExperiment(source, {
            channels: "invalid-channel"
        });
    }, /Malformed channels/);

    assert.throws(() => {
        evaluateExperiment(source, {
            transformations: [{ type: "warp", params: { factor: 2 } }]
        });
    }, /Unsupported transformation type/);

    assert.deepEqual(deserializeExperimentState(null), createExperimentState());
    assert.deepEqual(deserializeExperimentState("corrupted"), createExperimentState());

    const safeDeserialized = deserializeExperimentState({
        specVersion: "0.4.0-exp.1",
        activeExperimentId: "exp-legacy",
        experiments: [
            {
                id: "exp-legacy",
                specVersion: "0.4.0-exp.0",
                channels: {
                    y: { column: "amount", scale: "bogus-scale", range: [50, 10] }
                },
                transformations: [
                    { type: "invalid-step" },
                    { type: "offset", params: { delta: 5 } }
                ]
            },
            {
                id: "exp-broken",
                channels: { x: { column: "amount", scale: "unknown" } }
            }
        ]
    });

    assert.equal(safeDeserialized.experiments.length, 1);
    assert.equal(safeDeserialized.experiments[0].id, "exp-legacy");
    assert.equal(safeDeserialized.experiments[0].channels.y.scale, "linear");
    assert.deepEqual(safeDeserialized.experiments[0].channels.y.range, [0, 1]);
    assert.equal(safeDeserialized.experiments[0].transformations.length, 1);
    assert.equal(safeDeserialized.experiments[0].transformations[0].type, "offset");
});

test("jitter is stable for each source row when record order changes", () => {
    const records = [
        { sourceId: "src-stable", rowIndex: 0, y: 10, channels: { y: 10 } },
        { sourceId: "src-stable", rowIndex: 1, y: 20, channels: { y: 20 } },
        { sourceId: "src-stable", rowIndex: 2, y: 30, channels: { y: 30 } }
    ];
    const jitter = [{ type: "jitter", params: { field: "y", amplitude: 2 } }];
    const forward = applyTransformations(records, jitter, { seed: 123 }).records;
    const reversed = applyTransformations([...records].reverse(), jitter, { seed: 123 }).records;
    const forwardByRow = new Map(forward.map(record => [record.rowIndex, record.y]));
    for (const record of reversed) {
        assert.equal(record.y, forwardByRow.get(record.rowIndex));
    }
});

test("spatial channels reject categorical scales and non-numeric columns", () => {
    const source = makeSampleSource();
    assert.throws(() => evaluateExperiment(source, {
        channels: { x: { column: "category", scale: "categorical" } }
    }), /Categorical scale is not supported/);
    assert.throws(() => evaluateExperiment(source, {
        channels: { y: { column: "category", scale: "linear" } }
    }), /numeric data is required/);
    assert.throws(() => evaluateExperiment(source, {
        channels: { size: { column: "flag", scale: "linear" } }
    }), /numeric data is required/);
});

test("color channels accept categorical data only with categorical scale", () => {
    const source = makeSampleSource();
    assert.throws(() => evaluateExperiment(source, {
        channels: { color: { column: "category", scale: "linear" } }
    }), /requires a categorical scale/);
    const evaluated = evaluateExperiment(source, {
        channels: { color: { column: "category", scale: "categorical" } }
    });
    assert.equal(evaluated.channelsMeta.color.mode, "categorical");
});


test("reports missing and invalid values per mapped channel across the full evaluated dataset", () => {
    const source = makeSampleSource();
    const evaluated = evaluateExperiment(source, {
        channels: {
            x: { column: "amount", interpretation: "numeric", scale: "linear" },
            y: { column: "amount", interpretation: "numeric", scale: "linear" },
            color: { column: "category", scale: "categorical" }
        },
        renderLimits: { maxElements: 2, maxCategories: 2 }
    });

    assert.equal(evaluated.renderedCount, 2);
    assert.equal(evaluated.evaluatedCount, 5);
    assert.equal(evaluated.missingCount, 1);
    assert.equal(evaluated.invalidCount, 1);
    assert.deepEqual(
        {
            valid: evaluated.channelDiagnostics.x.valid,
            missing: evaluated.channelDiagnostics.x.missing,
            invalid: evaluated.channelDiagnostics.x.invalid
        },
        { valid: 3, missing: 1, invalid: 1 }
    );
    assert.equal(evaluated.channelDiagnostics.color.valid, 5);
    assert.equal(evaluated.channelDiagnostics.size.unmapped, 5);
});

test("categorical mapping handles high-cardinality datasets with indexed lookups", () => {
    const rows = Array.from({ length: 3000 }, (_, index) => ({
        amount: String(index),
        category: `category-${String(index).padStart(4, "0")}`
    }));
    const source = {
        id: "src-high-cardinality",
        name: "high-cardinality.csv",
        type: "csv",
        dataset: { headers: ["amount", "category"], delimiter: ",", rows }
    };
    const evaluated = evaluateExperiment(source, {
        channels: {
            x: { column: "amount", scale: "linear", range: [0, 1] },
            color: { column: "category", scale: "categorical" }
        },
        renderLimits: { maxElements: 100, maxCategories: 64 }
    });

    assert.equal(evaluated.channelsMeta.color.categories.length, 3000);
    assert.equal(evaluated.channelsMeta.color.categoryLimitExceeded, true);
    assert.equal(new Set(Array.from(evaluated.channelsMeta.color.numericValues)).size, 3000);
    assert.equal(evaluated.renderedCount, 100);
    assert.equal(evaluated.evaluatedCount, 3000);
});
