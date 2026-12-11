# ORBE — Visual Intelligence Space

> **Everything has a structure. Explore it.**

ORBE is a local-first visual environment designed to transform data into something you can explore, experiment with, and create.

It connects analytical understanding with visual exploration: import a source, inspect its structure, discover patterns, and use its variables as material for visual experiments.

**Discovery to Creation.**

---

## Core Modes

### 01 — Discovery

Understand the structure of your data.

- Import CSV, TSV, JSON, structured TXT, and images.
- Detect data types automatically.
- Explore descriptive statistics and distributions.
- Inspect individual columns and source records.
- Preview imported rows without modifying the original source.

### 02 — Experiment

**Data as Material.**

The current beta includes:

- Live Mapping from data columns to X, Y, particle size, and color.
- A Canvas 2D Particle Field.
- Deterministic jitter and reproducible experiment specifications.
- Category color legend and data-quality diagnostics.
- Pan, zoom, and reset-view controls.

The broader transformation editor and additional generators remain planned.

### 03 — Composition

Turn experimental results into intentional visual compositions.

*Planned. The Composition Studio is not implemented yet.*

---

## First-run experience

- An interactive guided tour starts automatically on first use.
- The tour highlights real interface controls and explains the Discovery-to-Experiment workflow.
- A guided sample-data action lets new users load the included dataset and continue the walkthrough.
- The tour can be replayed from the question-mark button.
- The tutorial respects reduced-motion preferences and adjusts its card placement to the available viewport.

## Project files and local storage

- ORBE autosaves the current project locally using IndexedDB, with a LocalStorage fallback.
- Export a portable .orbe.json project file.
- Import an exported ORBE project to restore sources, active mode, experiment settings, and workspace layout.
- Project import validates the file format and source records before replacing the current workspace.
- Project JSON format: ORBE_PROJECT, version 1.

Imported source data is processed locally in the browser. ORBE does not upload source files to a remote service.

## Supported inputs and validation

| Input | Current behavior |
|---|---|
| CSV / TSV | Delimiter detection, quoted fields, escaped quotes, multiline fields, duplicate-header handling |
| JSON | Arrays of objects or an object containing an array of records |
| Structured TXT | Key/value blocks separated by lines of dashes or equals signs |
| Images | Local image preview and project persistence |
| ORBE project | Validated .orbe.json import and export |

Current intake limits: 50 MB for text/tabular files, 20 MB for images, and 80 MB for project files. Project imports accept up to 100 sources. These limits protect the browser workspace; they are not performance guarantees for every device or dataset.

## Design Philosophy

ORBE follows an experimental editorial design language.

- Dark, high-contrast interface.
- Geometric layouts and sharp visual boundaries.
- Typography-driven hierarchy.
- Minimal interface elements with contextual controls.
- Visual exploration as the primary interaction.
- Responsive panel drawers and compact navigation on narrow screens.

## Technology

| Technology | Purpose |
|---|---|
| HTML5 | Application structure |
| CSS3 | Interface and design system |
| JavaScript ES Modules | Application logic |
| SVG | Discovery visualizations |
| Canvas 2D | Particle Field rendering |
| IndexedDB / LocalStorage | Local persistence |
| Node.js built-in test runner | Module regression tests |

No frontend framework or build system is required.

## Architecture

~~~text
ORBE/
├── index.html
├── ORBE_MASTER_CONTEXT.md
├── css/
│   ├── tokens.css
│   ├── typography.css
│   ├── layout.css
│   └── components.css
├── js/
│   ├── app.js
│   └── modules/
│       ├── adapters/
│       ├── experiment/
│       ├── project-io.js
│       ├── projects.js
│       ├── storage.js
│       ├── source-engine.js
│       ├── normalization.js
│       ├── analysis-engine.js
│       ├── analysis-view.js
│       ├── visualization.js
│       └── workspace.js
├── tests/
└── examples/
~~~

## Development status

**Current target: ORBE 0.4.0 — Stabilization**

| Area | Status |
|---|---|
| Discovery analysis | Implemented |
| Experiment Engine / Particle Field | Partial beta |
| Guided onboarding | Implemented; browser validation pending |
| Responsive workspace | Initial responsive implementation; device validation pending |
| CSV / TSV / JSON / TXT intake | Implemented with validation |
| Project JSON export | Implemented |
| Project JSON import | Implemented; regression tests added |
| Local persistence | Implemented with fallback handling |
| Automated module tests | Initial regression suite added |
| Composition Studio | Planned |

ORBE 0.4.0 is still under stabilization. Do not treat responsive behavior or browser-level integration as certified until the manual device checks and test suite have been run.

## Local development

Clone the repository:

~~~bash
git clone https://github.com/Novare0/ORBE.git
cd ORBE
~~~

Run a local server:

~~~bash
python -m http.server 8000
~~~

Open http://localhost:8000.

Run the current module tests with Node.js:

~~~bash
node --experimental-default-type=module --test tests/*.test.js js/modules/experiment/experiment-core.test.js
~~~

The application itself does not require Node.js to run; Node is only needed for the test suite. The same regression and syntax checks are configured in GitHub Actions at `.github/workflows/orbe-stabilization.yml`.

## Principles

- **Local-first:** User data stays on the user's device.
- **Modularity:** Each system has a clearly defined responsibility.
- **Reproducibility:** Experiments should produce consistent results.
- **Transparency:** Analysis should explain what it calculates.
- **Creative exploration:** Data can be a material for visual expression.
- **Honest status:** Planned and partially implemented features are never described as complete.

---

## NOVARE

ORBE is a project developed under **NOVARE**.

*Discovery to Creation.*
