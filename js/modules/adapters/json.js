export function parseJSON(text) {
    let data;
    try {
        data = JSON.parse(text.replace(/^\uFEFF/, ""));
    } catch (error) {
        throw new Error("El archivo JSON no es válido: " + error.message);
    }
    if (typeof data === "object" && data !== null && !Array.isArray(data)) {
        for (const key of Object.keys(data)) {
            if (Array.isArray(data[key]) && data[key].length > 0 && typeof data[key][0] === "object") {
                data = data[key];
                break;
            }
        }
    }
    if (Array.isArray(data) && data.length > 0 && typeof data[0] === "object" && data[0] !== null) {
        const headers = Object.keys(data[0]);
        const rows = data.map(item => {
            const record = {};
            headers.forEach(header => {
                record[header] = item[header] !== undefined && item[header] !== null ? String(item[header]).trim() : "";
            });
            return record;
        });
        return { headers, rows, delimiter: "json" };
    }
    throw new Error("El JSON no tiene una estructura tabular válida (debe ser un array de objetos).");
}
export const adapter = {
    id: "json",
    extensions: [".json"],
    mediaTypes: ["application/json"],
    parse: parseJSON
};