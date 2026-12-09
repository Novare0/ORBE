import { classifyColumns } from "./column-classifier.js";
import { normalizeDataset } from "./normalization.js";
import { calculateColumnStatistics } from "./statistics.js";

export function analyzeDataset(dataset) {
    return analyzeNormalizedDataset(normalizeDataset(dataset));
}

export function analyzeNormalizedDataset(normalized) {
    const classifications = classifyColumns(normalized);
    const columns = classifications.map(column => {
        const values = normalized.rows.map(row => row[column.name]);
        const statistics = calculateColumnStatistics(column.type, values);
        return {
            ...column,
            count: statistics.count,
            missing: statistics.missing,
            invalid: statistics.invalid,
            unique: statistics.unique,
            min: statistics.minimum ?? null,
            max: statistics.maximum ?? null,
            sum: statistics.sum ?? null,
            mean: statistics.mean ?? null,
            statistics
        };
    });

    return {
        rowCount: normalized.rows.length,
        columnCount: normalized.headers.length,
        columns,
        numericColumns: columns.filter(column => column.type === "numeric").map(column => column.name),
        categoricalColumns: columns.filter(column => column.type === "categorical").map(column => column.name)
    };
}

