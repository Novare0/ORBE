const STORAGE_KEY = "orbe-guided-tour-v2";

export function initGuidedTutorial() {
    const root = document.querySelector("#guidedTour");
    if (!root) return { startIfNeeded() {}, start() {} };

    const spotlight = root.querySelector("#guidedTourSpotlight");
    const card = root.querySelector("#guidedTourCard");
    const title = root.querySelector("#guidedTourTitle");
    const description = root.querySelector("#guidedTourDescription");
    const kicker = root.querySelector("#guidedTourKicker");
    const stepLabel = root.querySelector("#guidedTourStep");
    const progress = root.querySelector("#guidedTourProgress");
    const backButton = root.querySelector("#guidedTourBack");
    const nextButton = root.querySelector("#guidedTourNext");
    const skipButton = root.querySelector("#guidedTourSkip");
    const demoButton = root.querySelector("#guidedTourDemo");
    const closeButton = root.querySelector("#guidedTourClose");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const isVisible = element => {
        if (!element || element.closest(".hidden")) return false;
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    };

    const steps = [
        {
            kicker: "WELCOME / 00",
            title: "Todo empieza con una idea.",
            description: "ORBE convierte archivos en material visual que puedes explorar. En menos de un minuto conocerás el espacio, sus herramientas y el flujo de trabajo. Tú decides cuándo avanzar.",
            target: null
        },
        {
            kicker: "01 / BRING YOUR MATERIAL",
            title: "Primero, trae algo que explorar.",
            description: "Importa un CSV, JSON, TXT estructurado o una imagen. También puedes arrastrar un archivo al área central. Si quieres aprender con un conjunto preparado, puedes cargar el ejemplo y continuar con él.",
            demoAction: true,
            target: () => {
                const actions = document.querySelector("#welcomeActions");
                return isVisible(actions) ? actions : document.querySelector("#openExplorerPanel");
            }
        },
        {
            kicker: "02 / EXPLORER",
            title: "Tu proyecto vive aquí.",
            description: "Explorer reúne las fuentes que importaste y el espacio de trabajo. Abre y cierra este panel cuando necesites recuperar una fuente; no modifica tus archivos originales.",
            target: "#openExplorerPanel"
        },
        {
            kicker: "03 / INSPECTOR",
            title: "Mira más de cerca.",
            description: "Inspector muestra información del conjunto de datos, el análisis de columnas y los detalles de los elementos que selecciones en una visualización.",
            target: "#openInspectorPanel"
        },
        {
            kicker: "04 / DISCOVERY",
            title: "Entiende antes de experimentar.",
            description: "Discovery resume filas y columnas, permite cambiar las variables del gráfico y revisar los registros que hay detrás de cada marca. Si todavía no importaste datos, esta guía te estará esperando aquí.",
            target: () => {
                const data = document.querySelector("#dataView");
                if (isVisible(data)) return document.querySelector(".visual-controls");
                const guide = document.querySelector(".welcome-guide");
                return isVisible(guide) ? guide : document.querySelector("#canvasArea");
            }
        },
        {
            kicker: "05 / WORKSPACE MODES",
            title: "Cambia de forma de pensar.",
            description: "Las pestañas inferiores cambian el espacio de trabajo. Discovery sirve para comprender; Experiment convierte variables en una composición visual. Composition llegará en una versión futura.",
            target: ".context-tabs"
        },
        {
            kicker: "06 / EXPERIMENT",
            title: "Ahora, convierte datos en materia.",
            description: "Experiment trabaja con el Particle Field. Asigna una variable a X y otra a Y; opcionalmente usa tamaño y color. Los controles actualizan la exploración sin alterar la fuente.",
            target: ".experiment-controls",
            onEnter: () => {
                const tab = document.querySelector('.context-tab[data-mode="experiment"]');
                if (tab && !tab.classList.contains("active")) tab.click();
            }
        },
        {
            kicker: "07 / PARTICLE FIELD",
            title: "Explora la forma que aparece.",
            description: "Genera el campo y navega por él: arrastra para moverte, usa la rueda o el gesto de pellizco para acercar y alejar, y vuelve a centrar cuando quieras.",
            target: ".experiment-canvas-panel"
        },
        {
            kicker: "08 / KEEP YOUR WORK",
            title: "Tu trabajo sigue siendo tuyo.",
            description: "ORBE guarda proyectos localmente en este dispositivo. Exporta un archivo de proyecto para conservar o trasladar tu trabajo; después puedes importarlo desde el botón IMPORT. La fuente original permanece intacta.",
            target: "#exportButton"
        },
        {
            kicker: "READY / YOUR TURN",
            title: "El espacio es tuyo.",
            description: "Ya conoces el recorrido: importar, interpretar, explorar y experimentar. Puedes volver a abrir esta guía desde “Replay guided tour”. Ahora, prueba con tus propios datos.",
            target: null
        }
    ];

    let currentStep = 0;
    let active = false;
    let resizeFrame = 0;
    let previousFocus = null;
    let waitingForDemo = false;

    function resolveTarget(step) {
        const target = typeof step.target === "function" ? step.target() : step.target;
        const element = typeof target === "string" ? document.querySelector(target) : target;
        return isVisible(element) ? element : null;
    }

    function updatePosition() {
        if (!active) return;
        const step = steps[currentStep];
        const target = resolveTarget(step);

        const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
        const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
        const margin = 12;
        card.style.width = Math.max(0, Math.min(390, viewportWidth - margin * 2)) + "px";
        card.style.maxHeight = Math.max(160, viewportHeight - margin * 2) + "px";
        card.style.transform = "none";
        if (!target) {
            root.classList.add("guided-tour-intro");
            spotlight.hidden = true;
            const cardRect = card.getBoundingClientRect();
            const left = Math.max(margin, (viewportWidth - cardRect.width) / 2);
            const top = Math.max(margin, (viewportHeight - cardRect.height) / 2);
            card.style.left = left + "px";
            card.style.top = top + "px";
            return;
        }

        root.classList.remove("guided-tour-intro");
        const rect = target.getBoundingClientRect();
        const padding = 7;
        const leftEdge = Math.max(4, Math.min(viewportWidth - 4, rect.left - padding));
        const topEdge = Math.max(4, Math.min(viewportHeight - 4, rect.top - padding));
        spotlight.hidden = false;
        spotlight.style.left = leftEdge + "px";
        spotlight.style.top = topEdge + "px";
        spotlight.style.width = Math.max(0, Math.min(viewportWidth - leftEdge - 4, rect.width + padding * 2)) + "px";
        spotlight.style.height = Math.max(0, Math.min(viewportHeight - topEdge - 4, rect.height + padding * 2)) + "px";

        card.style.transform = "none";
        const cardRect = card.getBoundingClientRect();
        const centeredLeft = rect.left + rect.width / 2 - cardRect.width / 2;
        const left = Math.max(margin, Math.min(viewportWidth - cardRect.width - margin, centeredLeft));
        const roomBelow = viewportHeight - rect.bottom;
        const below = roomBelow >= cardRect.height + 20;
        const preferredTop = below ? rect.bottom + 14 : rect.top - cardRect.height - 14;
        const top = Math.max(margin, Math.min(viewportHeight - cardRect.height - margin, preferredTop));
        card.style.left = left + "px";
        card.style.top = top + "px";
    }

    function schedulePosition() {
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(updatePosition);
    }

    function renderStep() {
        const step = steps[currentStep];
        if (step.onEnter) step.onEnter();

        kicker.textContent = step.kicker;
        title.textContent = step.title;
        description.textContent = step.description;
        const hasNoActiveDataset = document.querySelector("#dataView")?.classList.contains("hidden")
            && document.querySelector("#experimentView")?.classList.contains("hidden")
            && Boolean(document.querySelector("#loadSampleButton"));
        if (demoButton) {
            demoButton.hidden = !(step.demoAction && hasNoActiveDataset);
            demoButton.disabled = false;
            demoButton.textContent = "TRY THE SAMPLE DATA ↗";
        }
        stepLabel.textContent = "STEP " + String(currentStep + 1).padStart(2, "0") + " / " + String(steps.length).padStart(2, "0");
        progress.style.width = ((currentStep + 1) / steps.length * 100) + "%";
        backButton.disabled = currentStep === 0;
        nextButton.innerHTML = currentStep === steps.length - 1 ? "FINISH <span>✓</span>" : (currentStep === 0 ? "LET’S GO <span>→</span>" : "NEXT <span>→</span>");

        const target = resolveTarget(step);
        if (target) target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest", inline: "nearest" });
        requestAnimationFrame(() => {
            updatePosition();
            nextButton.focus({ preventScroll: true });
        });
    }

    function finish(outcome = "dismissed") {
        waitingForDemo = false;
        active = false;
        root.classList.add("hidden");
        root.setAttribute("aria-hidden", "true");
        document.body.classList.remove("guided-tour-active");
        try { localStorage.setItem(STORAGE_KEY, outcome); } catch {}
        if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
        previousFocus = null;
    }

    function start(force = false) {
        if (active) return;
        if (!force) {
            try {
                if (["complete", "dismissed"].includes(localStorage.getItem(STORAGE_KEY))) return;
            } catch {}
        }
        currentStep = 0;
        previousFocus = document.activeElement;
        active = true;
        root.classList.remove("hidden");
        root.setAttribute("aria-hidden", "false");
        document.body.classList.add("guided-tour-active");
        renderStep();
    }

    function next() {
        waitingForDemo = false;
        if (currentStep >= steps.length - 1) {
            finish("complete");
            return;
        }
        currentStep += 1;
        renderStep();
    }

    function previous() {
        waitingForDemo = false;
        if (currentStep <= 0) return;
        currentStep -= 1;
        renderStep();
    }

    nextButton.addEventListener("click", next);
    backButton.addEventListener("click", previous);
    demoButton?.addEventListener("click", () => {
        if (waitingForDemo) return;
        const sampleButton = document.querySelector("#loadSampleButton");
        if (!sampleButton) return;
        waitingForDemo = true;
        demoButton.disabled = true;
        demoButton.textContent = "LOADING SAMPLE…";
        sampleButton.click();
    });
    document.addEventListener("orbe:sources-imported", () => {
        if (!waitingForDemo) return;
        waitingForDemo = false;
        next();
    });
    document.addEventListener("orbe:source-import-failed", () => {
        waitingForDemo = false;
        if (demoButton) {
            demoButton.disabled = false;
            demoButton.textContent = "TRY AGAIN ↻";
        }
    });
    skipButton.addEventListener("click", () => finish("dismissed"));
    closeButton.addEventListener("click", () => finish("dismissed"));

    document.addEventListener("click", event => {
        if (event.target.closest("#openTutorialButton, #replayTutorialButton")) start(true);
    });
    document.addEventListener("keydown", event => {
        if (!active) return;
        if (event.key === "Escape") {
            event.preventDefault();
            finish();
        } else if (event.key === "ArrowRight" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
            event.preventDefault();
            next();
        } else if (event.key === "ArrowLeft" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
            event.preventDefault();
            previous();
        }
    });

    window.addEventListener("resize", schedulePosition);
    window.visualViewport?.addEventListener("resize", schedulePosition);
    window.visualViewport?.addEventListener("scroll", schedulePosition);
    document.addEventListener("scroll", schedulePosition, true);

    return {
        startIfNeeded() { start(false); },
        start() { start(true); }
    };
}
