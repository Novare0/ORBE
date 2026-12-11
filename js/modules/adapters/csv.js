function detectDelimiter(text) {
    const candidates = [",", ";", "\t"];
    const score = delimiter => {
        const counts = [];
        let quoted = false, count = 0;
        for (let i = 0; i < text.length && counts.length < 8; i++) {
            const char = text[i], next = text[i + 1];
            if (char === '"' && quoted && next === '"') { i++; continue; }
            if (char === '"') { quoted = !quoted; continue; }
            if (!quoted && char === delimiter) { count++; continue; }
            if (!quoted && (char === "\n" || char === "\r")) {
                if (count > 0) counts.push(count);
                count = 0;
                if (char === "\r" && next === "\n") i++;
            }
        }
        if (count > 0 && counts.length < 8) counts.push(count);
        if (!counts.length) return -1;
        const frequency = new Map();
        for (const value of counts) frequency.set(value, (frequency.get(value) ?? 0) + 1);
        const [mode, occurrences] = [...frequency.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
        return occurrences * 100 + mode;
    };
    return candidates.map(delimiter => ({ delimiter, score: score(delimiter) }))
        .sort((a, b) => b.score - a.score)[0].delimiter;
}

function uniqueHeaders(values) {
    const used = new Set();
    return values.map((value, index) => {
        const base = String(value ?? "").trim() || `Column_${index + 1}`;
        let name = base, suffix = 2;
        while (used.has(name.toLocaleLowerCase())) name = `${base}_${suffix++}`;
        used.add(name.toLocaleLowerCase());
        return name;
    });
}

export function parseCSV(input) {
    if (typeof input !== "string") throw new TypeError("El contenido CSV debe ser texto.");
    const clean = input.replace(/^\uFEFF/, "");
    if (!clean.trim()) throw new Error("El archivo está vacío.");
    const delimiter = detectDelimiter(clean);
    const records = [];
    let row = [], cell = "", quoted = false, afterQuote = false;

    for (let i = 0; i < clean.length; i++) {
        const char = clean[i], next = clean[i + 1];
        if (quoted) {
            if (char === '"' && next === '"') { cell += '"'; i++; }
            else if (char === '"') { quoted = false; afterQuote = true; }
            else cell += char;
            continue;
        }
        if (char === '"' && cell.trim() === "") { cell = ""; quoted = true; continue; }
        if (char === '"' && cell.length > 0) throw new Error(`Comillas inesperadas cerca del carácter ${i + 1}.`);
        if (afterQuote && char !== delimiter && char !== "\r" && char !== "\n" && !/\s/.test(char)) {
            throw new Error(`Hay contenido inesperado después de una comilla en el carácter ${i + 1}.`);
        }
        if (char === delimiter) {
            row.push(cell); cell = ""; afterQuote = false;
        } else if (char === "\n" || char === "\r") {
            if (char === "\r" && next === "\n") i++;
            row.push(cell);
            if (row.some(value => value.trim() !== "")) records.push(row);
            row = []; cell = ""; afterQuote = false;
        } else if (!afterQuote || !/\s/.test(char)) {
            cell += char;
        }
    }
    if (quoted) throw new Error("El CSV contiene una comilla sin cerrar.");
    row.push(cell);
    if (row.some(value => value.trim() !== "")) records.push(row);
    if (!records.length) throw new Error("El archivo no contiene registros.");
    if (records.length < 2) throw new Error("El archivo solo contiene encabezados y ninguna fila de datos.");

    const headers = uniqueHeaders(records[0]);
    const width = headers.length;
    const rows = records.slice(1).map((values, index) => {
        if (values.length > width) {
            throw new Error(`La fila ${index + 2} tiene ${values.length} columnas; se esperaban ${width}. Revisa los delimitadores o las comillas.`);
        }
        const record = Object.create(null);
        headers.forEach((header, column) => { record[header] = (values[column] ?? "").trim(); });
        return record;
    });
    return { headers, rows, delimiter };
}

export const adapter = {
    id: "csv",
    extensions: [".csv", ".tsv"],
    mediaTypes: ["text/csv", "text/tab-separated-values", "application/csv", "application/vnd.ms-excel"],
    parse: parseCSV
};
