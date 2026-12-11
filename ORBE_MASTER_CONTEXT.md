# ORBE Master Context

## Maintenance Metadata

- Product: ORBE — Visual Intelligence Space
- Source version: `0.4.0-beta.1`, from `ORBE_VERSION` in `js/app.js` and the visible version indicators in `index.html`. This remains a beta build, not a certified 0.4.0 release.
- Last updated: 2026-12-11
- Current development phase: **ORBE 0.4.0 — Stabilization**. The work targets guided onboarding, responsive behavior, robust file intake, project JSON import, regression coverage, and error correction while preserving Discovery and Experiment behavior.
- Current code version: `0.4.0-beta.1`. No package manifest or build system is required. A Node.js built-in test suite has been added; tests must still be run locally and browser/device validation is pending.
- Detailed technical contracts: [js/modules/ARCHITECTURE.md](js/modules/ARCHITECTURE.md). Source code is authoritative where that document conflicts with implementation.

## Product Identity

**ORBE — Visual Intelligence Space**  
**Everything has a structure. Explore it.**  
**Discovery to Creation.**

ORBE is a local-first visual intelligence environment for importing information, understanding its structure, exploring patterns, transforming data, and composing visual outcomes. It is intended to connect analytical understanding with creative visual exploration, not become merely a spreadsheet, conventional dashboard, generic chart generator, or AI image generator.

## Product Modes

These are product concepts. The implementation status below describes what the source currently does, not what the labels promise.

- **DISCOVERY** — Understand information, inspect properties, calculate statistics, and identify patterns. The current build imports tabular sources, classifies columns, computes descriptive summaries, shows them in the Inspector, and draws basic charts.
- **EXPERIMENT** — Transform information, map data to visual properties, generate structures, and explore variants. **PARTIAL (0.4.0-beta.1).** Live Mapping controls and a Canvas 2D Particle Field are connected to the Experiment Engine. Structural/math transformations beyond the initial jitter control and broader generator library remain planned.
- **COMPOSITION** — Arrange visual elements and prepare outputs. **Planned.** Currently the tab only updates and persists the selected mode; it does not provide a Composition Studio.

## Verified Implementation

### Data Intake And Analysis

- The active Source Engine accepts images and tabular files. Tabular format routing is by extension or MIME type, with text-shape inference when no adapter matches. Text files are capped at 50 MB; images are capped at 20 MB.
- CSV/TSV, JSON, and structured TXT adapters emit the shared `{ headers, rows, delimiter }` shape. CSV/TSV parsing validates quoting and row width; JSON rows use the union of observed object keys. They parse values but do not calculate statistics.
- The adapter registry supports registration and a `parseFile(file)` hook for future binary adapters. This is an extension point, **not XLSX support**.
- Normalization validates headers/rows and dataset dimensions (maximum 1,000 columns and 1,000,000 rows), creates null-prototype row copies, supplies empty strings for null/undefined cells, and preserves present values. Source adapter data is not mutated by analysis.
- Column classification returns `type`, `confidence`, `count`, and `evidence`. Confidence is a heuristic evidence score, not a calibrated probability. Numeric conversion uses an 80% threshold. Numeric uniqueness alone does not make a column an identifier. Header/UUID signals, boolean labels, date/time patterns, and long-text heuristics are also used.
- The Analysis Engine preserves the compatibility summary fields `rowCount`, `columnCount`, `columns`, `numericColumns`, and `categoricalColumns`. Each column has a type-specific `statistics` object and legacy flat fields such as `count`, `missing`, `unique`, `min`, `max`, `sum`, and `mean`.

### Experiment Beta (0.4.0-beta.1)

- The Experiment core lives under `js/modules/experiment/`: versioned specs/state, deterministic mapping, transformations, evaluation, and a Canvas 2D Particle Field renderer.
- The beta workspace maps X, Y, optional size, and categorical color from an active tabular source. Categorical fields selected for spatial channels are explicitly interpreted as numeric; `identifier` and `text` remain label-only.
- Missing/invalid mappings are rendered in a neutral tone and reported; render limits and category-limit diagnostics are surfaced. Jitter is seed-stable and can be adjusted in the workspace.
- The active experiment spec is included in local project snapshots and exported/imported project JSON.
- This is an early beta: no multi-generator library, no full transformation editor, no per-point selection/hover inspector, and no automated browser/UI tests yet.

### Stabilization 0.4.0 — current development work

- **Guided tutorial:** 10-step first-run tour starts after local project restoration, can be replayed from the help control, supports keyboard navigation, reduced-motion preferences, viewport-aware card positioning, and distinct completed/dismissed states (storage key v2 ensures existing users receive the updated tour). The import step can load the bundled sample dataset and advances after a successful source import.
- **Responsive workspace:** compact mobile header/navigation, independent Explorer and Inspector drawers, mobile content and Experiment control layouts, and responsive tutorial card sizing. A mobile screenshot exposed an intro-card overflow caused by the entrance animation overriding the JS transform; the card is now explicitly sized and centered within the visual viewport, and the entrance animation no longer changes transform. Real device/browser validation is still required.
- **File intake:** text/tabular files are limited to 50 MB and images to 20 MB. CSV/TSV parsing handles quoted delimiters, escaped quotes, multiline fields, duplicate headers, missing cells, and rejects malformed quotes or extra cells. JSON parsing unions keys across records and serializes nested values as JSON text. Normalization enforces shape/dimension limits and uses null-prototype row objects.
- **Project import:** `js/modules/project-io.js` accepts `ORBE_PROJECT` version 1 files up to 80 MB with up to 100 sources. It validates source IDs, names, image data URLs, supported source types, and project metadata; tabular source analysis is rebuilt from its original text before mounting the imported project. Importing into a non-empty workspace asks for confirmation.
- **Persistence:** IndexedDB failures fall back to LocalStorage with clearer error handling. Workspace layout parsing is defensive and imported layouts are applied through the workspace API.
- **Regression tests:** Node built-in tests cover CSV, JSON, normalization, source intake, project import, and Experiment core. A GitHub Actions workflow now runs the regression suite and syntax checks. The current GitHub Actions run passed all 33 tests (33 passed, 0 failed) and all JavaScript syntax checks; browser/device validation remains outstanding. Browser-level and device-level checks remain pending.
## Current Statistics

- **Numeric:** valid count, missing, invalid, unique, minimum, maximum, sum, mean, median, mode, range, population variance, population standard deviation, Q1/Q2/Q3, and IQR. Missing/invalid values are excluded from numeric calculations and reported separately. If every value is unique, mode is empty. Tied repeated modes are retained. Undefined scalar statistics are `null` when there are no valid numbers.
- **Categorical:** valid count, missing, unique groups, frequency, percentage, most/least frequent groups, and observed spellings. Grouping applies NFC normalization, trim, whitespace collapse, and case folding; original spellings remain available in `variants`. Percentages use valid observed categories as the denominator.
- **Boolean:** true/false counts, missing, invalid, and percentages over valid true/false values. Recognized labels include true/false, yes/no, sí/si, and 1/0. Numeric 1/0 is classified as boolean only with sufficient evidence.
- **Temporal:** valid count, missing, invalid, unique, minimum, maximum, range, and period distribution. Supported patterns include ISO-like dates/timestamps, unambiguous day/month dates, and time-only values. Ambiguous dates such as `01/02/2024` are not parsed. Calendar timestamps are compared in UTC; calendar values group by month and time-only values by hour.
- **Quantile method:** linear interpolation at position `(n - 1) * p`. **Variance method:** population variance, dividing squared deviations by `n`; standard deviation is its square root.

### Interface, Visualization, And Persistence

- The existing workspace has Explorer, Canvas, Inspector, and Context Bar. The Inspector has a column selector and renders `OVERVIEW`, `DISTRIBUTION`, `STATISTICS`, and `DATA TYPE`; each metric includes the column, records used, and a method/context string.
- The SVG visualizer supports bar and line charts, aggregates numeric values by category, and shows up to 30 chart groups. The line chart connects categories in source order; it does not claim temporal meaning. The data preview shows up to 100 rows.
- The visualizer and `app.js` still perform chart aggregation separately from the Analysis Engine. This is existing behavior and technical debt, not a general relationship/statistical API.
- Project snapshots use IndexedDB (`orbe-local`, `projects`) with a LocalStorage fallback. The latest project is restored automatically. Workspace layout/visibility is stored separately in LocalStorage. Images are persisted as data URLs. The UI exports and imports `ORBE_PROJECT` version 1 JSON files. Project import validates up to 100 sources, enforces the 50 MB tabular and 20 MB image limits per source, rebuilds tabular analysis from source text, restores mode/experiment/layout metadata, and asks before replacing a non-empty workspace. Project files are capped at 80 MB.
- The UI currently declares `0.4.0-beta.1` and logs that version in diagnostics; do not call this a final 0.4.0 release until stabilization checks pass.

## Architecture And Data Flow

```text
index.html
  -> js/app.js
      -> source-engine.js
          -> adapters/index.js
              -> CSV / JSON / structured TXT adapter
          -> normalization.js
          -> analysis-engine.js
              -> column-classifier.js
              -> statistics.js
      -> analysis-view.js (Inspector)
      -> visualization.js (SVG Canvas)
      -> projects.js -> storage.js (IndexedDB / LocalStorage)
      -> workspace.js (panel layout and visibility)
```

### Module Responsibilities

- `index.html`: application markup, split stylesheet links, hidden file input, and ES Module entrypoint.
- `js/app.js`: UI event wiring, active project/source state, import orchestration, Canvas/Inspector refresh, export, and restore.
- `js/modules/source-engine.js`: reads files, chooses an adapter, builds image or tabular source objects, normalizes tabular data, and invokes analysis.
- `js/modules/adapters/`: format-specific parsers and registry. The current adapters are `csv.js`, `json.js`, and `structured-txt.js`.
- `js/modules/normalization.js`: common tabular shape validation, row copies, and preview slicing.
- `js/modules/column-classifier.js`: type heuristics and numeric, boolean, and temporal parsing helpers.
- `js/modules/analysis-engine.js`: coordinates normalization, classification, and per-column calculations; retains the public compatibility summary.
- `js/modules/statistics.js`: descriptive calculations by column type.
- `js/modules/analysis-view.js`: safe text-based rendering of column statistics in the Inspector.
- `js/modules/csv.js`: historical compatibility facade exporting `parseCSV`, `parseJSON`, `parseStructuredTXT`, `analyzeDataset`, and `previewRows`. Preserve these exports unless a migration includes compatibility handling.
- `js/modules/visualization.js`: native SVG bar/line chart rendering and chart selection details.
- `js/modules/projects.js`, `js/modules/project-io.js`, and `js/modules/storage.js`: project snapshots, validated JSON import, and IndexedDB/LocalStorage persistence.
- `js/modules/workspace.js`: panel resize, toggle, reset, and saved layout.
- `css/tokens.css`, `typography.css`, `layout.css`, `components.css`: active design tokens, typography, workspace layout, and components.
- `js/modules/ARCHITECTURE.md`: detailed pipeline contracts; it currently contains stale duplicated text noted below.

### Project Structure

```text
ORBE/
├── index.html
├── ORBE_MASTER_CONTEXT.md
├── css/
│   ├── tokens.css
│   ├── typography.css
│   ├── layout.css
│   ├── components.css
│   └── app.css                 # legacy; not loaded by index.html
├── js/
│   ├── app.js
│   ├── modules.js              # legacy; not loaded by index.html
│   └── modules/
│       ├── adapters/
│       ├── analysis-engine.js
│       ├── analysis-view.js
│       ├── column-classifier.js
│       ├── normalization.js
│       ├── statistics.js
│       ├── source-engine.js
│       ├── visualization.js
│       ├── workspace.js
│       ├── projects.js
│       ├── storage.js
│       ├── csv.js
│       └── ARCHITECTURE.md
├── tests/                      # Node built-in regression tests
├── examples/                   # bundled starter dataset
└── assets/                     # current image/icon directories are empty
```

The repository root also contains `ORBE-0.2.7-estabilizado.zip`. Its embedded HTML reports 0.2.7; it is a stale archive, not the current source baseline.

## Dependencies And Runtime

- The application uses native browser JavaScript ES Modules, DOM APIs, File/FileReader APIs, SVG, IndexedDB, LocalStorage, and Clipboard API when available. No framework, package manifest, or third-party JavaScript dependency is present.
- `index.html` requests Space Grotesk, Inter, and IBM Plex Mono from Google Fonts. Those fonts require network access; the CSS declares fallback families, so this is a presentation dependency rather than a data-processing service.
- No Canvas 2D context usage was found in the active code; current charts are SVG.
- A Node.js built-in test suite now covers CSV/JSON adapters, normalization, source validation, project import, and the Experiment core. No external test runner or package manifest is required. Browser automation and mobile-device coverage are not yet configured.

## Design System

Preserve the current experimental editorial interface and moderate neo-brutalism. Components are geometric and sharp, with minimal shadows, a dark workspace, and clear functional hierarchy. Do not redesign the workspace or replace its existing panel concepts.

- **Space Grotesk:** identity and headings.
- **Inter:** interface/body text.
- **IBM Plex Mono:** labels and technical data.

Current CSS tokens in `css/tokens.css`:

| Token | Value |
| --- | --- |
| Void | `#121116` |
| Surface | `#1B1921` |
| Elevated | `#282530` |
| Border | `#393541` |
| Border active | `#51495D` |
| Violet | `#BD93F9` |
| Violet hover | `#CBAAFF` |
| Violet muted | `#74618B` |
| Pink | `#FF79C6` |
| Cyan | `#8BE9FD` |
| Green | `#50FA7B` |
| Yellow | `#F1FA8C` |
| Main text | `#F3F0F7` |
| Secondary text | `#A9A5B2` |
| Muted text | `#716D79` |

Workspace concepts are Explorer (sources/projects), Canvas (welcome, dataset view, charts and preview), Inspector (selection, dataset/workspace properties and column analysis), and Context Bar (mode selection and system status).

## Status And Roadmap

| Area | Status | Notes |
| --- | --- | --- |
| Workspace, panels, layout controls | IMPLEMENTED | Current Explorer/Canvas/Inspector shell. |
| CSV, JSON, structured TXT intake | IMPLEMENTED | Native adapters and extensible registry. |
| Image intake and local persistence | IMPLEMENTED | Data URL-backed source. |
| Column type heuristics and evidence | IMPLEMENTED | Confidence is heuristic; no manual override UI. |
| Descriptive statistics | IMPLEMENTED | Numeric, categorical, boolean, and temporal summaries. |
| Basic SVG bar/line charts | IMPLEMENTED | Aggregation remains in visualization/presentation code. |
| IndexedDB and LocalStorage persistence | IMPLEMENTED | Latest local project restore; fallback handling and workspace layout restore. |
| Experiment Engine / Live Mapping | PARTIAL | Core evaluator and initial Particle Field beta workspace; see beta limitations. |
| Composition Studio | PLANNED | No composition authoring workflow currently. |
| Data quality / outlier inspection | PLANNED | No duplicate, IQR outlier, or format-quality engine. |
| Relationship analysis | PLANNED | No Pearson, association, category comparison, or temporal trend engine. |
| XLSX adapter | PLANNED | Registry supports future `parseFile(file)` adapters; no XLSX parser exists. |
| Image Lab / Text Lab | PLANNED | No such analysis modules currently. |

Provisional roadmap; planned items are not promises or implemented features:

- **0.3.x:** complete Discovery and analytical foundations.
- **0.4.0:** Stabilize the guided tutorial, responsive workspace, file intake, project JSON import/export, persistence, and regression tests. Experiment remains a partial beta.
- **0.5.0:** expanded visual and media analysis.
- **0.6.0:** advanced experimentation.
- **0.7.0:** relationship exploration.
- **0.8.0:** Composition Studio.
- **0.9.0:** export improvements and stabilization.
- **1.0.0:** complete product release.

The roadmap is provisional and may change through explicit product decisions.

## Limitations And Technical Debt

- `js/modules/ARCHITECTURE.md` has duplicate compatibility text and retains a 0.3.0 statement that marks median/mode/variance/quartiles as future work. That conflicts with current `statistics.js`; current code is authoritative. This master document was written to reflect the source without editing the architecture file.
- `css/app.css` duplicates many active rules but is not linked by `index.html`. `js/modules.js` is also not loaded; it looks for the obsolete `#file-import-input` and calls the current text-based `parseCSV` facade with a File. Do not activate either file without reconciling its contract.
- The existing ZIP is a 0.2.7 snapshot and must not be presented as the current 0.3.1 source.
- Chart aggregation is duplicated between `app.js` and `visualization.js`; the chart parser and statistical parser can interpret comma-separated numbers differently. Statistical results should remain the authority for analytical metrics; do not silently treat chart aggregates as equivalent statistics.
- Classification is heuristic. Numeric parsing uses a comma heuristic and cannot infer every locale convention; ambiguous date formats are intentionally left unparsed. Manual type override and override persistence are absent.
- Analysis runs synchronously on the main thread. No Web Worker or large-dataset benchmark is configured.
- Image/icon asset directories are currently empty. Google Fonts are remote with local CSS fallbacks.
- Project JSON import/export is implemented for `ORBE_PROJECT` version 1. The local UI still restores the latest autosaved project rather than offering a multi-project browser/chooser.
- Initial automated module regression coverage exists, but it has not yet been run against the current stabilization branch in the user's Arch environment. Browser integration, keyboard-only walkthrough, and real-device responsive validation remain outstanding.

### Open Questions

The repository contains no formal decision register. Remaining decisions include: locale/separator policy for numeric input; persistence and precedence rules for manual type overrides; whether to add a project chooser/multiple named local projects; and whether large-file analysis should move to a Web Worker.

## Permanent Technical Principles

- Keep ORBE local-first; do not add a remote data service without explicit approval.
- Preserve original source data; analysis must not silently rewrite or delete source records.
- Avoid unnecessary dependencies and duplicate engines/responsibilities.
- Keep calculations separate from interpretation, and interpretation separate from experimentation.
- Preserve existing APIs where possible, especially the `csv.js` compatibility exports.
- Prefer modular, deterministic, maintainable JavaScript ES Modules.
- Never add fake or partially working functionality and call it complete.
- Test changes before reporting success; state exactly which checks ran.
- Keep this document and `ARCHITECTURE.md` synchronized with verified implementation.

## AI Working Protocol

Every assistant working on ORBE must:

1. Read `ORBE_MASTER_CONTEXT.md` before modifying the project.
2. Read `js/modules/ARCHITECTURE.md` when changing architecture or module contracts.
3. Inspect the relevant implementation and tests before editing; code wins over stale prose for implementation status.
4. Preserve working behavior and compatibility APIs unless a migration is justified and tested.
5. Do not rebuild the application or replace its structure without explicit approval.
6. Preserve the existing visual system and workspace concepts.
7. Label features as implemented, partial, or planned; do not imply roadmap items exist.
8. Report created, modified, and deleted files.
9. Report only tests actually executed and their results; disclose missing test coverage.
10. Update both this document and `ARCHITECTURE.md` when implementation or technical contracts change.

If sources conflict, use this precedence: actual source code defines current implementation; `ARCHITECTURE.md` defines detailed technical contracts when current; this file records project-wide context and decisions; explicitly approved new decisions supersede older plans. If a destructive or architecture-changing decision is unclear, surface the conflict before implementing it.

## Recent Changes

- **0.3.1 source baseline:** descriptive statistics for numeric, categorical, boolean, and temporal columns; column-analysis Inspector view.
- **2026-12-10:** Experiment 0.4.0-beta.1 adds Live Mapping controls, Canvas 2D Particle Field, jitter control, and project-spec persistence.
- **2026-12-11 — Stabilization branch:** created `feature/stabilization-0.4.0` from current `main`; main remains untouched.
- **2026-12-11 — Guided onboarding:** improved viewport-aware tutorial positioning, keyboard/focus handling, dismissal state, and guided loading of the bundled sample dataset. A follow-up mobile fix clamps the welcome card to the visual viewport and removes transform conflicts from the entrance animation.
- **2026-12-11 — File intake:** hardened CSV/TSV and JSON parsing, source file size checks, normalization limits, and safe row objects.
- **2026-12-11 — Project portability:** added validated ORBE project JSON import, source reconstruction, workspace layout restore, and clearer local-storage fallback behavior.
- **2026-12-11 — Regression coverage:** added Node built-in tests for CSV, JSON, normalization, source validation, and project import, plus `.github/workflows/experiment-core.yml` for CI regression and syntax checks. The GitHub Actions run passed 33 tests with 0 failures and all JavaScript syntax checks; browser/device validation remains pending.
- **2026-12-11 — Documentation:** README and architecture context updated to reflect actual implementation and remaining validation.
