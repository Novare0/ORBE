export function renderColumnAnalysis(container, column, totalRecords) {
    container.replaceChildren();
    if (!column) {
        appendMessage(container, "Select a dataset column to inspect its analysis.");
        return;
    }

    const stats = column.statistics;
    const overview = appendSection(container, "OVERVIEW");
    appendMetric(overview, "TOTAL RECORDS", totalRecords, column.name, totalRecords, "All rows in the source dataset.");
    appendMetric(overview, "VALID VALUES", stats.count, column.name, stats.count, "Values accepted by this column's detected type.");
    appendMetric(overview, "MISSING VALUES", stats.missing, column.name, totalRecords, "Null, undefined, or blank cells.");
    appendMetric(overview, "INVALID VALUES", stats.invalid, column.name, totalRecords, "Non-empty cells that could not be used by this type's calculations.");
    appendMetric(overview, "UNIQUE VALUES", stats.unique, column.name, stats.count, "Distinct values after type-specific normalization.");

    const distribution = appendSection(container, "DISTRIBUTION");
    renderDistribution(distribution, column, stats);

    const statistics = appendSection(container, "STATISTICS");
    renderStatistics(statistics, column, stats, totalRecords);

    const dataType = appendSection(container, "DATA TYPE");
    appendMetric(dataType, "CLASSIFICATION", column.type.toUpperCase(), column.name, stats.count, "Heuristic classification; confidence is an evidence score, not a calibrated probability.");
    appendMetric(dataType, "CONFIDENCE", `${formatNumber(column.confidence * 100, 1)}%`, column.name, stats.count, "Confidence from header and observed-value signals.");
    (column.evidence ?? []).forEach(item => appendNote(dataType, item));
}

function renderDistribution(container, column, stats) {
    if (column.type === "numeric") {
        appendMetric(container, "MINIMUM", formatValue(stats.minimum), column.name, stats.count, "Smallest successfully parsed numeric value.");
        appendMetric(container, "Q1", formatValue(stats.q1), column.name, stats.count, stats.quantileMethod);
        appendMetric(container, "MEDIAN", formatValue(stats.median), column.name, stats.count, stats.quantileMethod);
        appendMetric(container, "Q3", formatValue(stats.q3), column.name, stats.count, stats.quantileMethod);
        appendMetric(container, "MAXIMUM", formatValue(stats.maximum), column.name, stats.count, "Largest successfully parsed numeric value.");
        return;
    }

    if (column.type === "categorical") {
        appendNote(container, `Frequency and percentage of ${stats.count} valid records. Categories are grouped by trimmed, case-folded text; original spellings are retained.`);
        const categories = stats.frequencies.slice(0, 12);
        categories.forEach(category => appendMetric(
            container,
            category.value || "(empty label)",
            `${category.count} · ${formatNumber(category.percentage, 2)}%`,
            column.name,
            stats.count,
            `Frequency among valid values. Observed spellings: ${formatVariants(category.variants)}`
        ));
        if (stats.frequencies.length > categories.length) {
            appendNote(container, `${stats.frequencies.length - categories.length} additional categories omitted from this view.`);
        }
        return;
    }

    if (column.type === "boolean") {
        appendMetric(container, "TRUE", `${stats.trueCount} · ${formatPercent(stats.truePercentage)}`, column.name, stats.count, "Count and share among valid boolean values.");
        appendMetric(container, "FALSE", `${stats.falseCount} · ${formatPercent(stats.falsePercentage)}`, column.name, stats.count, "Count and share among valid boolean values.");
        return;
    }

    if (column.type === "datetime") {
        appendNote(container, `Counts by ${stats.periodUnit ?? "period"}; calendar dates are grouped by UTC month, time-only values by hour.`);
        stats.periodDistribution.forEach(period => appendMetric(
            container,
            period.period,
            `${period.count} · ${formatNumber(period.percentage, 2)}%`,
            column.name,
            stats.count,
            `Frequency among valid temporal values, grouped by ${stats.periodUnit}.`
        ));
        return;
    }
    appendNote(container, "No distribution is defined for this column type.");
}

function renderStatistics(container, column, stats, totalRecords) {
    if (column.type === "numeric") {
        const metrics = [
            ["COUNT", stats.count, "Successfully parsed numeric observations."],
            ["MISSING", stats.missing, "Null, undefined, or blank cells; invalid non-empty cells are separate."],
            ["INVALID", stats.invalid, "Non-empty values that are not convertible to numbers."],
            ["UNIQUE", stats.unique, "Distinct parsed numeric values."],
            ["MINIMUM", stats.minimum, "Smallest valid observation."],
            ["MAXIMUM", stats.maximum, "Largest valid observation."],
            ["SUM", stats.sum, "Sum of valid numeric observations."],
            ["MEAN", stats.mean, "Sum divided by valid count."],
            ["MEDIAN", stats.median, stats.quantileMethod],
            ["MODE(S)", stats.mode, "All values tied at the highest frequency."],
            ["RANGE", stats.range, "Maximum minus minimum."],
            ["VARIANCE", stats.variance, "Population variance: squared deviations divided by n."],
            ["STANDARD DEVIATION", stats.standardDeviation, "Square root of population variance."],
            ["Q1", stats.q1, stats.quantileMethod],
            ["Q2", stats.q2, stats.quantileMethod],
            ["Q3", stats.q3, stats.quantileMethod],
            ["IQR", stats.interquartileRange, "Q3 minus Q1."]
        ];
        metrics.forEach(([label, value, method]) => appendMetric(container, label, formatValue(value), column.name, stats.count, method));
        return;
    }

    if (column.type === "categorical") {
        const most = stats.mostFrequent.map(category => category.value).join(", ") || "—";
        const least = stats.leastFrequent.map(category => category.value).join(", ") || "—";
        appendMetric(container, "CATEGORY COUNT", stats.unique, column.name, stats.count, "Number of normalized category groups.");
        appendMetric(container, "MOST FREQUENT", most, column.name, stats.count, "All categories tied for highest frequency.");
        appendMetric(container, "LEAST FREQUENT", least, column.name, stats.count, "All categories tied for lowest frequency.");
        return;
    }

    if (column.type === "datetime") {
        appendMetric(container, "VALID DATES", stats.count, column.name, totalRecords, "Values parsed using unambiguous date/time patterns.");
        appendMetric(container, "MINIMUM", formatValue(stats.minimum), column.name, stats.count, "Earliest valid value; timestamps normalized to UTC for comparison.");
        appendMetric(container, "MAXIMUM", formatValue(stats.maximum), column.name, stats.count, "Latest valid value; timestamps normalized to UTC for comparison.");
        appendMetric(container, `RANGE (${stats.rangeUnit ?? "unit"})`, formatValue(stats.range), column.name, stats.count, "Elapsed difference between maximum and minimum.");
        return;
    }

    appendNote(container, "Boolean counts and percentages are shown in Distribution.");
}

function appendSection(container, title) {
    const section = document.createElement("section");
    section.className = "analysis-block";
    const heading = document.createElement("h3");
    heading.textContent = title;
    section.append(heading);
    container.append(section);
    return section;
}

function appendMetric(container, label, value, columnName, recordCount, method) {
    const metric = document.createElement("div");
    metric.className = "analysis-metric";
    const heading = document.createElement("div");
    heading.className = "analysis-metric-heading";
    const name = document.createElement("span");
    name.textContent = label;
    const result = document.createElement("strong");
    result.textContent = formatValue(value);
    heading.append(name, result);
    const detail = document.createElement("small");
    detail.textContent = `Column: ${columnName} · Records used: ${recordCount} · Method: ${method}`;
    metric.append(heading, detail);
    container.append(metric);
}

function appendNote(container, text) {
    const note = document.createElement("p");
    note.className = "analysis-note";
    note.textContent = text;
    container.append(note);
}

function appendMessage(container, text) {
    const message = document.createElement("p");
    message.className = "analysis-empty";
    message.textContent = text;
    container.append(message);
}

function formatValue(value) {
    if (value === null || value === undefined || (typeof value === "number" && !Number.isFinite(value))) return "—";
    if (Array.isArray(value)) {
        if (!value.length) return "—";
        const shown = value.slice(0, 8).map(formatValue).join(", ");
        return value.length > 8 ? `${shown}, +${value.length - 8}` : shown;
    }
    if (typeof value === "number") return formatNumber(value, 6);
    return String(value);
}

function formatPercent(value) {
    return value === null ? "—" : `${formatNumber(value, 2)}%`;
}

function formatVariants(variants) {
    const shown = variants.slice(0, 4).join(" | ");
    return variants.length > 4 ? `${shown} | +${variants.length - 4} more` : shown;
}

function formatNumber(value, maximumFractionDigits = 4) {
    return new Intl.NumberFormat("en", { maximumFractionDigits }).format(value);
}