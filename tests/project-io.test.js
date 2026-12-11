import test from "node:test";
import assert from "node:assert/strict";
import { hydrateProjectPayload, readProjectFile } from "../js/modules/project-io.js";

test("hydrates an exported ORBE project and rebuilds dataset analysis", () => {
    const project = hydrateProjectPayload({
        format: "ORBE_PROJECT",
        version: 1,
        id: "project-1",
        name: "Starter",
        mode: "discovery",
        activeSourceId: "source-1",
        sources: [{ id: "source-1", name: "data.csv", type: "csv", text: "label,value\nA,2\nB,3" }]
    });
    assert.equal(project.sources[0].analysis.rowCount, 2);
    assert.equal(project.sources[0].dataset.rows[1].value, "3");
    assert.equal(project.activeSourceId, "source-1");
});

test("rejects unknown project formats and duplicate source IDs", () => {
    assert.throws(() => hydrateProjectPayload({ format: "OTHER", version: 1, sources: [] }), /no es un proyecto ORBE/i);
    assert.throws(() => hydrateProjectPayload({
        format: "ORBE_PROJECT", version: 1,
        sources: [
            { id: "same", name: "one.csv", type: "csv", text: "a,b\n1,2" },
            { id: "same", name: "two.csv", type: "csv", text: "a,b\n1,2" }
        ]
    }), /duplicado/i);
});

test("rejects malformed image data URLs and unsafe experiment metadata", () => {
    assert.throws(() => hydrateProjectPayload({
        format: "ORBE_PROJECT", version: 1,
        sources: [{ id: "image-1", name: "image.svg", type: "image", dataUrl: "javascript:alert(1)" }]
    }), /datos de imagen válidos/i);
    const project = hydrateProjectPayload({
        format: "ORBE_PROJECT", version: 1, id: "safe-project",
        experimentSpec: { channels: null, transformations: "invalid" },
        sources: []
    });
    assert.equal(project.experimentSpec, null);
});

test("reads a project file only when its payload is a valid ORBE project", async () => {
    const payload = { format: "ORBE_PROJECT", version: 1, id: "file-project", name: "File", sources: [] };
    const file = { size: 10, text: async () => JSON.stringify(payload) };
    assert.equal((await readProjectFile(file)).id, "file-project");
    await assert.rejects(() => readProjectFile({ size: 10, text: async () => "{bad" }), /no se pudo leer/i);
});
