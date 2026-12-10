const DEFAULTS = Object.freeze({
    background: "#121116",
    pointColor: "#BD93F9",
    mutedColor: "#716D79",
    minRadius: 1.5,
    maxRadius: 7
});

export function renderParticleField(canvas, evaluation, options = {}) {
    if (!(canvas instanceof HTMLCanvasElement)) {
        throw new TypeError("Particle Field requires a canvas element.");
    }
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D is not available.");

    const width = Math.max(1, Math.floor(canvas.clientWidth));
    const height = Math.max(1, Math.floor(canvas.clientHeight));
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.fillStyle = options.background ?? DEFAULTS.background;
    context.fillRect(0, 0, width, height);

    const records = evaluation?.elements ?? [];
    if (!records.length) {
        context.fillStyle = "#A9A5B2";
        context.font = "11px 'IBM Plex Mono', monospace";
        context.textAlign = "center";
        context.fillText("NO MAPPED RECORDS", width / 2, height / 2);
        return { rendered: 0, width, height };
    }

    const xValues = records.map(record => record.x);
    const yValues = records.map(record => record.y);
    const finiteX = xValues.filter(Number.isFinite);
    const finiteY = yValues.filter(Number.isFinite);
    const xMin = finiteX.length ? Math.min(...finiteX) : 0;
    const xMax = finiteX.length ? Math.max(...finiteX) : 1;
    const yMin = finiteY.length ? Math.min(...finiteY) : 0;
    const yMax = finiteY.length ? Math.max(...finiteY) : 1;
    const xSpan = xMax - xMin || 1;
    const ySpan = yMax - yMin || 1;
    const padding = Math.max(22, Math.min(width, height) * 0.055);
    const plotWidth = Math.max(1, width - padding * 2);
    const plotHeight = Math.max(1, height - padding * 2);

    context.save();
    context.globalAlpha = 0.28;
    context.strokeStyle = "#393541";
    context.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
        const x = padding + (plotWidth * i) / 5;
        const y = padding + (plotHeight * i) / 5;
        context.beginPath(); context.moveTo(x, padding); context.lineTo(x, height - padding); context.stroke();
        context.beginPath(); context.moveTo(padding, y); context.lineTo(width - padding, y); context.stroke();
    }
    context.restore();

    const validSizes = records.map(record => record.size).filter(Number.isFinite);
    const sizeMin = validSizes.length ? Math.min(...validSizes) : 0;
    const sizeMax = validSizes.length ? Math.max(...validSizes) : 1;
    const sizeSpan = sizeMax - sizeMin || 1;
    const maxPoints = Math.max(1, Number(options.maxPoints) || 5000);
    const step = Math.max(1, Math.ceil(records.length / maxPoints));

    for (let i = 0; i < records.length; i += step) {
        const record = records[i];
        const hasX = Number.isFinite(record.x);
        const hasY = Number.isFinite(record.y);
        const xUnit = hasX ? (record.x - xMin) / xSpan : (i / Math.max(1, records.length - 1));
        const yUnit = hasY ? (record.y - yMin) / ySpan : 0.5;
        const px = padding + xUnit * plotWidth;
        const py = height - padding - yUnit * plotHeight;
        const sizeUnit = Number.isFinite(record.size) ? (record.size - sizeMin) / sizeSpan : 0.35;
        const radius = DEFAULTS.minRadius + sizeUnit * (DEFAULTS.maxRadius - DEFAULTS.minRadius);
        const isInvalid = Object.values(record.status ?? {}).some(status => status === "invalid");
        const isMissing = Object.values(record.status ?? {}).some(status => status === "missing");
        context.beginPath();
        context.arc(px, py, radius, 0, Math.PI * 2);
        context.fillStyle = isInvalid || isMissing
            ? DEFAULTS.mutedColor
            : (typeof record.color === "string" ? record.color : DEFAULTS.pointColor);
        context.globalAlpha = isInvalid || isMissing ? 0.38 : 0.88;
        context.fill();
    }
    context.globalAlpha = 1;

    return { rendered: Math.ceil(records.length / step), width, height };
}
