export function normalizeDataset(dataset) {
    if (!dataset || !Array.isArray(dataset.headers) || !Array.isArray(dataset.rows)) {
        throw new TypeError("El dataset debe incluir arrays de encabezados y registros.");
    }

    const headers = dataset.headers.map((header, index) => String(header ?? "").trim() || `Column_${index + 1}`);
    const rows = dataset.rows.map((row, index) => {
        if (!row || typeof row !== "object" || Array.isArray(row)) {
            throw new TypeError(`El registro ${index + 1} no tiene formato de objeto.`);
        }
        const normalized = { ...row };
        headers.forEach(header => {
            if (normalized[header] === null || normalized[header] === undefined) normalized[header] = "";
        });
        return normalized;
    });

    return { headers, rows, delimiter: dataset.delimiter ?? null };
}

export function previewRows(rows, limit = 100) {
    return rows.slice(0, limit);
}