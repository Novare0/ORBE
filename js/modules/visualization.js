const NS = "http://www.w3.org/2000/svg";
let selectedIndex = -1;

export function renderVisualization({ dataset, valueColumn, categoryColumn, identifierColumn, type, container, onSelect }) {
    const groups = new Map();

    dataset.rows.forEach((row, rowIndex) => {
        const rawValue = String(row[valueColumn] ?? "").trim();
        const cleanedVal = rawValue.replace(/,/g, (match, offset, str) => {
            return /^\d{3}$/.test(str.slice(offset+1, offset+4)) ? "" : ".";
        }).replace(/\s/g, "");
        const value = Number(cleanedVal);
        if (!rawValue || !Number.isFinite(value)) return;

        const category = String(row[categoryColumn] ?? "").trim() || `Registro ${rowIndex + 1}`;
        const identifier = identifierColumn && identifierColumn !== "__orbe_generated__"
            ? String(row[identifierColumn] ?? "").trim() || `ROW-${String(rowIndex + 1).padStart(4, "0")}`
            : `ROW-${String(rowIndex + 1).padStart(4, "0")}`;

        if (!groups.has(category)) groups.set(category, { label: category, value: 0, records: [] });
        const group = groups.get(category);
        group.value += value;
        group.records.push({ identifier, rowIndex, value });
    });

    const entries = [...groups.values()].slice(0, 30);
    container.replaceChildren();
    if (!entries.length) {
        container.textContent = "No hay valores numéricos válidos en la columna seleccionada.";
        return;
    }

    const width = 860, height = 330, pad = { left: 68, right: 22, top: 24, bottom: 76 };
    const plotW = width - pad.left - pad.right, plotH = height - pad.top - pad.bottom;
    const values = entries.map(entry => entry.value);
    const max = Math.max(0, ...values);
    const min = Math.min(0, ...values);
    const range = max - min || 1;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `${type === "line" ? "Gráfico de líneas" : "Gráfico de barras"}: suma de ${valueColumn} agrupada por ${categoryColumn}`);

    for (let tick = 0; tick <= 4; tick++) {
        const value = min + (range * tick / 4);
        const y = pad.top + plotH - (tick / 4) * plotH;
        svg.append(el("line", { x1: pad.left, x2: width - pad.right, y1: y, y2: y, class: "chart-grid" }));
        const label = el("text", { x: pad.left - 10, y: y + 4, "text-anchor": "end", class: "chart-label" });
        label.textContent = formatNumber(value);
        svg.append(label);
    }

    const zeroY = pad.top + plotH - ((0 - min) / range) * plotH;
    svg.append(el("line", { x1: pad.left, x2: width - pad.right, y1: zeroY, y2: zeroY, class: "chart-zero" }));

    if (type === "line") {
        const points = entries.map((entry, index) => ({
            x: pad.left + (entries.length === 1 ? plotW / 2 : index * plotW / (entries.length - 1)),
            y: pad.top + plotH - ((entry.value - min) / range) * plotH,
            ...entry, index
        }));
        svg.append(el("path", { d: points.map((point, index) => `${index ? "L" : "M"} ${point.x} ${point.y}`).join(" "), class: "chart-line" }));
        points.forEach(point => {
            const circle = el("circle", { cx: point.x, cy: point.y, r: 5, class: `chart-point ${selectedIndex === point.index ? "selected" : ""}` });
            circle.addEventListener("click", () => selectEntry({ ...point, column: valueColumn }, onSelect, () => renderVisualization({ dataset, valueColumn, categoryColumn, identifierColumn, type, container, onSelect })));
            svg.append(circle);
            appendCategoryLabel(svg, point.x, height - 30, point.label);
        });
    } else {
        const slot = plotW / entries.length;
        const barWidth = Math.max(3, Math.min(52, slot * .62));
        entries.forEach((entry, index) => {
            const barHeight = Math.max(1, Math.abs((entry.value / range) * plotH));
            const x = pad.left + index * slot + (slot - barWidth) / 2;
            const y = entry.value >= 0 ? zeroY - barHeight : zeroY;
            const rect = el("rect", { x, y, width: barWidth, height: barHeight, rx: 1, class: `chart-bar ${selectedIndex === index ? "selected" : ""}` });
            const title = el("title");
            title.textContent = `${entry.label}: ${formatNumber(entry.value)} (${entry.records.length} registros)`;
            rect.append(title);
            rect.addEventListener("click", () => selectEntry({ ...entry, index, column: valueColumn }, onSelect, () => renderVisualization({ dataset, valueColumn, categoryColumn, identifierColumn, type, container, onSelect })));
            svg.append(rect);
            if (entries.length <= 18 || index % 2 === 0) appendCategoryLabel(svg, x + barWidth / 2, height - 30, entry.label);
        });
    }

    const xTitle = el("text", { x: pad.left + plotW / 2, y: height - 5, "text-anchor": "middle", class: "chart-axis-title" });
    xTitle.textContent = categoryColumn;
    svg.append(xTitle);
    const yTitle = el("text", { x: 15, y: pad.top + plotH / 2, transform: `rotate(-90 15 ${pad.top + plotH / 2})`, "text-anchor": "middle", class: "chart-axis-title" });
    yTitle.textContent = `SUMA DE ${valueColumn}`;
    svg.append(yTitle);
    container.append(svg);
}

function selectEntry(entry, onSelect, rerender) {
    selectedIndex = entry.index;
    onSelect({
        label: entry.label,
        value: entry.value,
        column: entry.column,
        records: entry.records,
        recordCount: entry.records.length
    });
    rerender();
}

function appendCategoryLabel(svg, x, y, value) {
    const label = el("text", { x, y, "text-anchor": "middle", class: "chart-label" });
    label.textContent = shorten(value, 13);
    const title = el("title");
    title.textContent = value;
    label.append(title);
    svg.append(label);
}

function el(tag, attrs = {}) {
    const node = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
}
function formatNumber(value) { return new Intl.NumberFormat("es", { maximumFractionDigits: 2 }).format(value); }
function shorten(value, max) { return value.length > max ? `${value.slice(0, max - 1)}…` : value; }
