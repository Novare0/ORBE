export function normalizeDataset(dataset) {
    if (!dataset || !Array.isArray(dataset.headers) || !Array.isArray(dataset.rows)) {
        throw new TypeError("El dataset debe incluir arrays de encabezados y registros.");
    }
    if (dataset.headers.length === 0) throw new TypeError("El dataset no contiene encabezados.");
    if (dataset.headers.length > 1000) throw new RangeError("El dataset supera el límite de 1000 columnas.");
    if (dataset.rows.length > 1_000_000) throw new RangeError("El dataset supera el límite de 1,000,000 de registros.");

    const used = new Set();
    const headers = dataset.headers.map((header, index) => {
        const base = String(header ?? "").trim() || `Column_${index + 1}`;
        let name = base, suffix = 2;
        while (used.has(name.toLocaleLowerCase())) name = `${base}_${suffix++}`;
        used.add(name.toLocaleLowerCase());
        return name;
    });
    const rows = dataset.rows.map((row, index) => {
        if (!row || typeof row !== "object" || Array.isArray(row)) {
            throw new TypeError(`El registro ${index + 1} no tiene formato de objeto.`);
        }
        const normalized = Object.create(null);
        for (const [key, value] of Object.entries(row)) normalized[key] = value;
        headers.forEach(header => {
            if (normalized[header] === null || normalized[header] === undefined) normalized[header] = "";
        });
        return normalized;
    });

    return { headers, rows, delimiter: dataset.delimiter ?? null };
}

export function previewRows(rows, limit = 100) {
    if (!Array.isArray(rows)) throw new TypeError("Los registros deben ser un array.");
    const safeLimit = Number.isFinite(Number(limit)) ? Math.max(0, Math.floor(Number(limit))) : 100;
    return rows.slice(0, safeLimit);
}
