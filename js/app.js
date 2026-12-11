import { parseCSV, analyzeDataset, previewRows } from "./modules/csv.js";
import { createSourceFromFile } from "./modules/source-engine.js";
import { initWorkspace } from "./modules/workspace.js";
import { renderVisualization } from "./modules/visualization.js";
import { persistProject, restoreLatest } from "./modules/projects.js";
import { renderColumnAnalysis } from "./modules/analysis-view.js";
import { evaluateExperiment } from "./modules/experiment/experiment-engine.js";
import { renderParticleField, resetParticleFieldView } from "./modules/experiment/particle-field.js";
import { initGuidedTutorial } from "./modules/guided-tutorial.js";
import { readProjectFile } from "./modules/project-io.js";

const ORBE_VERSION = "0.4.0-beta.1";

function bootORBE() {

    const $ = selector => document.querySelector(selector);
    const state = {
        projectId: crypto.randomUUID(),
        projectName: "UNTITLED_001",
        activeMode: "discovery",
        zoom: 100,
        sources: [],
        activeSourceId: null,
        experimentResult: null,
        experimentSpec: null
    };

    const explorer = $("#explorerPanel");
    const inspector = $("#inspectorPanel");
    const handles = [...document.querySelectorAll(".resize-handle")];
    const workspace = initWorkspace({
        explorer, inspector, handles,
        onChange: (widths, visibility) => {
            $("#explorerWidthValue").textContent = `${Math.round(widths.explorer)} px`;
            $("#inspectorWidthValue").textContent = `${Math.round(widths.inspector)} px`;
        }
    });

    function setStatus(message) { const el = $("#systemStatus"); if (el) el.textContent = message; }

    let lastErrorReport = "";
    function reportError(context, error) {
        const errObj = error instanceof Error ? error : new Error(String(error));
        const timestamp = new Date().toISOString();
        const details = [
            `[ORBE ${ORBE_VERSION} DIAGNOSTIC] ${timestamp}`,
            `CONTEXT: ${context}`,
            `ERROR: ${errObj.name}: ${errObj.message}`,
            errObj.stack ? `STACK:\n${errObj.stack}` : ""
        ].filter(Boolean).join("\n");

        lastErrorReport = details;
        console.error(details);

        const statusBar = document.querySelector(".system-status");
        const statusText = $("#systemStatus");
        if (statusText) statusText.textContent = `ERROR · ${errObj.message} (CLICK TO VIEW)`;
        statusBar?.classList?.add("has-error");

        const drawer = $("#errorDrawer");
        const output = $("#errorOutput");
        if (output) output.value = details;
        drawer?.classList?.remove("hidden");
    }

    function clearErrorBanner() {
        const statusBar = document.querySelector(".system-status");
        statusBar?.classList?.remove("has-error");
        $("#errorDrawer")?.classList?.add("hidden");
    }

    window.addEventListener("error", event => {
        reportError("UNCAUGHT RUNTIME ERROR", event.error || event.message);
    });
    window.addEventListener("unhandledrejection", event => {
        reportError("UNHANDLED PROMISE REJECTION", event.reason);
    });

    function setProjectName(name) {
        state.projectName = name;
        $("#projectName").textContent = name;
        $("#explorerProjectName").textContent = name;
    }
    const initialWelcomeHTML = $("#welcomeContent")?.innerHTML ?? "";
    function showWelcome() {
        const welcome = $("#welcomeContent");
        if (welcome && initialWelcomeHTML && !welcome.querySelector("#importButton")) {
            welcome.innerHTML = initialWelcomeHTML;
            welcome.querySelector("#importButton")?.addEventListener("click", openFileDialog);
            welcome.querySelector("#newProjectButton")?.addEventListener("click", createNewProject);
        }
        welcome.classList?.remove("hidden");
        $("#dataView")?.classList?.add("hidden");
        $("#experimentView")?.classList?.add("hidden");
        $("#canvasBreadcrumb").textContent = "MAIN CANVAS";
        const activeSource = state.sources.find(source => source.id === state.activeSourceId);
        const workspaceState = $("#workspaceState");
        if (workspaceState) workspaceState.textContent = activeSource ? (activeSource.type === "image" ? "IMAGE LOADED" : "DATASET LOADED") : "EMPTY WORKSPACE";
    }
    function updateZoom() {
        $("#zoomValue").textContent = `${state.zoom}%`;
        $("#inspectorZoom").textContent = `${state.zoom}%`;
        $("#welcomeContent").style.transform = `scale(${state.zoom / 100})`;
    }
    function closePanel(id) {
        workspace.show(id, false);
        const toggle = document.querySelector(`[data-toggle="${id}"]`);
        if (toggle) {
            toggle.setAttribute("aria-expanded", "false");
            toggle.textContent = id === "explorerPanel" ? "EXPLORER +" : "INSPECTOR +";
        }
    }
    document.querySelectorAll(".panel-close").forEach(button => button.addEventListener("click", () => closePanel(button.dataset.panel)));


    $("#copyErrorButton")?.addEventListener("click", async () => {
        const output = $("#errorOutput");
        const textToCopy = output?.value || lastErrorReport;
        if (!textToCopy) return;
        try {
            await navigator.clipboard.writeText(textToCopy);
            const btn = $("#copyErrorButton");
            if (btn) {
                btn.textContent = "COPIED ✓";
                setTimeout(() => { btn.textContent = "COPY ERROR"; }, 1800);
            }
        } catch {
            output?.focus();
            output?.select();
            document.execCommand("copy");
        }
    });
    $("#closeErrorButton")?.addEventListener("click", clearErrorBanner);
    document.querySelector(".system-status")?.addEventListener("click", () => {
        if (lastErrorReport) $("#errorDrawer")?.classList?.remove("hidden");
    });

    document.querySelectorAll("[data-toggle]").forEach(button => button.addEventListener("click", () => {
        const panelId = button.dataset.toggle;
        const panel = document.getElementById(panelId);
        const willOpen = panel?.classList.contains("hidden");
        workspace.show(panelId, willOpen);
        button.setAttribute("aria-expanded", String(Boolean(willOpen)));
        button.textContent = willOpen
            ? (panelId === "explorerPanel" ? "EXPLORER −" : "INSPECTOR −")
            : (panelId === "explorerPanel" ? "EXPLORER +" : "INSPECTOR +");
    }));
    function syncPanelToggleButtons() {
        for (const [id, label] of [["explorerPanel", "EXPLORER"], ["inspectorPanel", "INSPECTOR"]]) {
            const panel = document.getElementById(id);
            const button = document.querySelector(`[data-toggle="${id}"]`);
            const isOpen = Boolean(panel && !panel.classList.contains("hidden"));
            if (button) {
                button.setAttribute("aria-expanded", String(isOpen));
                button.textContent = `${label} ${isOpen ? "−" : "+"}`;
            }
        }
    }
    $("#resetWorkspace").addEventListener("click", () => {
        workspace.reset(); syncPanelToggleButtons(); state.zoom = 100; updateZoom(); setStatus("WORKSPACE RESET");
    });

    $("#zoomIn").addEventListener("click", () => { state.zoom = Math.min(150, state.zoom + 10); updateZoom(); });
    $("#zoomOut").addEventListener("click", () => { state.zoom = Math.max(50, state.zoom - 10); updateZoom(); });
    $("#centerCanvas").addEventListener("click", () => { state.zoom = 100; updateZoom(); });

    document.querySelectorAll(".context-tab").forEach(button => button.addEventListener("click", () => {
        document.querySelectorAll(".context-tab").forEach(tab => tab?.classList?.remove("active"));
        button?.classList?.add("active");
        state.activeMode = button.dataset.mode;
        activateMode(state.activeMode);
        setStatus(state.activeMode === "composition" ? "COMPOSITION · COMING SOON" : `${state.activeMode.toUpperCase()} MODE`);
    }));

    function openFileDialog(event) {
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        const input = $("#fileInput");
        if (!input) {
            setStatus("ERROR · FILE INPUT NOT FOUND");
            return;
        }
        input.value = "";
        input.click();
    }

    $("#importButton")?.addEventListener("click", openFileDialog);

    async function loadSampleDataset() {
        try {
            setStatus("LOADING · ORBE SAMPLE DATA...");
            const response = await fetch("./examples/orbe-starter-dataset.csv");
            if (!response.ok) throw new Error("The sample dataset could not be loaded.");
            const sampleText = await response.text();
            const sampleFile = new File([sampleText], "orbe-starter-dataset.csv", { type: "text/csv" });
            const importedCount = await processImportedFiles([sampleFile]);
            if (!importedCount) throw new Error("The sample dataset could not be imported.");
            setStatus("EXAMPLE READY · EXPLORE THE DATASET");
        } catch (error) {
            reportError("LOADING SAMPLE DATASET", error);
            document.dispatchEvent(new CustomEvent("orbe:source-import-failed"));
        }
    }

    document.addEventListener("click", event => {
        if (event.target.closest("#loadSampleButton")) loadSampleDataset();
    });
    $("#addSource")?.addEventListener("click", openFileDialog);
    $("#sourceList")?.addEventListener("click", event => {
        if (event.target.closest(".file-item")) return;
        openFileDialog(event);
    });
    async function processImportedFiles(fileList) {
        const files = [...(fileList || [])];
        if (!files.length) return;
        let importedCount = 0;

        for (const file of files) {
            try {
                setStatus(`READING · ${file.name.toUpperCase()}...`);
                const source = await createSourceFromFile(file);
                if (!source) {
                    setStatus(`UNSUPPORTED FILE · ${file.name}`);
                    $("#inspectorNote").textContent = `Format not supported: ${file.name}`;
                    continue;
                }

                state.sources.push(source);
                importedCount += 1;
                addSource(source);
                if (source.type === "image") {
                    openImage(source);
                    setStatus(`IMAGE IMPORTED · ${file.name.toUpperCase()}`);
                } else {
                    openDataset(source);
                    clearErrorBanner();
                    setStatus(`${source.format.toUpperCase()} ANALYZED · ${source.analysis.rowCount} ROWS`);
                }
            } catch (error) {
                reportError(`IMPORTING FILE: ${file.name}`, error);
                const note = $("#inspectorNote");
                if (note) note.textContent = `Error: ${error.message}`;
            }
        }
        scheduleAutosave();
        if (importedCount > 0) {
            document.dispatchEvent(new CustomEvent("orbe:sources-imported", { detail: { count: importedCount } }));
        }
        return importedCount;
    }

    $("#fileInput")?.addEventListener("change", async event => {
        await processImportedFiles(event.target.files);
        event.target.value = "";
    });

    // Global & Workspace Drag and Drop
    const canvasContent = $("#canvasContent");
    const explorerPanel = $("#explorerPanel");
    let dragCounter = 0;

    function setDragVisual(active) {
        canvasContent.classList?.toggle("drag-active", active);
        explorerPanel.classList?.toggle("drag-active", active);
    }

    window.addEventListener("dragenter", event => {
        if (!event.dataTransfer?.types?.includes("Files")) return;
        event.preventDefault();
        dragCounter++;
        setDragVisual(true);
    });

    window.addEventListener("dragover", event => {
        if (!event.dataTransfer?.types?.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
    });

    window.addEventListener("dragleave", event => {
        if (!event.dataTransfer?.types?.includes("Files")) return;
        event.preventDefault();
        dragCounter = Math.max(0, dragCounter - 1);
        if (dragCounter === 0) setDragVisual(false);
    });

    window.addEventListener("drop", async event => {
        event.preventDefault();
        dragCounter = 0;
        setDragVisual(false);
        if (event.dataTransfer?.files?.length) {
            await processImportedFiles(event.dataTransfer.files);
        }
    });
    function addSource(source) {
        const list = $("#sourceList");
        if (!list) return;
        if (!list.classList.contains("source-list")) {
            list.classList.remove("empty-sources");
            list.classList.add("source-list");
            list.replaceChildren();
        }
        const item = document.createElement("button");
        item.className = "file-item";
        item.type = "button";
        item.dataset.sourceId = source.id;
        const icon = document.createElement("span");
        icon.className = "file-icon";
        icon.textContent = source.type === "csv" ? "▤" : "◈";
        const name = document.createElement("span");
        name.textContent = source.name;
        item.append(icon, name);
        item.addEventListener("click", () => {
            if (source.type === "csv") openDataset(source);
            else openImage(source);
        });
        list.append(item);
    }
    function openDataset(source) {
        state.activeSourceId = source.id;
        const wc = $("#welcomeContent"); if (wc) wc.classList.add("hidden");
        const dv = $("#dataView"); if (dv) dv.classList.remove("hidden");
        $("#canvasBreadcrumb").textContent = source.name.toUpperCase();
        $("#dataTitle").textContent = source.name;
        $("#dataDescription").textContent = `${source.analysis.rowCount.toLocaleString("es")} registros · ${source.analysis.columnCount} columnas`;
        const workspaceState = $("#workspaceState");
        if (workspaceState) workspaceState.textContent = "DATASET LOADED";
        renderStats(source.analysis);
        populateSelectors(source);
        populateAnalysisColumnSelector(source);
        renderTable(source.dataset);
        updateChart(source);
        $("#datasetProperties").innerHTML = `
            <div class="property-row"><span>Rows</span><span>${source.analysis.rowCount}</span></div>
            <div class="property-row"><span>Columns</span><span>${source.analysis.columnCount}</span></div>
            <div class="property-row"><span>Numeric</span><span>${source.analysis.numericColumns.length}</span></div>
            <div class="property-row"><span>Categorical</span><span>${source.analysis.categoricalColumns.length}</span></div>`;
        $("#inspectorNote").textContent = "Dataset analyzed.";
        document.querySelectorAll("#sourceList .file-item").forEach(item => item?.classList?.toggle("active", item.dataset.sourceId === source.id));
        if (state.activeMode === "experiment") activateMode("experiment");
    }
    function renderStats(analysis) {
        const cards = [
            ["ROWS", analysis.rowCount], ["COLUMNS", analysis.columnCount],
            ["NUMERIC FIELDS", analysis.numericColumns.length], ["CATEGORICAL FIELDS", analysis.categoricalColumns.length]
        ];
        $("#datasetStats").innerHTML = cards.map(([label, value]) => `<div class="stat-card"><span>${label}</span><strong>${value}</strong></div>`).join("");
    }
    function populateExperimentControls(source) {
        const fields = source.analysis.columns.filter(field => !["identifier", "text"].includes(field.type));
        const numericFields = fields.filter(field => ["numeric", "categorical"].includes(field.type));
        const categoricalFields = fields.filter(field => ["categorical", "boolean", "datetime"].includes(field.type));
        const fill = (selector, options, placeholder, preferred) => {
            const select = $(selector);
            select.replaceChildren();
            if (placeholder) select.add(new Option(placeholder, ""));
            for (const field of options) {
                const suffix = field.type === "numeric" ? "" : " · interpret as numeric";
                select.add(new Option(field.name + suffix, field.name));
            }
            if (preferred && [...select.options].some(option => option.value === preferred)) select.value = preferred;
        };
        const firstNumeric = numericFields[0]?.name ?? "";
        const secondNumeric = numericFields.find(field => field.name !== firstNumeric)?.name ?? firstNumeric;
        fill("#experimentX", numericFields, null, firstNumeric);
        fill("#experimentY", numericFields, null, secondNumeric);
        fill("#experimentSize", numericFields, "NONE · DEFAULT SIZE", "");
        fill("#experimentColor", categoricalFields, "NONE · SINGLE COLOR", categoricalFields[0]?.name ?? "");
        const canRun = numericFields.length > 0;
        $("#runExperiment").disabled = !canRun;
        $("#experimentDiagnostics").textContent = canRun
            ? "Numeric channels accept numeric fields or an explicit numeric interpretation of categorical fields. Identifier and long-text fields remain labels only."
            : "No eligible numeric or categorical fields were found in this source.";
    }

    function activateMode(mode) {
        const source = state.sources.find(item => item.id === state.activeSourceId);
        const welcome = $("#welcomeContent");
        const discovery = $("#dataView");
        const experiment = $("#experimentView");
        if (mode === "experiment") {
            welcome?.classList.add("hidden");
            discovery?.classList.add("hidden");
            experiment?.classList.remove("hidden");
            $("#canvasBreadcrumb").textContent = source ? `EXPERIMENT / ${source.name.toUpperCase()}` : "EXPERIMENT";
            if (source?.type === "csv") {
                populateExperimentControls(source);
                const savedSpec = state.experimentSpec?.sourceId === source.id ? state.experimentSpec : null;
                if (savedSpec) {
                    $("#experimentX").value = savedSpec.channels.x?.column ?? "";
                    $("#experimentY").value = savedSpec.channels.y?.column ?? "";
                    $("#experimentSize").value = savedSpec.channels.size?.column ?? "";
                    $("#experimentColor").value = savedSpec.channels.color?.column ?? "";
                    const jitterStep = savedSpec.transformations.find(step => step.type === "jitter" && step.params.field === "y");
                    $("#experimentJitter").value = jitterStep ? Number(jitterStep.params.amplitude) * 100 : 0;
                }
                runExperiment(source, savedSpec);
            } else {
                $("#experimentHeading").textContent = "LIVE MAPPING / NO SOURCE";
                $("#experimentCount").textContent = "0 PARTICLES";
                $("#experimentDiagnostics").textContent = "Import a CSV, JSON or structured TXT source to begin.";
                const canvas = $("#particleCanvas");
                if (canvas) renderParticleField(canvas, { elements: [] });
            }
            return;
        }
        experiment?.classList.add("hidden");
        if (mode === "discovery" && source?.type === "csv") {
            welcome?.classList.add("hidden");
            discovery?.classList.remove("hidden");
            $("#canvasBreadcrumb").textContent = source.name.toUpperCase();
        } else if (mode === "discovery") {
            discovery?.classList.add("hidden");
            welcome?.classList.remove("hidden");
            $("#canvasBreadcrumb").textContent = "MAIN CANVAS";
        }
    }

    function renderExperimentColorLegend(result) {
        const container = $("#experimentColorLegend");
        const sourceLabel = $("#experimentColorGuideSource");
        if (!container || !sourceLabel) return;

        const colorMeta = result?.channelsMeta?.color;
        const categories = colorMeta?.mode === "categorical" ? (colorMeta.categories ?? []) : [];
        sourceLabel.textContent = colorMeta?.column
            ? `COLOR / ${colorMeta.column.toUpperCase()}`
            : "COLOR / DEFAULT";

        const entries = categories.slice(0, 16);
        const categoryItems = entries.map(category => `
            <div class="experiment-color-legend-item">
                <span class="experiment-color-swatch" style="background:${escapeHTML(category.color)};color:${escapeHTML(category.color)}" aria-hidden="true"></span>
                <span class="experiment-color-legend-label">${escapeHTML(category.label)}</span>
                <span class="experiment-color-legend-count">${Number(category.count).toLocaleString("es")}</span>
            </div>`).join("");

        const hasUnmappedColor = !colorMeta || colorMeta.mode === "unmapped";
        const fallbackItem = hasUnmappedColor
            ? '<div class="experiment-color-legend-item"><span class="experiment-color-swatch" style="background:#BD93F9;color:#BD93F9" aria-hidden="true"></span><span class="experiment-color-legend-label">Default / unmapped</span></div>'
            : "";
        const hasProblemRecords = (result?.elements ?? []).some(record =>
            Object.values(record.status ?? {}).some(status => status === "missing" || status === "invalid")
        );
        const neutralItem = hasProblemRecords
            ? '<div class="experiment-color-legend-item"><span class="experiment-color-swatch" style="background:#716D79;color:#716D79" aria-hidden="true"></span><span class="experiment-color-legend-label">Missing / invalid data</span></div>'
            : "";

        const extraCount = Math.max(0, categories.length - entries.length);
        const extraNote = extraCount
            ? `<span class="experiment-legend-empty">${extraCount.toLocaleString("es")} more categories not listed here.</span>`
            : "";
        container.innerHTML = categoryItems + fallbackItem + neutralItem + extraNote;
        if (!container.innerHTML) {
            container.innerHTML = '<span class="experiment-legend-empty">No category colors are currently mapped.</span>';
        }
    }

    function runExperiment(source = state.sources.find(item => item.id === state.activeSourceId), specOverride = null) {
        if (!source || source.type !== "csv") return;
        const xColumn = $("#experimentX").value;
        const yColumn = $("#experimentY").value;
        const sizeColumn = $("#experimentSize").value;
        const colorColumn = $("#experimentColor").value;
        if (!xColumn || !yColumn) {
            $("#experimentDiagnostics").textContent = "Choose valid X and Y fields before generating the field.";
            return;
        }
        const field = name => source.analysis.columns.find(column => column.name === name);
        const numericChannel = (column, range) => {
            if (!column) return null;
            const meta = field(column);
            return {
                column,
                ...(meta?.type === "numeric" ? {} : { interpretation: "numeric" }),
                scale: "linear",
                range
            };
        };
        const jitter = Math.max(0, Math.min(20, Number($("#experimentJitter").value) || 0));
        const spec = specOverride ?? {
            name: "PARTICLE_FIELD",
            seed: 42,
            channels: {
                x: numericChannel(xColumn, [0, 1]),
                y: numericChannel(yColumn, [0, 1]),
                size: numericChannel(sizeColumn, [2, 7]),
                color: colorColumn ? { column: colorColumn, scale: "categorical" } : null
            },
            transformations: jitter > 0 ? [{ type: "jitter", params: { field: "y", amplitude: jitter / 100 } }] : [],
            renderLimits: { maxElements: 5000, maxCategories: 64 }
        };
        try {
            const result = evaluateExperiment(source, spec);
            state.experimentResult = result;
            state.experimentSpec = result.spec;
            const canvas = $("#particleCanvas");
            const rendered = renderParticleField(canvas, result);
            renderExperimentColorLegend(result);
            $("#experimentHeading").textContent = `LIVE MAPPING / ${xColumn.toUpperCase()} × ${yColumn.toUpperCase()}`;
            $("#experimentCount").textContent = `${rendered.rendered.toLocaleString("es")} / ${result.evaluatedCount.toLocaleString("es")} PARTICLES`;
            const notes = [];
            if (result.missingCount) notes.push(`${result.missingCount.toLocaleString("es")} ROWS WITH MISSING VALUES`);
            if (result.invalidCount) notes.push(`${result.invalidCount.toLocaleString("es")} ROWS WITH INVALID VALUES`);
            if (result.truncated) notes.push(`RENDER LIMIT: ${result.renderedCount.toLocaleString("es")} OF ${result.evaluatedCount.toLocaleString("es")}`);

            const channelLabels = { x: "X", y: "Y", size: "SIZE", color: "COLOR" };
            for (const [channel, detail] of Object.entries(result.channelDiagnostics ?? {})) {
                if (!detail.column) continue;
                const issues = [];
                if (detail.invalid) issues.push(`${detail.invalid.toLocaleString("es")} INVALID`);
                if (detail.missing) issues.push(`${detail.missing.toLocaleString("es")} MISSING`);
                if (issues.length) notes.push(`${channelLabels[channel]} · ${detail.column}: ${issues.join(", ")}`);
            }
            for (const diagnostic of result.diagnostics) {
                notes.push(`${diagnostic.channel.toUpperCase()}: ${diagnostic.observedCount.toLocaleString("es")} DISTINCT CATEGORIES · HIGH-CARDINALITY THRESHOLD ${diagnostic.maxCategories} (NO MERGING)`);
            }
            $("#experimentDiagnostics").textContent = notes.length
                ? notes.join(" · ")
                : "All mapped records valid. Source data remains unchanged.";
            setStatus(`EXPERIMENT GENERATED · ${result.renderedCount} ELEMENTS`);
            scheduleAutosave();
        } catch (error) {
            reportError("RUNNING EXPERIMENT", error);
            $("#experimentDiagnostics").textContent = error.message;
        }
    }

    $("#runExperiment")?.addEventListener("click", () => runExperiment());
    $("#resetParticleView")?.addEventListener("click", () => {
        resetParticleFieldView($("#particleCanvas"));
        setStatus("PARTICLE FIELD VIEW CENTERED");
    });
    ["#experimentX", "#experimentY", "#experimentSize", "#experimentColor", "#experimentJitter"].forEach(selector => {
        $(selector)?.addEventListener("change", () => {
            if (state.experimentResult) runExperiment();
        });
    });

    function populateSelectors(source) {
        const valueSelect = $("#valueColumn"), categorySelect = $("#categoryColumn"), identifierSelect = $("#identifierColumn");
        valueSelect.innerHTML = ""; categorySelect.innerHTML = ""; identifierSelect.innerHTML = "";
        const numeric = source.analysis.numericColumns;
        const categories = source.analysis.categoricalColumns;
        (numeric.length ? numeric : source.dataset.headers).forEach(name => valueSelect.add(new Option(name, name)));
        (categories.length ? categories : source.dataset.headers.filter(name => name !== valueSelect.value)).forEach(name => categorySelect.add(new Option(name, name)));
        if (!categorySelect.options.length) categorySelect.add(new Option(source.dataset.headers[0], source.dataset.headers[0]));

        identifierSelect.add(new Option("Generated row ID (ORBE)", "__orbe_generated__"));
        source.dataset.headers.forEach(name => identifierSelect.add(new Option(name, name)));
        const detected = source.dataset.headers.find(name => /^(id|_id|uuid|identifier|identificador|codigo|código|code|record_id|row_id)$/i.test(name.trim()));
        identifierSelect.value = detected || "__orbe_generated__";
    }
    function populateAnalysisColumnSelector(source) {
        const select = $("#analysisColumnSelect");
        select.replaceChildren(...source.dataset.headers.map(header => new Option(header, header)));
        select.disabled = source.dataset.headers.length === 0;
        select.value = source.analysis.numericColumns[0] ?? source.dataset.headers[0] ?? "";
        renderSelectedColumnAnalysis(source);
    }
    function renderSelectedColumnAnalysis(source) {
        const column = source.analysis.columns.find(item => item.name === $("#analysisColumnSelect").value);
        renderColumnAnalysis($("#columnAnalysisView"), column, source.analysis.rowCount);
    }
    function clearColumnAnalysis() {
        const select = $("#analysisColumnSelect");
        select.replaceChildren(new Option("Select a tabular source", ""));
        select.disabled = true;
        renderColumnAnalysis($("#columnAnalysisView"), null, 0);
    }
    function renderTable(dataset) {
        const rows = previewRows(dataset.rows);
        const table = $("#dataTable");
        const identifierHeader = "ORBE ROW ID";
        table.innerHTML = `<thead><tr><th>${identifierHeader}</th>${dataset.headers.map(header => `<th>${escapeHTML(header)}</th>`).join("")}</tr></thead>
            <tbody>${rows.map((row, index) => `<tr><td>ROW-${String(index + 1).padStart(4, "0")}</td>${dataset.headers.map(header => `<td>${escapeHTML(row[header] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody>`;
        $("#tableCount").textContent = `SHOWING ${rows.length} / ${dataset.rows.length}`;
    }
    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
    }
    function updateChart(source) {
        const valueColumn = $("#valueColumn").value;
        const categoryColumn = $("#categoryColumn").value;
        const identifierColumn = $("#identifierColumn").value;
        const chartType = $("#chartType").value;
        if (!valueColumn || !categoryColumn) return;

        renderVisualization({
            dataset: source.dataset, valueColumn, categoryColumn, identifierColumn, type: chartType,
            container: $("#chartContainer"),
            onSelect: selection => {
                const identifiers = selection.records.slice(0, 8).map(record => `${escapeHTML(record.identifier)} · fila ${record.rowIndex + 1}`).join("<br>");
                const remaining = selection.recordCount - Math.min(selection.recordCount, 8);
                $("#selectionInfo").innerHTML = `<span>◈</span><p>${escapeHTML(selection.label)}</p><small><strong>${escapeHTML(selection.column)}</strong> · ${Number(selection.value).toLocaleString("es", { maximumFractionDigits: 2 })}</small><div class="selection-details"><span>${selection.recordCount} REGISTROS AGRUPADOS</span><small>${identifiers || "Sin identificadores disponibles"}${remaining > 0 ? `<br>+ ${remaining} más` : ""}</small></div>`;
                $("#inspectorNote").textContent = "Selection shows the source records behind this chart value.";
            }
        });

        const groups = new Map();
        source.dataset.rows.forEach(row => {
            const raw = String(row[valueColumn] ?? "").trim();
            const value = Number(raw.replace(/\s/g, "").replace(",", "."));
            if (!raw || !Number.isFinite(value)) return;
            const category = String(row[categoryColumn] ?? "").trim() || "(vacío)";
            groups.set(category, (groups.get(category) ?? 0) + value);
        });
        const entries = [...groups.entries()].sort((a, b) => b[1] - a[1]);
        const totalRecords = source.dataset.rows.length;
        const identifierLabel = identifierColumn === "__orbe_generated__" ? "ROW-0001, ROW-0002… (generados por ORBE)" : `la columna «${identifierColumn}»`;
        const safeCategory = escapeHTML(categoryColumn);
        const safeValue = escapeHTML(valueColumn);
        const aggregation = `Cada ${chartType === "bar" ? "barra" : "punto"} agrupa los registros que comparten «${safeCategory}» y muestra la suma de «${safeValue}». El eje X muestra las categorías; el eje Y muestra esa suma. No es un promedio.`;
        const orderNote = chartType === "line" ? " La línea conecta las categorías en el orden en que aparecen por primera vez en el CSV; no implica que sean fechas ni una tendencia temporal." : "";
        const top = entries[0];
        const low = entries[entries.length - 1];
        const summary = top ? ` Hay ${entries.length} categorías y ${totalRecords} filas en el archivo. La suma más alta es «${escapeHTML(top[0])}» (${Number(top[1]).toLocaleString("es", { maximumFractionDigits: 2 })}); la más baja es «${escapeHTML(low[0])}» (${Number(low[1]).toLocaleString("es", { maximumFractionDigits: 2 })}).` : " No se encontraron valores numéricos válidos.";
        $("#chartExplanation").innerHTML = `${aggregation}${orderNote}<br><br><span class="explanation-secondary">Unidad: el CSV no especifica una unidad, así que ORBE muestra el valor original sin asumir si son dólares, unidades u otra medida. Identificación de filas: ${escapeHTML(identifierLabel)}. Si una barra reúne varias filas, el Inspector muestra sus identificadores y números de fila.</span><br><br>${summary}${entries.length > 30 ? " Se visualizan las primeras 30 categorías según el orden del archivo." : ""}`;
        $("#chartHeading").textContent = `${valueColumn.toUpperCase()} BY ${categoryColumn.toUpperCase()}`;
        $("#selectionInfo").innerHTML = '<span>◇</span><p>No object selected.</p><small>Select a chart element to inspect the records behind it.</small>';
    }
    $("#chartType").addEventListener("change", () => {
        const source = state.sources.find(item => item.id === state.activeSourceId);
        if (source) updateChart(source);
    });
    $("#valueColumn").addEventListener("change", () => {
        const source = state.sources.find(item => item.id === state.activeSourceId);
        if (source) updateChart(source);
    });
    $("#categoryColumn").addEventListener("change", () => {
        const source = state.sources.find(item => item.id === state.activeSourceId);
        if (source) updateChart(source);
    });
    $("#identifierColumn").addEventListener("change", () => {
        const source = state.sources.find(item => item.id === state.activeSourceId);
        if (source) updateChart(source);
    });
    $("#analysisColumnSelect").addEventListener("change", () => {
        const source = state.sources.find(item => item.id === state.activeSourceId);
        if (source) renderSelectedColumnAnalysis(source);
    });
    $("#backToWelcome").addEventListener("click", showWelcome);
    function openImage(source) {
        state.activeSourceId = source.id;
        clearColumnAnalysis();
        $("#welcomeContent")?.classList?.remove("hidden");
        $("#dataView")?.classList?.add("hidden");
        $("#experimentView")?.classList?.add("hidden");
        $("#welcomeContent").innerHTML = `<div class="welcome-index"><span class="index-line"></span><span>IMAGE SOURCE</span></div><h1>${escapeHTML(source.name)}</h1><img src="${source.dataUrl}" alt="${escapeHTML(source.name)}" style="display:block;max-width:100%;max-height:55vh;margin-top:20px;object-fit:contain;border:1px solid var(--color-border)"><div class="welcome-actions"><button class="secondary-button" id="imageBackBtn">BACK TO WORKSPACE</button><button class="secondary-button" id="imageImportMoreBtn">IMPORT SOURCE</button></div>`;
        $("#imageBackBtn")?.addEventListener("click", showWelcome);
        $("#imageImportMoreBtn")?.addEventListener("click", openFileDialog);
        $("#canvasBreadcrumb").textContent = source.name.toUpperCase();
        $("#datasetProperties").innerHTML = `<div class="property-row"><span>Type</span><span>Image</span></div><div class="property-row"><span>Name</span><span>${escapeHTML(source.name)}</span></div>`;
        document.querySelectorAll("#sourceList .file-item").forEach(item => item?.classList?.toggle("active", item.dataset.sourceId === source.id));
    }

    function createNewProject() {
        state.sources = []; state.activeSourceId = null; state.experimentResult = null; state.experimentSpec = null;
        clearColumnAnalysis();
        state.projectId = crypto.randomUUID();
        setProjectName(`UNTITLED_${String(Date.now()).slice(-3)}`);
        const sourceList = $("#sourceList");
        if (sourceList) {
            sourceList.className = "empty-sources";
            sourceList.innerHTML = '<span class="empty-icon">◇</span><p>No sources imported.</p><span>Import an image or dataset to begin.</span>';
        }
        const dsProps = $("#datasetProperties");
        if (dsProps) dsProps.innerHTML = '<div class="property-row"><span>Status</span><span>Waiting</span></div>';
        const wsState = $("#workspaceState");
        if (wsState) wsState.textContent = "EMPTY WORKSPACE";
        const selInfo = $("#selectionInfo");
        if (selInfo) selInfo.innerHTML = '<span>◇</span><p>No object selected.</p><small>Select a chart element to inspect its value.</small>';
        showWelcome(); 
        setStatus("NEW PROJECT CREATED"); 
        scheduleAutosave();
    }
    $("#newProjectButton")?.addEventListener("click", createNewProject);

    let autosaveTimer;
    function scheduleAutosave() {
        clearTimeout(autosaveTimer);
        autosaveTimer = setTimeout(() => saveCurrentProject(true), 700);
    }
    async function saveCurrentProject(automatic = false) {
        try {
            await persistProject(state, workspace.getLayout());
            $("#saveStatus").textContent = "SAVED";
            setStatus(automatic ? "AUTOSAVED LOCALLY" : "PROJECT SAVED LOCALLY");
        } catch (error) {
            console.error(error);
            $("#saveStatus").textContent = "ERROR";
            setStatus("SAVE FAILED · STORAGE UNAVAILABLE");
        }
    }
    $("#saveProjectButton").addEventListener("click", () => saveCurrentProject(false));
    document.addEventListener("click", event => {
        if (event.target.closest("#importProjectButton, #importProjectTopButton")) $("#projectFileInput")?.click();
    });
    $("#projectFileInput")?.addEventListener("change", async event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        try {
            const imported = await readProjectFile(file);
            if (state.sources.length && !window.confirm("Importar este proyecto reemplazará el espacio de trabajo actual. ¿Continuar?")) return;
            mountProject(imported);
            await persistProject(state, workspace.getLayout());
            $("#saveStatus").textContent = "SAVED";
            setStatus("PROJECT IMPORTED · " + imported.name.toUpperCase());
        } catch (error) {
            reportError("IMPORTING ORBE PROJECT", error);
        }
    });
    $("#exportButton").addEventListener("click", () => {
        const payload = {
            format: "ORBE_PROJECT", version: 1,
            id: state.projectId, name: state.projectName, updatedAt: Date.now(),
            mode: state.activeMode, activeSourceId: state.activeSourceId,
            experimentSpec: state.experimentSpec,
            layout: workspace.getLayout(),
            sources: state.sources.map(source => ({
                id: source.id, name: source.name, type: source.type, format: source.format ?? null,
                text: source.text ?? null, dataUrl: source.dataUrl ?? null
            }))
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url; anchor.download = `${state.projectName}.orbe.json`; anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatus("PROJECT EXPORTED");
    });

    function mountProject(saved) {
        state.projectId = saved.id || crypto.randomUUID();
        setProjectName(saved.name || "IMPORTED_PROJECT");
        state.activeMode = ["discovery", "experiment", "composition"].includes(saved.mode) ? saved.mode : "discovery";
        const rawSpec = saved.experimentSpec;
        state.experimentSpec = rawSpec && typeof rawSpec === "object" && rawSpec.channels && typeof rawSpec.channels === "object" && Array.isArray(rawSpec.transformations)
            ? { ...rawSpec, transformations: rawSpec.transformations.filter(step => step && typeof step === "object").map(step => ({ ...step, params: step.params && typeof step.params === "object" ? step.params : {} })) }
            : null;
        state.experimentResult = null;
        const savedSources = Array.isArray(saved.sources) ? saved.sources : [];
        state.sources = savedSources.map(item => {
            if (item.type === "csv" && item.text) {
                const dataset = item.dataset ?? parseCSV(item.text);
                const analysis = item.analysis ?? analyzeDataset(dataset);
                const format = item.format ?? (dataset.delimiter === "json" ? "json" : dataset.delimiter === "txt" ? "txt" : "csv");
                return { ...item, format, dataset, analysis };
            }
            return item;
        });
        state.activeSourceId = saved.activeSourceId ?? null;

        const sourceList = $("#sourceList");
        if (sourceList) {
            sourceList.replaceChildren();
            sourceList.className = state.sources.length ? "source-list" : "empty-sources";
            if (!state.sources.length) {
                sourceList.innerHTML = '<span class="empty-icon">◇</span><p>No sources imported.</p><span>Import an image or dataset to begin.</span>';
            } else {
                state.sources.forEach(addSource);
            }
        }
        document.querySelectorAll(".context-tab").forEach(button => {
            button.classList.toggle("active", button.dataset.mode === state.activeMode);
        });
        if (saved.layout) {
            workspace.setLayout(saved.layout);
            syncPanelToggleButtons();
        }
        const active = state.sources.find(source => source.id === state.activeSourceId)
            ?? state.sources.find(source => source.type === "csv")
            ?? state.sources[0];
        state.activeSourceId = active?.id ?? null;
        if (active?.type === "csv") openDataset(active);
        else if (active?.type === "image" && active.dataUrl) openImage(active);
        else showWelcome();
        activateMode(state.activeMode);
        $("#saveStatus").textContent = "SAVED";
    }

    async function restoreProject() {
        try {
            const saved = await restoreLatest();
            if (saved) mountProject(saved);
        } catch (error) {
            console.warn("No se pudo restaurar el proyecto:", error);
            setStatus("RESTORE FAILED · CHECK LOCAL PROJECT");
        }
    }

    updateZoom();
    workspace.apply();
    syncPanelToggleButtons();
    const guidedTutorial = initGuidedTutorial();
    restoreProject().finally(() => {
        window.setTimeout(() => guidedTutorial.startIfNeeded(), 320);
    });
    setStatus("SYSTEM READY");
    console.log(`ORBE ${ORBE_VERSION} initialized.`);
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootORBE, { once: true });
} else {
    bootORBE();
}
