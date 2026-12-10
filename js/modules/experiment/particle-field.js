const DEFAULTS = Object.freeze({
    background: "#0B0A10",
    pointColor: "#BD93F9",
    mutedColor: "#716D79",
    minRadius: 1.6,
    maxRadius: 8
});

const viewStates = new WeakMap();

function getViewState(canvas) {
    if (!viewStates.has(canvas)) {
        viewStates.set(canvas, { zoom: 1, panX: 0, panY: 0, dragging: false, lastX: 0, lastY: 0, evaluation: null, options: {} });
        attachNavigation(canvas);
    }
    return viewStates.get(canvas);
}

function attachNavigation(canvas) {
    const view = viewStates.get(canvas);
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        view.dragging = true;
        view.lastX = event.clientX;
        view.lastY = event.clientY;
        canvas.setPointerCapture(event.pointerId);
        canvas.classList.add("is-panning");
    });
    canvas.addEventListener("pointermove", event => {
        if (!view.dragging) return;
        view.panX += event.clientX - view.lastX;
        view.panY += event.clientY - view.lastY;
        view.lastX = event.clientX;
        view.lastY = event.clientY;
        draw(canvas);
    });
    const stop = () => {
        view.dragging = false;
        canvas.classList.remove("is-panning");
    };
    canvas.addEventListener("pointerup", stop);
    canvas.addEventListener("pointercancel", stop);
    canvas.addEventListener("lostpointercapture", stop);
    canvas.addEventListener("wheel", event => {
        event.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const px = event.clientX - rect.left;
        const py = event.clientY - rect.top;
        const oldZoom = view.zoom;
        const factor = Math.exp(-event.deltaY * 0.0012);
        const nextZoom = Math.max(0.25, Math.min(12, oldZoom * factor));
        const ratio = nextZoom / oldZoom;
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        view.panX = px - centerX - (px - centerX - view.panX) * ratio;
        view.panY = py - centerY - (py - centerY - view.panY) * ratio;
        view.zoom = nextZoom;
        draw(canvas);
    }, { passive: false });
    if (typeof ResizeObserver !== "undefined") {
        const observer = new ResizeObserver(() => draw(canvas));
        observer.observe(canvas);
    }
    canvas.addEventListener("dblclick", () => {
        view.zoom = 1;
        view.panX = 0;
        view.panY = 0;
        draw(canvas);
    });
}

function draw(canvas) {
    const view = viewStates.get(canvas);
    if (!view) return;
    const { evaluation, options } = view;
    const context = canvas.getContext("2d");
    if (!context) return;
    const width = Math.max(1, Math.floor(canvas.clientWidth));
    const height = Math.max(1, Math.floor(canvas.clientHeight));
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const bg = context.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, options.background ?? DEFAULTS.background);
    bg.addColorStop(1, "#11101A");
    context.fillStyle = bg;
    context.fillRect(0, 0, width, height);

    const gridSize = 32 * view.zoom;
    const offsetX = ((view.panX % gridSize) + gridSize) % gridSize;
    const offsetY = ((view.panY % gridSize) + gridSize) % gridSize;
    context.save();
    context.strokeStyle = "rgba(139, 128, 166, 0.11)";
    context.lineWidth = 1;
    context.beginPath();
    for (let x = offsetX; x < width; x += gridSize) { context.moveTo(x, 0); context.lineTo(x, height); }
    for (let y = offsetY; y < height; y += gridSize) { context.moveTo(0, y); context.lineTo(width, y); }
    context.stroke();
    context.restore();

    const records = evaluation?.elements ?? [];
    if (!records.length) {
        context.fillStyle = "#A9A5B2";
        context.font = "11px 'IBM Plex Mono', monospace";
        context.textAlign = "center";
        context.fillText("NO MAPPED RECORDS", width / 2, height / 2);
        return;
    }

    const xValues = records.map(record => record.x).filter(Number.isFinite);
    const yValues = records.map(record => record.y).filter(Number.isFinite);
    const xMin = xValues.length ? Math.min(...xValues) : 0;
    const xMax = xValues.length ? Math.max(...xValues) : 1;
    const yMin = yValues.length ? Math.min(...yValues) : 0;
    const yMax = yValues.length ? Math.max(...yValues) : 1;
    const xSpan = xMax - xMin || 1;
    const ySpan = yMax - yMin || 1;
    const padding = Math.max(28, Math.min(width, height) * 0.07);
    const plotWidth = Math.max(1, width - padding * 2);
    const plotHeight = Math.max(1, height - padding * 2);
    const validSizes = records.map(record => record.size).filter(Number.isFinite);
    const sizeMin = validSizes.length ? Math.min(...validSizes) : 0;
    const sizeMax = validSizes.length ? Math.max(...validSizes) : 1;
    const sizeSpan = sizeMax - sizeMin || 1;
    const maxPoints = Math.max(1, Number(options.maxPoints) || 5000);
    const step = Math.max(1, Math.ceil(records.length / maxPoints));

    context.save();
    context.translate(view.panX, view.panY);
    context.translate(width / 2, height / 2);
    context.scale(view.zoom, view.zoom);
    context.translate(-width / 2, -height / 2);

    for (let i = 0; i < records.length; i += step) {
        const record = records[i];
        const xUnit = Number.isFinite(record.x) ? (record.x - xMin) / xSpan : i / Math.max(1, records.length - 1);
        const yUnit = Number.isFinite(record.y) ? (record.y - yMin) / ySpan : 0.5;
        const px = padding + xUnit * plotWidth;
        const py = height - padding - yUnit * plotHeight;
        const sizeUnit = Number.isFinite(record.size) ? (record.size - sizeMin) / sizeSpan : 0.35;
        const radius = DEFAULTS.minRadius + sizeUnit * (DEFAULTS.maxRadius - DEFAULTS.minRadius);
        const invalid = Object.values(record.status ?? {}).some(status => status === "invalid");
        const missing = Object.values(record.status ?? {}).some(status => status === "missing");
        const color = invalid || missing ? DEFAULTS.mutedColor : (typeof record.color === "string" ? record.color : DEFAULTS.pointColor);
        context.globalAlpha = invalid || missing ? 0.42 : 0.22;
        context.beginPath();
        context.arc(px, py, radius * 2.8, 0, Math.PI * 2);
        context.fillStyle = color;
        context.fill();
        context.globalAlpha = invalid || missing ? 0.7 : 0.96;
        context.beginPath();
        context.arc(px, py, radius, 0, Math.PI * 2);
        context.fillStyle = color;
        context.fill();
        context.globalAlpha = 1;
    }
    context.restore();
}

export function renderParticleField(canvas, evaluation, options = {}) {
    if (!(canvas instanceof HTMLCanvasElement)) throw new TypeError("Particle Field requires a canvas element.");
    const view = getViewState(canvas);
    view.evaluation = evaluation;
    view.options = options;
    draw(canvas);
    const records = evaluation?.elements ?? [];
    const maxPoints = Math.max(1, Number(options.maxPoints) || 5000);
    return {
        rendered: Math.ceil(records.length / Math.max(1, Math.ceil(records.length / maxPoints))),
        width: Math.max(1, Math.floor(canvas.clientWidth)),
        height: Math.max(1, Math.floor(canvas.clientHeight)),
        zoom: view.zoom
    };
}

export function resetParticleFieldView(canvas) {
    const view = viewStates.get(canvas);
    if (!view) return;
    view.zoom = 1;
    view.panX = 0;
    view.panY = 0;
    draw(canvas);
}
