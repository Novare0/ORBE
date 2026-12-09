# ORBE — Visual Intelligence Space

> **Everything has a structure. Explore it.**

ORBE is a local-first visual environment designed to transform data into something you can explore, experiment with, and create.

It bridges the gap between data analysis and visual exploration, allowing users to understand information, discover patterns, and transform datasets into visual structures.

**Discovery to Creation.**

---

## Vision

Data is more than rows, columns, and statistics.

ORBE explores the relationship between information, structure, mathematics, and visual expression.

Instead of treating data visualization as the final destination, ORBE treats it as the starting point for experimentation and creative exploration.

## Core Modes

### 01 — Discovery
Understand the structure of your data.

- Import CSV, JSON, and structured TXT files.
- Detect data types automatically.
- Explore descriptive statistics and distributions.
- Inspect individual columns and their properties.

### 02 — Experiment
**Data as Material.**

Transform information into visual structures.

The planned experimental environment includes:

- Visual mappings between data and spatial properties.
- Mathematical and structural transformations.
- Particle-based visualization.
- Deterministic, reproducible experiments.

*Currently under development.*

### 03 — Composition
Turn experimental results into intentional visual compositions.

*Planned for a future development phase.*

---

## Design Philosophy

ORBE follows an experimental editorial design language.

- Dark, high-contrast interface.
- Geometric layouts and sharp visual boundaries.
- Typography-driven hierarchy.
- Minimal interface elements with contextual controls.
- Visual exploration as the primary interaction.

## Technology

ORBE is built using native web technologies:

| Technology | Purpose |
|---|---|
| HTML5 | Application structure |
| CSS3 | Interface and design system |
| JavaScript ES Modules | Application logic |
| SVG | Current visualizations |
| Canvas 2D | Experimental rendering |
| IndexedDB / LocalStorage | Local persistence |

No framework is required.

## Architecture

The application follows a modular architecture:

```text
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
│       ├── analysis-engine.js
│       ├── analysis-view.js
│       ├── column-classifier.js
│       ├── normalization.js
│       ├── statistics.js
│       ├── source-engine.js
│       ├── visualization.js
│       ├── workspace.js
│       └── storage.js
└── assets/
```

The architecture is designed around explicit module responsibilities, local data processing, and separation between analysis, experimentation, and rendering.

## Development Status

**Current development target: ORBE 0.4.0**

| Area | Status |
|---|---|
| Application foundation | Implemented |
| Data import | Implemented |
| Data normalization | Implemented |
| Column classification | Implemented |
| Statistical analysis | Implemented |
| Discovery interface | Implemented |
| Experiment Core | Under development |
| Particle Field | Planned |
| Composition Studio | Planned |

ORBE is an experimental project under active development. Features and architecture may change as the project evolves.

## Local Development

ORBE does not currently require a build system or package manager.

Clone the repository:

```bash
git clone https://github.com/Novare0/ORBE.git
cd ORBE
```

Run the application using a local development server.

For example, with Python:

```bash
python -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

## Principles

- **Local-first:** User data stays on the user's device.
- **Modularity:** Each system has a clearly defined responsibility.
- **Reproducibility:** Experiments should produce consistent results.
- **Transparency:** Analysis should explain what it calculates.
- **Creative exploration:** Data can be a material for visual expression.

---

## NOVARE

ORBE is a project developed under **NOVARE**.

*Discovery to Creation.*

