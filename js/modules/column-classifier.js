const BOOLEAN_WORDS = new Set(["true", "false", "yes", "no", "si", "sí"]);
const DATE_PATTERN = /^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[t\s].*)?|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}(?:\s.*)?)$/i;
const TIME_PATTERN = /^(?:(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?|(?:0?[1-9]|1[0-2]):[0-5]\d\s?[ap]m)$/i;
const IDENTIFIER_HEADER = /(?:^|[\s_-])(?:id|uuid|identifier|identificador|code|codigo|código)(?:$|[\s_-])/i;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseNumericValue(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    const raw = String(value ?? "").trim();
    if (!raw) return null;
    const cleaned = raw.replace(/,/g, (match, offset, text) =>
        /^\d{3}$/.test(text.slice(offset + 1, offset + 4)) ? "" : "."
    ).replace(/\s/g, "");
    const number = Number(cleaned);
    return Number.isFinite(number) ? number : null;
}

export function parseBooleanValue(value) {
    const token = String(value ?? "").trim().toLocaleLowerCase();
    if (["true", "yes", "si", "sí", "1"].includes(token)) return true;
    if (["false", "no", "0"].includes(token)) return false;
    return null;
}

export function parseDateTimeValue(value) {
    const raw = String(value ?? "").trim();
    if (!raw) return null;

    const iso = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:?\d{2})?)?$/i);
    if (iso) {
        const [, yearText, monthText, dayText, hourText, minuteText, secondText, fractionText, zone] = iso;
        const year = Number(yearText), month = Number(monthText), day = Number(dayText);
        const hour = Number(hourText ?? 0), minute = Number(minuteText ?? 0), second = Number(secondText ?? 0);
        const milliseconds = Number(`0.${fractionText ?? "0"}`) * 1000;
        if (!isValidDate(year, month, day) || hour > 23 || minute > 59 || second > 59) return null;
        let timestamp = Date.UTC(year, month - 1, day, hour, minute, second, milliseconds);
        if (zone && zone.toUpperCase() !== "Z") {
            const offset = zone.match(/^([+-])(\d{2}):?(\d{2})$/);
            const hours = Number(offset[2]), minutes = Number(offset[3]);
            if (hours > 23 || minutes > 59) return null;
            const direction = offset[1] === "+" ? 1 : -1;
            timestamp -= direction * (hours * 60 + minutes) * 60000;
        }
        return { kind: hourText === undefined ? "date" : "datetime", timestamp, displayValue: raw };
    }

    const separated = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (separated) {
        const first = Number(separated[1]), second = Number(separated[2]), year = Number(separated[3]);
        if (first <= 12 && second <= 12 && first !== second) return null;
        const month = first > 12 ? second : first;
        const day = first > 12 ? first : second;
        if (!isValidDate(year, month, day)) return null;
        return { kind: "date", timestamp: Date.UTC(year, month - 1, day), displayValue: raw };
    }

    const time24 = raw.match(/^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d+))?)?$/);
    if (time24) {
        const hours = Number(time24[1]), minutes = Number(time24[2]), seconds = Number(time24[3] ?? 0);
        const milliseconds = Number(`0.${time24[4] ?? "0"}`) * 1000;
        return { kind: "time", timestamp: ((hours * 60 + minutes) * 60 + seconds) * 1000 + milliseconds, displayValue: raw };
    }

    const time12 = raw.match(/^(0?[1-9]|1[0-2]):([0-5]\d)\s?([ap])m$/i);
    if (time12) {
        const hour = Number(time12[1]) % 12 + (time12[3].toLowerCase() === "p" ? 12 : 0);
        return { kind: "time", timestamp: (hour * 60 + Number(time12[2])) * 60000, displayValue: raw };
    }
    return null;
}

export function classifyColumns(dataset) {
    return dataset.headers.map(name => classifyColumn(name, dataset.rows.map(row => row[name])));
}

function classifyColumn(name, columnValues) {
    const values = columnValues.filter(value => !isMissing(value));
    const normalizedValues = values.map(value => String(value).trim());
    const uniqueCount = new Set(normalizedValues).size;
    const uniqueRatio = values.length ? uniqueCount / values.length : 0;
    const numericCount = values.filter(value => parseNumericValue(value) !== null).length;
    const numericRatio = values.length ? numericCount / values.length : 0;
    const uuidRatio = ratio(normalizedValues, value => UUID_PATTERN.test(value));

    if (IDENTIFIER_HEADER.test(name)) {
        return classification(name, "identifier", 0.99, values.length, ["El encabezado indica un identificador."]);
    }
    if (values.length && uuidRatio >= 0.8) {
        return classification(name, "identifier", uuidRatio, values.length, ["La mayoría de los valores coincide con el patrón UUID."]);
    }

    const tokens = normalizedValues.map(value => value.toLocaleLowerCase());
    const booleanWordRatio = ratio(tokens, value => BOOLEAN_WORDS.has(value));
    const booleanValueRatio = ratio(tokens, value => BOOLEAN_WORDS.has(value) || value === "0" || value === "1");
    const binaryValues = uniqueCount === 2 && tokens.every(value => value === "0" || value === "1");
    const mixedBooleanEvidence = booleanWordRatio > 0 && booleanValueRatio >= 0.8;
    if (values.length && (booleanWordRatio >= 0.8 || binaryValues || mixedBooleanEvidence)) {
        const confidence = binaryValues ? Math.min(0.95, numericRatio) : Math.max(booleanWordRatio, booleanValueRatio);
        return classification(name, "boolean", confidence, values.length, ["Los valores coinciden con etiquetas booleanas."]);
    }

    const datetimeRatio = ratio(normalizedValues, isDateTimeValue);
    if (values.length && datetimeRatio >= 0.8) {
        return classification(name, "datetime", datetimeRatio, values.length, ["Los valores siguen patrones de fecha u hora reconocibles."]);
    }
    if (values.length && numericRatio >= 0.8) {
        return classification(name, "numeric", numericRatio, values.length, ["Al menos el 80% de los valores no ausentes es convertible a número."]);
    }

    const averageLength = normalizedValues.reduce((sum, value) => sum + value.length, 0) / (values.length || 1);
    if (values.length && averageLength >= 32 && uniqueRatio >= 0.5) {
        return classification(name, "text", Math.min(0.95, 0.65 + uniqueRatio * 0.25), values.length, ["Texto largo con diversidad alta de valores."]);
    }

    const confidence = values.length ? Math.max(0.5, 1 - uniqueRatio * 0.25) : 0.1;
    const evidence = values.length
        ? ["Los valores se agrupan como etiquetas y no cumplen señales más fuertes de otro tipo."]
        : ["No hay valores observados para clasificar."];
    return classification(name, "categorical", confidence, values.length, evidence);
}

function classification(name, type, confidence, count, evidence) {
    return { name, type, confidence: Number(confidence.toFixed(2)), count, evidence };
}

function isMissing(value) {
    return value === null || value === undefined || String(value).trim() === "";
}

function isDateTimeValue(value) {
    return (TIME_PATTERN.test(value) || DATE_PATTERN.test(value)) && parseDateTimeValue(value) !== null;
}

function isValidDate(year, month, day) {
    if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) return false;
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function ratio(values, predicate) {
    if (!values.length) return 0;
    return values.filter(predicate).length / values.length;
}