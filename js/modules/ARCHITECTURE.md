# ORBE 0.3.1: Architecture And Data Pipeline

## Scope And Status

This document records the feature-frozen Discovery 0.3.1 baseline and the initial Experiment 0.4.0 beta contracts. Discovery remains unchanged; Experiment is a partial implementation under active development.

## Stage A: Existing Responsibilities

- `index.html` defines the workspace markup, loads `tokens.css`, `typography.css`, `layout.css`, `components.css`, and starts `js/app.js` as an ES Module.
- `app.js` is the UI composition root. It owns active project/source state, user events, import orchestration, presentation updates, project export, and restore.
- `source-engine.js` reads selected files, routes tabular inputs to adapters, normalizes tabular datasets, invokes analysis, and constructs source records. Images follow a separate FileReader-to-data-URL path.
- `adapters/index.js` registers CSV, JSON, and structured-TXT adapters and resolves them by filename extension first, then MIME type. It also accepts adapters with a `parseFile(file)` method, but no current adapter implements that method.
- `normalization.js` validates the common `{ headers, rows, delimiter }` shape, copies rows, fills missing/null header cells with empty strings, and provides row preview slicing.
- `column-classifier.js` provides column type heuristics and the numeric, boolean, and temporal parsers used by classification/statistics.
- `analysis-engine.js` coordinates normalization, classification, and per-column calculations while maintaining the historical dataset summary fields.
- `statistics.js` calculates the current numeric, categorical, boolean, and temporal summaries.
- `analysis-view.js` renders a selected column's analysis inside the existing Inspector. It uses DOM text nodes/textContent rather than injecting metric values as HTML.
- `visualization.js` renders SVG bar/line charts and selection details. Chart aggregation is still presentation-local and is not a general analysis/relationship API.
- `workspace.js` handles panel resize, visibility, reset, and persisted layout.
- `projects.js` builds project snapshots; `storage.js` writes/loads them from IndexedDB with LocalStorage fallback.
- `csv.js` is the compatibility facade for historical parsing, analysis, and preview exports.\n- `experiment/experiment-state.js`, `mapping-engine.js`, `transformation-engine.js`, and `experiment-engine.js` validate versioned specs, map source fields to channels, apply deterministic transformations, and evaluate complete experiment records.\n- `experiment/particle-field.js` renders evaluated records to Canvas 2D; the Experiment workspace in `app.js` provides the initial Live Mapping controls.

`css/app.css` and `js/modules.js` are not loaded by the current entrypoint. `js/modules.js` looks for the obsolete `#file-import-input` and calls the text-based `parseCSV` facade with a File; do not activate it without reconciling its contract. The active design uses the four split stylesheets listed above.

## Stage B: Data Flow And Contracts

The active tabular flow is:

`index.html` -> `app.js` -> `createSourceFromFile(file)` -> adapter registry -> format adapter -> `normalizeDataset(dataset)` -> `analyzeNormalizedDataset(dataset)` -> source record -> Inspector/Canvas.

For images, Source Engine reads a data URL and the app renders the image in the Canvas welcome area; no tabular analysis is run.

### Format Adapters

Each current text adapter receives a string and returns `{ headers: string[], rows: object[], delimiter }` or throws an error. Adapters do not compute statistics.

- `adapters/csv.js`: comma, semicolon, or tab delimiter detection from the first line; quoted fields and doubled quote escapes are handled. The delimiter is returned as the actual separator character.
- `adapters/json.js`: accepts a non-empty array of objects, or an object containing a non-empty array of objects. It uses keys from the first record as headers and stringifies non-null cell values. Other JSON shapes are rejected.
- `adapters/structured-txt.js`: separates records on lines containing at least three hyphens or equals signs and reads each `key: value` line at its first colon. It returns `delimiter: "txt"` or throws when no structured records are found.
- `adapters/index.js`: adapter shape requires an `id` and either `parse(text)` or `parseFile(file)`; descriptors may provide extensions and media types. Filename extension wins over MIME type. JSON `+json` media types resolve to the JSON adapter.
- `source-engine.js`: if no adapter matches, it reads text and infers JSON, structured TXT, or delimited text. If structured-TXT parsing throws, it retries with the CSV adapter. Unsupported input returns `null`. A tabular source has `type: "csv"` for compatibility and `format` set to the adapter id (`csv`, `json`, or `txt`), plus `text`, `dataset`, and `analysis`.

The registry is only an extension point for binary formats. There is no XLSX parser or XLSX support in 0.3.1.

### Normalized Dataset

`normalizeDataset(dataset)` expects arrays `headers` and `rows`; each row must be a non-array object. It trims header names, substitutes blank header names with `Column_N`, copies row objects, and fills null/undefined values for declared headers with `""`. It returns `{ headers, rows, delimiter }`. Existing row values are not intentionally rewritten and the input object is not mutated. Current adapters already trim/convert their parsed values before normalization.

`previewRows(rows, limit = 100)` returns a slice; it does not change the dataset.

### Column Classification

`classifyColumns(dataset)` returns one descriptor per header:

`{ name, type, confidence, count, evidence }`

Types currently returned are `numeric`, `categorical`, `boolean`, `datetime`, `identifier`, and `text`. Classification excludes missing values and does not modify cell values. Confidence is heuristic evidence, not a calibrated probability.

- Identifier headers (such as `id`, `uuid`, `identifier`, `code`) and UUID-shaped values are identifier signals. High numeric uniqueness alone does not classify an identifier.
- Numeric classification requires at least 80% conversion among non-missing values.
- Boolean classification uses boolean words, both `0` and `1`, or a sufficiently complete mixture of boolean words and binary values.
- Date/time classification requires at least 80% of non-missing values to match supported, successfully parsed patterns.
- Long text is inferred when mean string length is at least 32 and unique ratio at least 0.5. Other columns default to categorical.

### Analysis Engine API

- `analyzeDataset(dataset)` normalizes the caller's dataset, then delegates to `analyzeNormalizedDataset(normalized)`.
- `analyzeNormalizedDataset(normalized)` expects the normalized shape and returns `{ rowCount, columnCount, columns, numericColumns, categoricalColumns }`.
- Each `columns` entry combines the classifier descriptor with `count`, `missing`, `invalid`, `unique`, `min`, `max`, `sum`, `mean`, and a type-specific `statistics` object. `numericColumns` includes only type `numeric`; `categoricalColumns` includes only type `categorical`, not boolean/date/identifier/text columns.
- `calculateColumnStatistics(type, values)` dispatches `numeric`, `boolean`, and `datetime`; all other types currently use categorical calculations. Thus `identifier` and `text` receive generic frequency statistics internally but have no dedicated Inspector distribution/statistics view.

### Statistics Methods

Missing means `null`, `undefined`, or a value whose string form trims to empty. Non-empty values that fail a type-specific parser are counted as invalid where that statistic supports invalid counts. Missing/invalid values are not silently converted to numeric zero. When there are no valid numeric values, scalar numeric statistics are `null` and `mode` is empty.

**Numeric (`statistics.js`):** count, missing, invalid, unique, minimum, maximum, sum, mean, median, mode, range, variance, standard deviation, Q1/Q2/Q3, and IQR. Numbers are sorted for order statistics. Quantiles use linear interpolation at position `(n - 1) * p`; Q2 equals the median. Variance is population variance: sum of squared deviations divided by `n`; standard deviation is its square root. Mode returns all values tied at the highest frequency only when that frequency exceeds one; if all observations are unique, mode is empty. The descriptor reports `varianceMethod: "population"` and the quantile method. Numeric parsing uses a comma heuristic: commas followed by three digits are treated as thousands separators, other commas as decimal separators; this cannot resolve every locale convention.

**Categorical:** valid count, missing, unique group count, frequency, percentage, most frequent, least frequent, and raw spellings (`variants`). Group keys use NFC normalization, trim, whitespace collapse, and JavaScript lowercasing; raw spellings are retained. Percentages use non-missing observed values as denominator. Ties are retained. `invalid` is zero for this calculation because categorical strings are not parsed against a stricter format.

**Boolean:** recognizes `true/false`, `yes/no`, `si/sí`, and `1/0`. It returns valid count, missing, invalid, unique, true/false counts, and percentages over valid true/false values. Invalid non-empty values are excluded from percentage denominators.

**Temporal:** accepts ISO-like year-first dates/timestamps with optional timezone, unambiguous day/month/year forms, and 24-hour or 12-hour time-only values. When both components of a day/month date are at most 12 and unequal, it is rejected as ambiguous; equal components are accepted. Calendar values are compared as UTC timestamps. A column mixing time-only values with calendar dates/datetimes is treated as incompatible: its non-empty values count as invalid for temporal statistics. Results include valid count, missing, invalid, unique timestamps, minimum/maximum original display strings, range in days or minutes, and period frequencies (UTC month for calendar values, hour for time-only values).

### Inspector View

`renderColumnAnalysis(container, column, totalRecords)` clears and rebuilds the Inspector content. With no selected tabular column it renders an empty-state message. Otherwise it renders `OVERVIEW`, `DISTRIBUTION`, `STATISTICS`, and `DATA TYPE`; displayed metrics include the column name, records used, and method/context. Categorical frequencies are capped at 12 and array/mode values at 8 in the view only; the engine results are not truncated. Temporal period groups are rendered from the result. The view does not implement manual type overrides or interpretive conclusions.

## Visualization, Persistence, And Compatibility

- `visualization.js` uses native SVG, groups numeric row values by category, sums each group, and draws bar or line marks. It displays up to 30 groups; line marks connect first-seen category order, not a time axis. `app.js` also computes a separate sorted group summary for explanatory text. These two aggregations are not the Analysis Engine and may parse comma-formatted values differently from `parseNumericValue`.
- `renderTable` previews up to 100 rows. Generated row labels are presentation IDs; selected chart records can use a detected identifier column or generated row IDs.
- `createProjectSnapshot(state, layout)` includes project metadata, mode, active source id, layout, and sources. IndexedDB database `orbe-local`, store `projects`, is the primary store. `storage.js` uses the `orbe-local-fallback-project` LocalStorage key if IndexedDB operations fail. Restore selects the latest `updatedAt` project; there is no project chooser.
- Workspace widths and visibility use the separate `orbe-workspace-layout` LocalStorage key.
- The app exports a `.orbe.json` snapshot, but there is no project-file import workflow. Restoring is automatic from local persistence.
- `js/modules/csv.js` preserves the historical exports `parseCSV(text)`, `parseJSON(text)`, `parseStructuredTXT(text)`, `analyzeDataset(dataset)`, and `previewRows(rows, limit?)`. Its parser facade can dispatch JSON/TXT-looking text for older callers. Do not change these signatures without an explicit compatibility migration.

## Implemented, Limited, And Planned

**Implemented in 0.3.1:** local file intake for CSV/JSON/structured TXT and images; adapter registry; normalization; heuristic six-type classification with evidence/confidence; numeric/categorical/boolean/temporal descriptive statistics; Inspector presentation; SVG bar/line charts; IndexedDB/LocalStorage project/layout persistence.

**Limitations:** no automated test suite is configured; analysis is synchronous; no Web Worker or large-dataset benchmark; no manual type override; generic fallback statistics for `identifier`/`text` without a tailored Inspector view; chart aggregation remains duplicated outside the Analysis Engine; date parsing is intentionally conservative; chart parsing can differ from statistical parsing.

**Experiment 0.4.0 beta (partial):** Live Mapping for X/Y/size/color, Canvas 2D Particle Field, explicit numeric interpretation for eligible categorical columns, seeded jitter, render limits, diagnostics, and experiment-spec persistence in project snapshots. The beta does not yet include a generator library, full transformation authoring UI, point-level selection, or browser-level automated tests.\n\n**Planned, not implemented:** data-quality checks (duplicates, incomplete rows, format inconsistencies, IQR outlier observations); relationship analysis (Pearson, category comparison, associations, temporal trends); XLSX adapter; manual Discovery type overrides; additional Experiment generators and transformations; Image Lab/Text Lab; Composition Studio. Do not describe these as existing capabilities.

## Next Development Direction

The 0.3.1 Discovery baseline remains feature-frozen. Experiment 0.4.0 is under active beta development as **Data as Material**. The initial beta focuses on Live Mapping and Particle Field before expanding generators or Composition.