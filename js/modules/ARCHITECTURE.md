# ORBE 0.4.0: Architecture And Data Pipeline

## Scope And Status

This document records the Discovery 0.3.1 analytical baseline, the initial Experiment 0.4.0 beta contracts, and the Stabilization 0.4.0 contracts appended below. Discovery remains feature-frozen; Experiment is still partial.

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
- `projects.js` builds project snapshots; `project-io.js` validates and hydrates portable project JSON; `storage.js` writes/loads snapshots from IndexedDB with LocalStorage fallback.
- `csv.js` is the compatibility facade for historical parsing, analysis, and preview exports.
- `experiment/experiment-state.js`, `mapping-engine.js`, `transformation-engine.js`, and `experiment-engine.js` validate versioned specs, map source fields to channels, apply deterministic transformations, and evaluate complete experiment records.
- `experiment/particle-field.js` renders evaluated records to Canvas 2D; the Experiment workspace in `app.js` provides the initial Live Mapping controls.

`css/app.css` and `js/modules.js` are not loaded by the current entrypoint. `js/modules.js` looks for the obsolete `#file-import-input` and calls the text-based `parseCSV` facade with a File; do not activate it without reconciling its contract. The active design uses the four split stylesheets listed above.

## Stage B: Data Flow And Contracts

The active tabular flow is:

`index.html` -> `app.js` -> `createSourceFromFile(file)` -> adapter registry -> format adapter -> `normalizeDataset(dataset)` -> `analyzeNormalizedDataset(dataset)` -> source record -> Inspector/Canvas.

For images, Source Engine reads a data URL and the app renders the image in the Canvas welcome area; no tabular analysis is run.

### Format Adapters

Each current text adapter receives a string and returns `{ headers: string[], rows: object[], delimiter }` or throws an error. Adapters do not compute statistics.

- `adapters/csv.js`: comma, semicolon, or tab delimiter detection from a short sample; quoted fields, doubled quote escapes, and embedded newlines are handled. Unclosed quotes, quotes inside unquoted fields, trailing non-whitespace after a closing quote, and extra cells are rejected. Missing cells are filled with empty strings; duplicate headers receive deterministic suffixes. The delimiter is returned as the actual separator character.
- `adapters/json.js`: accepts a non-empty array of objects, or an object containing a non-empty array of objects. It uses keys from the first record as headers and stringifies non-null cell values. Other JSON shapes are rejected.
- `adapters/structured-txt.js`: separates records on lines containing at least three hyphens or equals signs and reads each `key: value` line at its first colon. It returns `delimiter: "txt"` or throws when no structured records are found.
- `adapters/index.js`: adapter shape requires an `id` and either `parse(text)` or `parseFile(file)`; descriptors may provide extensions and media types. Filename extension wins over MIME type. JSON `+json` media types resolve to the JSON adapter.
- `source-engine.js`: enforces file-size limits before reading, routes images separately, and if no adapter matches reads text and infers JSON, structured TXT, or delimited text. If structured-TXT parsing throws, it retries with the CSV adapter. Unsupported text and malformed files throw actionable errors. A tabular source has `type: "csv"` for compatibility and `format` set to the adapter id (`csv`, `json`, or `txt`), plus `text`, `dataset`, and `analysis`.

The registry is only an extension point for binary formats. There is no XLSX parser or XLSX support in 0.3.1.

### Normalized Dataset

`normalizeDataset(dataset)` expects arrays `headers` and `rows`; each row must be a non-array object. It requires at least one header, caps datasets at 1,000 columns and 1,000,000 rows, trims header names, substitutes blank header names with `Column_N`, makes header names unique, copies row properties into null-prototype objects, and fills null/undefined values for declared headers with `""`. It returns `{ headers, rows, delimiter }`. Existing row values are not intentionally rewritten and the input object is not mutated. Current adapters already trim/convert their parsed values before normalization.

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
- The app exports and imports `.orbe.json` snapshots. Project format is `ORBE_PROJECT` version 1. Import is limited to 80 MB and 100 sources; it validates metadata, source IDs/types, and image data URLs, rebuilds tabular datasets and analysis from their original text, then restores mode, experiment settings, and workspace layout. The app confirms before replacing a non-empty workspace. Local startup still restores the latest autosaved project automatically; there is no multi-project chooser.
- `js/modules/csv.js` preserves the historical exports `parseCSV(text)`, `parseJSON(text)`, `parseStructuredTXT(text)`, `analyzeDataset(dataset)`, and `previewRows(rows, limit?)`. Its parser facade can dispatch JSON/TXT-looking text for older callers. Do not change these signatures without an explicit compatibility migration.

## Implemented, Limited, And Planned

**Implemented in 0.3.1:** local file intake for CSV/JSON/structured TXT and images; adapter registry; normalization; heuristic six-type classification with evidence/confidence; numeric/categorical/boolean/temporal descriptive statistics; Inspector presentation; SVG bar/line charts; IndexedDB/LocalStorage project/layout persistence.

**Limitations:** initial Node built-in regression tests cover import, normalization, project IO, and Experiment core, but they are not browser/UI tests; analysis is synchronous; no Web Worker or large-dataset benchmark; no manual type override; generic fallback statistics for `identifier`/`text` without a tailored Inspector view; chart aggregation remains duplicated outside the Analysis Engine; date parsing is intentionally conservative; chart parsing can differ from statistical parsing.

**Experiment 0.4.0 beta (partial):** Live Mapping for X/Y/size/color, Canvas 2D Particle Field, explicit numeric interpretation for eligible categorical columns, seeded jitter, render limits, diagnostics, and experiment-spec persistence in project snapshots. The beta does not yet include a generator library, full transformation authoring UI, point-level selection, or browser-level automated tests.

**Planned, not implemented:** data-quality checks (duplicates, incomplete rows, format inconsistencies, IQR outlier observations); relationship analysis (Pearson, category comparison, associations, temporal trends); XLSX adapter; manual Discovery type overrides; additional Experiment generators and transformations; Image Lab/Text Lab; Composition Studio. Do not describe these as existing capabilities.

## Next Development Direction

Discovery 0.3.1 remains feature-frozen. Experiment 0.4.0 remains a partial beta under **Data as Material**. Current work is Stabilization 0.4.0: guided onboarding, responsive behavior, robust intake, portable project import, and regression coverage before expanding generators or Composition.

## Stabilization 0.4.0 contracts

### File intake and normalization

- Text/tabular files are limited to 50 MiB; image files are limited to 20 MiB. Limits are checked before reading file contents.
- CSV and TSV share the CSV adapter. Delimiter detection considers a short sample of non-empty lines and supports comma, semicolon, and tab.
- CSV fields support quoted delimiters, escaped double quotes, and newlines inside quoted fields. Malformed quote placement and extra cells are errors. Short rows are padded with empty strings.
- Header names are trimmed, blank names become `Column_N`, and duplicate names receive deterministic suffixes. This prevents silent object-key overwrites.
- JSON accepts a non-empty array of objects or an object containing such an array. Headers are the union of keys in first-seen order. Nested objects and arrays are stored as JSON text; null/missing values become empty strings.
- Normalization requires at least one header and caps a dataset at 1,000 columns and 1,000,000 rows. Row copies use null prototypes so special property names such as `__proto__` cannot mutate the row object's prototype.
- The adapter compatibility facade in `csv.js` remains unchanged: `parseCSV`, `parseJSON`, `parseStructuredTXT`, `analyzeDataset`, and `previewRows`.

### Portable project IO

- `project-io.js` exports `readProjectFile(file)` and `hydrateProjectPayload(payload)`.
- The accepted envelope is `{ format: "ORBE_PROJECT", version: 1, id, name, updatedAt, mode, activeSourceId, experimentSpec, layout, sources }`.
- Project files are limited to 80 MiB and 100 sources. Each embedded tabular source is limited to 50 MiB of text and each image data URL to approximately 20 MiB of original image content. Source IDs must be unique; source names and types are validated.
- Tabular sources must include their original text. Import parses that text using the compatibility facade and rebuilds the analysis result instead of trusting imported analysis values.
- Image sources must contain an image data URL with an allowed image MIME type and base64 payload. Arbitrary script/data URLs are rejected.
- Unsupported mode values fall back to Discovery. Malformed experiment metadata is discarded or normalized so the UI does not dereference missing channels or transformation parameters.
- The application asks for confirmation before replacing a non-empty workspace. It restores source selection, active mode, experiment spec, and workspace panel widths/visibility, then persists the imported project locally.
- Export includes each source's adapter format. Older project exports without a format field infer it from the parsed dataset delimiter.

### Local storage and workspace recovery

- IndexedDB writes close the database connection on completion, error, or abort. If IndexedDB is unavailable or fails, project writes use the LocalStorage fallback. If both stores fail, the error is surfaced.
- Latest-project restore filters invalid timestamps and falls back to the LocalStorage snapshot when IndexedDB is unavailable or empty.
- Workspace layout parsing is guarded against malformed LocalStorage JSON. Panel widths are clamped, and `setLayout(layout)` applies imported/saved dimensions and visibility through the workspace controller.
- Panel pointer resizing also listens for `pointercancel` so a canceled gesture cannot leave a handle stuck in its dragging state.

### Guided tutorial and responsive behavior

- The guided tutorial starts after local project restoration and can be replayed from the header or welcome guide.
- The first-run tour contains 10 steps. It highlights real controls, moves into Experiment for the relevant steps, and optionally loads the bundled sample dataset. The tour advances from the sample action only after the app dispatches a successful-source-import event.
- Completing the tour and dismissing/skipping it are stored as separate states. Manual replay always remains available.
- Spotlight/card positioning responds to resize and Visual Viewport changes; the card is bounded to the available viewport and restores focus when dismissed.
- Responsive CSS provides mobile panel drawers, compact mode navigation, smaller content/control layouts, and a mobile-safe tutorial card. These changes require real browser and device validation before release.

### Regression tests

- Tests use Node's built-in `node:test` and `node:assert/strict`; no external test dependency is required. `.github/workflows/experiment-core.yml` runs these tests and JavaScript syntax checks on the stabilization branch and pull requests.
- Current test files: `tests/csv-import.test.js`, `tests/json-import.test.js`, `tests/normalization.test.js`, `tests/source-engine.test.js`, `tests/project-io.test.js`, and `js/modules/experiment/experiment-core.test.js`.
- Run from the repository root:
  `node --experimental-default-type=module --test tests/*.test.js js/modules/experiment/experiment-core.test.js`
- Latest recorded GitHub Actions run: 33 tests passed, 0 failed, and all JavaScript syntax checks passed. Browser integration, keyboard-only walkthrough, and responsive device checks remain pending.


### Mobile tutorial viewport regression fix

- The welcome step has no spotlight target, so its card is positioned from measured dimensions and centered with pixel coordinates inside the current visual viewport; it no longer relies on `left: 50%` plus a CSS transform.
- The tutorial card width is explicitly capped at the smaller of 390 px and the viewport width minus side margins. This prevents a card wider than a narrow mobile viewport.
- The card entrance keyframes animate opacity only. They must not animate `transform`, because JavaScript owns the card's final position for both the welcome and spotlight-target steps.
- On viewport resize, the existing visualViewport listeners recalculate the card's dimensions and position.
- Manual testing in mobile Safari/Chrome/Brave is still required, including first-run intro, targeted steps, orientation changes, and browser chrome/viewport resizing.
