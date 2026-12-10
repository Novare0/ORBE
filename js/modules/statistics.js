import { parseBooleanValue, parseDateTimeValue, parseNumericValue } from "./column-classifier.js";

export function calculateColumnStatistics(type, values) {
    if (type === "numeric") return calculateNumericStatistics(values);
    if (type === "boolean") return calculateBooleanStatistics(values);
    if (type === "datetime") return calculateDateTimeStatistics(values);
    return calculateCategoricalStatistics(values);
}

export function calculateNumericStatistics(values) {
    const missing = values.filter(isMissing).length;
    const observed = values.filter(value => !isMissing(value));
    const numbers = observed.map(parseNumericValue).filter(value => value !== null).sort((a, b) => a - b);
    const invalid = observed.length - numbers.length;
    if (!numbers.length) {
        return { count: 0, missing, invalid, unique: 0, minimum: null, maximum: null, sum: null, mean: null, median: null, mode: [], range: null, variance: null, standardDeviation: null, q1: null, q2: null, q3: null, interquartileRange: null, varianceMethod: "population", quantileMethod: "linear interpolation at position (n - 1) * p" };
    }

    const frequencies = new Map();
    numbers.forEach(value => frequencies.set(value, (frequencies.get(value) ?? 0) + 1));
    const highestFrequency = [...frequencies.values()].reduce((maximum, count) => Math.max(maximum, count), 0);
    const sum = numbers.reduce((total, value) => total + value, 0);
    const mean = sum / numbers.length;
    const variance = numbers.reduce((total, value) => total + (value - mean) ** 2, 0) / numbers.length;
    const q1 = quantile(numbers, 0.25), median = quantile(numbers, 0.5), q3 = quantile(numbers, 0.75);
    return {
        count: numbers.length,
        missing,
        invalid,
        unique: frequencies.size,
        minimum: numbers[0],
        maximum: numbers[numbers.length - 1],
        sum,
        mean,
        median,
        mode: highestFrequency > 1 ? [...frequencies].filter(([, count]) => count === highestFrequency).map(([value]) => value) : [],
        modeFrequency: highestFrequency > 1 ? highestFrequency : null,
        range: numbers[numbers.length - 1] - numbers[0],
        variance,
        standardDeviation: Math.sqrt(variance),
        q1,
        q2: median,
        q3,
        interquartileRange: q3 - q1,
        varianceMethod: "population",
        quantileMethod: "linear interpolation at position (n - 1) * p"
    };
}

export function calculateCategoricalStatistics(values) {
    const missing = values.filter(isMissing).length;
    const observed = values.filter(value => !isMissing(value));
    const grouped = new Map();
    for (const rawValue of observed) {
        const raw = String(rawValue);
        const key = normalizeCategoryKey(raw);
        if (!grouped.has(key)) grouped.set(key, { value: raw.trim().replace(/\s+/g, " "), count: 0, variants: new Set() });
        const category = grouped.get(key);
        category.count++;
        category.variants.add(raw);
    }
    const frequencies = [...grouped.values()].map(category => ({
        value: category.value,
        count: category.count,
        percentage: observed.length ? category.count / observed.length * 100 : null,
        variants: [...category.variants]
    })).sort((left, right) => right.count - left.count);
    const sortedCounts = frequencies.map(category => category.count);
    const most = sortedCounts.length ? sortedCounts.reduce((maximum, count) => Math.max(maximum, count), 0) : null;
    const least = sortedCounts.length ? sortedCounts.reduce((minimum, count) => Math.min(minimum, count), Infinity) : null;
    return {
        count: observed.length,
        missing,
        invalid: 0,
        unique: frequencies.length,
        frequencies,
        mostFrequent: frequencies.filter(category => category.count === most),
        leastFrequent: frequencies.filter(category => category.count === least),
        normalization: "NFC, trim, collapse whitespace and case-fold; original spellings are retained in variants"
    };
}

export function calculateBooleanStatistics(values) {
    const missing = values.filter(isMissing).length;
    const observed = values.filter(value => !isMissing(value));
    let trueCount = 0, falseCount = 0;
    for (const value of observed) {
        const parsed = parseBooleanValue(value);
        if (parsed === true) trueCount++;
        else if (parsed === false) falseCount++;
    }
    const invalid = observed.length - trueCount - falseCount;
    const count = trueCount + falseCount;
    return {
        count,
        missing,
        invalid,
        unique: Number(trueCount > 0) + Number(falseCount > 0),
        trueCount,
        falseCount,
        truePercentage: count ? trueCount / count * 100 : null,
        falsePercentage: count ? falseCount / count * 100 : null
    };
}

export function calculateDateTimeStatistics(values) {
    const missing = values.filter(isMissing).length;
    const observed = values.filter(value => !isMissing(value));
    const parsed = observed.map(value => parseDateTimeValue(value)).filter(Boolean);
    const kinds = new Set(parsed.map(value => value.kind));
    const hasTime = kinds.has("time"), hasCalendarDate = kinds.has("date") || kinds.has("datetime");
    const compatible = !(hasTime && hasCalendarDate);
    const usable = compatible ? parsed : [];
    const invalid = observed.length - usable.length;
    if (!usable.length) {
        return { count: 0, missing, invalid, unique: 0, minimum: null, maximum: null, range: null, rangeUnit: null, periodUnit: null, periodDistribution: [] };
    }

    const ordered = [...usable].sort((a, b) => a.timestamp - b.timestamp);
    const first = ordered[0], last = ordered[ordered.length - 1];
    const timeOnly = hasTime;
    const periodUnit = timeOnly ? "hour" : "month";
    const periods = new Map();
    for (const entry of usable) {
        const date = new Date(entry.timestamp);
        const period = timeOnly ? String(date.getUTCHours()).padStart(2, "0") : date.toISOString().slice(0, 7);
        periods.set(period, (periods.get(period) ?? 0) + 1);
    }
    const periodDistribution = [...periods].map(([period, count]) => ({
        period,
        count,
        percentage: count / usable.length * 100
    }));
    return {
        count: usable.length,
        missing,
        invalid,
        unique: new Set(usable.map(value => value.timestamp)).size,
        minimum: first.displayValue,
        maximum: last.displayValue,
        range: timeOnly ? (last.timestamp - first.timestamp) / 60000 : (last.timestamp - first.timestamp) / 86400000,
        rangeUnit: timeOnly ? "minutes" : "days",
        periodUnit,
        periodDistribution
    };
}

function quantile(sortedValues, probability) {
    if (sortedValues.length === 1) return sortedValues[0];
    const position = (sortedValues.length - 1) * probability;
    const lower = Math.floor(position), upper = Math.ceil(position);
    if (lower === upper) return sortedValues[lower];
    const fraction = position - lower;
    return sortedValues[lower] + (sortedValues[upper] - sortedValues[lower]) * fraction;
}

export function normalizeCategoryKey(value) {
    return value.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

function isMissing(value) {
    return value === null || value === undefined || String(value).trim() === "";
}