export function parseStructuredTXT(text) {
    const clean = text.replace(/^\uFEFF/, "");
    const blocks = clean.split(/\r?\n\s*(?:-{3,}|={3,})\s*\r?\n/);
    const records = [];
    const keys = new Set();

    for (const block of blocks) {
        const record = {};
        for (const line of block.trim().split(/\r?\n/)) {
            const separator = line.indexOf(":");
            if (separator < 1) continue;
            const key = line.slice(0, separator).trim();
            const value = line.slice(separator + 1).trim();
            if (key && value) {
                record[key] = value;
                keys.add(key);
            }
        }
        if (Object.keys(record).length) records.push(record);
    }

    if (!records.length) throw new Error("El TXT no contiene bloques estructurados.");
    const headers = Array.from(keys);
    const rows = records.map(record => {
        const row = {};
        headers.forEach(header => row[header] = record[header] ?? "");
        return row;
    });
    return { headers, rows, delimiter: "txt" };
}
export const adapter = {
    id: "txt",
    extensions: [".txt"],
    mediaTypes: ["text/plain"],
    parse: parseStructuredTXT
};