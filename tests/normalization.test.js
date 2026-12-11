import test from "node:test";
import assert from "node:assert/strict";
import { normalizeDataset, previewRows } from "../js/modules/normalization.js";

test("normalizes rows without changing the input", () => {
    const input = { headers: ["name", "score"], rows: [{ name: "Ada", score: null }] };
    const normalized = normalizeDataset(input);
    assert.equal(normalized.rows[0].score, "");
    assert.equal(input.rows[0].score, null);
});

test("protects special object keys and creates unique headers", () => {
    const row = Object.create(null);
    row.__proto__ = "safe";
    row.value = 1;
    row.value_2 = 2;
    const normalized = normalizeDataset({
        headers: ["__proto__", "value", "value"],
        rows: [row]
    });
    assert.deepEqual(normalized.headers, ["__proto__", "value", "value_2"]);
    assert.equal(Object.getPrototypeOf(normalized.rows[0]), null);
});

test("rejects malformed or oversized dataset shapes", () => {
    assert.throws(() => normalizeDataset({ headers: [], rows: [] }), /no contiene encabezados/i);
    assert.throws(() => normalizeDataset({ headers: ["a"], rows: [null] }), /registro 1/i);
});

test("previewRows clamps invalid limits", () => {
    assert.deepEqual(previewRows([1, 2, 3], -2), []);
    assert.deepEqual(previewRows([1, 2, 3], 2), [1, 2]);
});
