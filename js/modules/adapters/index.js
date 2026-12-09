import { adapter as csvAdapter } from "./csv.js";
import { adapter as jsonAdapter } from "./json.js";
import { adapter as txtAdapter } from "./structured-txt.js";

const adapters = new Map();

export function registerFormatAdapter(adapter) {
    if (!adapter?.id || (typeof adapter.parse !== "function" && typeof adapter.parseFile !== "function")) {
        throw new TypeError("Un adaptador requiere un id y una función parse o parseFile.");
    }
    adapters.set(adapter.id, adapter);
}

export function getFormatAdapter(id) {
    return adapters.get(id) ?? null;
}

export function findFormatAdapter(file) {
    const name = String(file?.name ?? "").toLowerCase();
    const type = String(file?.type ?? "").toLowerCase().split(";")[0];
    const extensionMatch = [...adapters.values()].find(adapter =>
        adapter.extensions?.some(extension => name.endsWith(extension))
    );
    if (extensionMatch) return extensionMatch;
    return [...adapters.values()].find(adapter => adapter.mediaTypes?.includes(type))
        ?? (type.endsWith("+json") ? getFormatAdapter("json") : null);
}

registerFormatAdapter(csvAdapter);
registerFormatAdapter(jsonAdapter);
registerFormatAdapter(txtAdapter);