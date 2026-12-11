import test from "node:test";
import assert from "node:assert/strict";
import { parseJSON } from "../js/modules/adapters/json.js";

test("unions keys across records and preserves nested values as JSON", () => {
    const parsed = parseJSON('[{"name":"Ada","meta":{"level":2}},{"name":"Grace","active":true}]');
    assert.deepEqual(parsed.headers, ["name", "meta", "active"]);
    assert.equal(parsed.rows[0].meta, '{"level":2}');
    assert.equal(parsed.rows[1].meta, "");
    assert.equal(parsed.rows[1].active, "true");
});

test("accepts an object containing a records array", () => {
    const parsed = parseJSON('{"records":[{"id":1},{"id":2}]}');
    assert.equal(parsed.rows.length, 2);
    assert.equal(parsed.rows[1].id, "2");
});

test("rejects invalid JSON, empty arrays and mixed arrays", () => {
    assert.throws(() => parseJSON("{broken"), /no es válido/i);
    assert.throws(() => parseJSON("[]"), /array no vacío/i);
    assert.throws(() => parseJSON('[{"id":1},null]'), /array no vacío/i);
});
