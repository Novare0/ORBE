import test from "node:test";
import assert from "node:assert/strict";
import { parseCSV } from "../js/modules/adapters/csv.js";

test("parses quoted delimiters, escaped quotes and multiline fields", () => {
    const parsed = parseCSV('name,note\nAda,"uses, commas"\nGrace,"said ""hello"""\nLin,"first line\nsecond line"');
    assert.deepEqual(parsed.headers, ["name", "note"]);
    assert.equal(parsed.rows[0].note, "uses, commas");
    assert.equal(parsed.rows[1].note, 'said "hello"');
    assert.equal(parsed.rows[2].note, "first line\nsecond line");
});

test("detects semicolon and tab delimiters", () => {
    assert.equal(parseCSV("name;score\nAda;10").delimiter, ";");
    assert.equal(parseCSV("name\tscore\nAda\t10").delimiter, "\t");
});

test("creates unique names for duplicate headers", () => {
    const parsed = parseCSV("name,name,NAME\nAda,Grace,Lin");
    assert.deepEqual(parsed.headers, ["name", "name_2", "NAME_3"]);
});

test("fills missing cells and rejects extra cells", () => {
    assert.equal(parseCSV("a,b\n1").rows[0].b, "");
    assert.throws(() => parseCSV("a,b\n1,2,3"), /fila 2 tiene 3 columnas/);
});

test("rejects unclosed or malformed quoted fields", () => {
    assert.throws(() => parseCSV('name,note\nAda,"unfinished'), /comilla sin cerrar/i);
    assert.throws(() => parseCSV('name,note\nAda,x"y'), /Comillas inesperadas/);
});

test("rejects empty files and header-only files", () => {
    assert.throws(() => parseCSV("  "), /vacío/i);
    assert.throws(() => parseCSV("name,score"), /solo contiene encabezados/i);
});

test("accepts whitespace before a quoted field", () => {
    const parsed = parseCSV('name,note\nAda,  "hello world"');
    assert.equal(parsed.rows[0].note, "hello world");
});

test("keeps delimiter detection stable across multiline quoted cells", () => {
    const parsed = parseCSV('name;note;score\nAda;"first line,\nsecond; line";10');
    assert.equal(parsed.delimiter, ";");
    assert.equal(parsed.rows[0].note, "first line,\nsecond; line");
    assert.equal(parsed.rows[0].score, "10");
});
