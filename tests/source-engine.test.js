import test from "node:test";
import assert from "node:assert/strict";
import { createSourceFromFile } from "../js/modules/source-engine.js";

test("rejects empty and oversized files before reading them", async () => {
    await assert.rejects(() => createSourceFromFile({ name: "empty.csv", size: 0 }), /vacío/i);
    await assert.rejects(() => createSourceFromFile({ name: "large.csv", size: 51 * 1024 * 1024 }), /50 MB/i);
});

test("rejects unsupported file content with an actionable message", async () => {
    const file = { name: "notes.bin", size: 12, type: "", text: async () => "plain text without a supported structure" };
    await assert.rejects(() => createSourceFromFile(file), /Formato no compatible/i);
});

test("propagates malformed delimited-file diagnostics", async () => {
    const file = { name: "broken.csv", size: 18, type: "text/csv", text: async () => "a,b\n1,2,3" };
    await assert.rejects(() => createSourceFromFile(file), /fila 2 tiene 3 columnas/i);
});
