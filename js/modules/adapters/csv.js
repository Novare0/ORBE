function detectDelimiter(line) {
    const candidates = [",", ";", "\t"];
    let best = ",", highest = -1;
    for (const delimiter of candidates) {
        let count = 0, quoted = false;
        for (const char of line) {
            if (char === '"') quoted = !quoted;
            else if (char === delimiter && !quoted) count++;
        }
        if (count > highest) { highest = count; best = delimiter; }
    }
    return best;
}

export function parseCSV(text) {
    const clean = text.replace(/^\uFEFF/, "");
    const trimmed = clean.trim();
    const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
    const delimiter = detectDelimiter(firstLine);
    const rows = [];
    let row = [], cell = "", quoted = false;

    for (let i = 0; i < clean.length; i++) {
        const char = clean[i], next = clean[i + 1];
        if (char === '"' && quoted && next === '"') { cell += '"'; i++; }
        else if (char === '"') quoted = !quoted;
        else if (char === delimiter && !quoted) { row.push(cell); cell = ""; }
        else if ((char === "\n" || char === "\r") && !quoted) {
            if (char === "\r" && next === "\n") i++;
            row.push(cell); cell = "";
            if (row.some(value => value.trim() !== "")) rows.push(row);
            row = [];
        } else cell += char;
    }
    row.push(cell);
    if (row.some(value => value.trim() !== "")) rows.push(row);
    if (rows.length === 0) throw new Error("El archivo de datos está vacío.");
    if (rows.length === 1) throw new Error("El archivo solo contiene encabezados y ninguna fila de datos.");

    const headers = rows[0].map((header, index) => header.trim() || `Column_${index + 1}`);
    const data = rows.slice(1).map(values => {
        const record = {};
        headers.forEach((header, index) => record[header] = (values[index] ?? "").trim());
        return record;
    });
    return { headers, rows: data, delimiter };
}
export const adapter = {
    id: "csv",
    extensions: [".csv", ".tsv"],
    mediaTypes: ["text/csv", "text/tab-separated-values", "application/csv", "application/vnd.ms-excel"],
    parse: parseCSV
};