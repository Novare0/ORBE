function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stringifyCell(value) {
    if (value === null || value === undefined) return "";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value).trim();
}

export function parseJSON(text) {
    if (typeof text !== "string") throw new TypeError("El contenido JSON debe ser texto.");
    let data;
    try {
        data = JSON.parse(text.replace(/^\uFEFF/, ""));
    } catch (error) {
        throw new Error("El archivo JSON no es válido: " + error.message);
    }

    if (isRecord(data)) {
        const candidate = Object.values(data).find(value =>
            Array.isArray(value) && value.length > 0 && value.every(isRecord)
        );
        if (candidate) data = candidate;
    }

    if (!Array.isArray(data) || data.length === 0 || !data.every(isRecord)) {
        throw new Error("El JSON debe contener un array no vacío de objetos, o un objeto que incluya ese array.");
    }

    const headers = [];
    const seen = new Set();
    for (const item of data) {
        for (const key of Object.keys(item)) {
            if (!seen.has(key)) {
                seen.add(key);
                headers.push(key);
            }
        }
    }
    if (!headers.length) throw new Error("Los objetos JSON no contienen propiedades para analizar.");

    const rows = data.map(item => {
        const record = Object.create(null);
        for (const header of headers) record[header] = stringifyCell(item[header]);
        return record;
    });
    return { headers, rows, delimiter: "json" };
}

export const adapter = {
    id: "json",
    extensions: [".json"],
    mediaTypes: ["application/json"],
    parse: parseJSON
};
