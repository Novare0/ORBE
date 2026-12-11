const STORAGE_KEY = "orbe-workspace-layout";
const MIN_PANEL = 180;
const MIN_CANVAS = 260;

function readSavedLayout() {
    try {
        const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch {
        return {};
    }
}

export function initWorkspace({ explorer, inspector, handles, onChange }) {
    const saved = readSavedLayout();
    let widths = {
        explorer: clamp(saved.explorer ?? 245, 180, 420),
        inspector: clamp(saved.inspector ?? 275, 180, 420)
    };
    const hasExplicitPanelPreferences = saved.panelVisibilityConfigured === true;
    let visibility = {
        explorer: hasExplicitPanelPreferences ? saved.explorerVisible === true : false,
        inspector: hasExplicitPanelPreferences ? saved.inspectorVisible === true : false
    };

    function persist() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                ...widths,
                explorerVisible: visibility.explorer,
                inspectorVisible: visibility.inspector,
                panelVisibilityConfigured: true
            }));
        } catch (error) {
            console.warn("No se pudo guardar la distribución del workspace:", error);
        }
    }
    function apply() {
        if (explorer) explorer.style.width = `${widths.explorer}px`;
        if (inspector) inspector.style.width = `${widths.inspector}px`;
        explorer?.classList.toggle("hidden", !visibility.explorer);
        inspector?.classList.toggle("hidden", !visibility.inspector);
        handles?.[0]?.classList.toggle("hidden", !visibility.explorer);
        handles?.[1]?.classList.toggle("hidden", !visibility.inspector);
        onChange?.(widths, visibility);
        persist();
    }
    function startResize(event, side, handle) {
        if (event.button !== 0) return;
        event.preventDefault();
        handle.classList.add("dragging");
        const startX = event.clientX;
        const initial = widths[side];
        const direction = side === "explorer" ? 1 : -1;
        function move(moveEvent) {
            const available = document.querySelector(".workspace")?.clientWidth ?? MIN_CANVAS;
            const otherSide = side === "explorer" ? "inspector" : "explorer";
            const max = Math.min(480, available - MIN_CANVAS - (visibility[otherSide] ? widths[otherSide] : 0));
            widths[side] = clamp(initial + (moveEvent.clientX - startX) * direction, MIN_PANEL, Math.max(MIN_PANEL, max));
            apply();
        }
        function stop() {
            handle.classList.remove("dragging");
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", stop);
            window.removeEventListener("pointercancel", stop);
        }
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", stop, { once: true });
        window.addEventListener("pointercancel", stop, { once: true });
    }
    handles.forEach(handle => handle.addEventListener("pointerdown", event => startResize(event, handle.dataset.resize, handle)));
    handles.forEach(handle => handle.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const side = handle.dataset.resize;
        const delta = (event.key === "ArrowRight" ? 10 : -10) * (side === "explorer" ? 1 : -1);
        widths[side] = clamp(widths[side] + delta, MIN_PANEL, 480);
        apply();
    }));

    return {
        apply,
        toggle(id) {
            const side = id === "explorerPanel" ? "explorer" : "inspector";
            visibility[side] = !visibility[side]; apply();
        },
        show(id, value) {
            const side = id === "explorerPanel" ? "explorer" : "inspector";
            visibility[side] = Boolean(value); apply();
        },
        reset() { widths = { explorer: 245, inspector: 275 }; visibility = { explorer: false, inspector: false }; apply(); },
        setLayout(layout) {
            if (!layout || typeof layout !== "object" || Array.isArray(layout)) return;
            widths = {
                explorer: clamp(layout.explorer ?? widths.explorer, 180, 420),
                inspector: clamp(layout.inspector ?? widths.inspector, 180, 420)
            };
            visibility = {
                explorer: layout.explorerVisible === true,
                inspector: layout.inspectorVisible === true
            };
            apply();
        },
        getLayout() { return { ...widths, explorerVisible: visibility.explorer, inspectorVisible: visibility.inspector }; }
    };
}
function clamp(value, min, max) {
    const numeric = Number(value);
    return Math.max(min, Math.min(max, Number.isFinite(numeric) ? numeric : min));
}
