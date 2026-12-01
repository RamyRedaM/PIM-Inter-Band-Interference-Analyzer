# PIM & Inter-Band Interference Analyzer

An engineering web workbench for RF planning and optimization engineers to calculate **Passive Intermodulation (PIM)** products, **harmonics**, **PRB-level uplink interference**, and **receiver desensitization** across multi-carrier, multi-technology (GSM, 3G UMTS, 4G LTE, and 5G NR) mobile telecom sites.

> **Engineering Notice:** Frequency overlap and PRB index mappings are mathematically exact based on 3GPP channel and resource grid definitions. PIM power, isolation, and uplink desensitization values are planning estimates based on editable IEC 62037 / 3GPP reference levels and do not replace on-site PIM sweep testing or equipment datasheets.

---

## Key Capabilities

- **Full 3G / 4G / 5G Band Database (FDD, TDD, SDL, SUL):** Includes 3GPP UMTS FDD & TDD bands (TS 25.101 / 25.102), LTE FDD/TDD/SDL bands with EARFCN offsets (TS 36.101), and 5G NR FR1 & FR2 FDD/TDD/SDL/SUL bands (TS 38.101-1 / 38.101-2), including reverse-duplex bands (B13, B20, B71) and custom user-defined bands.
- **Exact Harmonic & Intermodulation Engine (Web Worker):**
  - Harmonics (`k * f`, k = 2..15)
  - Intra-carrier self-PIM spectral spread (odd orders 3..15)
  - 2-tone intermodulation (`|m*f1 +/- n*f2|`, orders 2..15)
  - 3-tone intermodulation (`|a*f1 +/- b*f2 +/- c*f3|`, orders 3 and 5)
  - Wideband product bandwidth expansion (`Span = sum(|coeff_i| * BW_i)`)
- **PRB Grid Mapping & OSS Correlation (LTE & 5G NR):** Computes exact affected PRB ranges, partial edge PRBs, guard-band-only hits, per-PRB UL interference (dBm/PRB), per-PRB Interference over Thermal (IoT dB), and automatic PUCCH / PRACH region risk flags.
- **Coupling Path & External PIM Modeling:** Supports shared RF path, multiband antenna different port, same-sector separate antenna, vertical separation, different sector, other-operator tower isolation, plus an automatic outdoor near-field ("rusty bolt") PIM scenario.
- **Interactive Visualizations:** Full-site zoomable SVG spectrum overview with order lanes and source-carrier trace lines, zoomed per-victim PRB IoT heatmap, per-PRB interference vs thermal noise floor chart, optional PSD view (dBm/MHz), interference matrix heatmap, and carrier placement frequency optimizer.
- **Persistence & Exports:** Auto-saves to browser `localStorage`, supports named site snapshots, JSON import/export, filtered Hits CSV, Per-PRB CSV, SVG/PNG chart downloads, and print-ready PDF engineering reports with automatically cited standards references.

---

## Application Snapshots

### 1. Site Carrier Configuration & Full-Site RF Spectrum Overview
Configure multi-technology carriers (by MHz or EARFCN/NR-ARFCN), RF path groups, optional victims (GNSS, Wi-Fi, TETRA), and inspect every harmonic and PIM order lane across the entire site spectrum.

![Site Carrier Configuration and Spectrum Overview](docs/screenshots/01-workbench-carriers-spectrum.png)

### 2. Risk Dashboard, Top Interference Risks & Filterable Hit Table
Review site-wide KPIs (total products, severity breakdown, worst-case uplink desensitization), plain-language top risks, rule-based mitigations, and filterable hit and PRB impact tables with CSV exports.

![Results Dashboard and Hit Table](docs/screenshots/02-results-dashboard.png)

### 3. Victim Channel Detail View & Numbered PRB IoT Heatmap
Zoom into any LTE or 5G NR victim channel to inspect exact guard bands, numbered PRB cells color-coded by IoT severity (with hatched partial edge PRBs and PUCCH/PRACH overlays), hitting product bars, and per-PRB UL interference against the thermal noise floor.

![Victim PRB Grid Heatmap and Per-PRB Chart](docs/screenshots/03-victim-prb-heatmap.png)

### 4. Inter-Band Interference Matrix & Carrier Placement Optimizer
Inspect aggressor-combination vs victim risk cells in the matrix, or sweep any carrier across its 3GPP operating band to locate PIM-free frequency windows and apply the optimal centre frequency in one click.

![Interference Matrix and Carrier Placement Optimizer](docs/screenshots/04-matrix-optimizer.png)

### 5. Editable Engineering Constants & Standards Calibration
Tune IEC 62037 2 x 43 dBm reference levels per system type, external PIM level, odd-order drop, power slope factor (`s`), coupling isolations, receiver noise figures, active 3GPP co-location spurious caps, and severity thresholds.

![Engineering Settings and Planning Constants](docs/screenshots/05-settings-calibration.png)

### 6. Built-In 3GPP, ITU-R, IEC, Vendor & Academic References
Every formula, table, and constant includes clickable `Ref` chips linked to the searchable standards directory, plus support for attaching custom operator/vendor site references that are included in exported PDF reports.

![Standards and References Directory](docs/screenshots/06-references.png)

---

## Step-by-Step Guide: How to Use the Tool

### Step 1: Load a Preset or Create Your Site
1. Open the application in your browser. It loads with the **Macro 4-Band + n78** reference site so you can explore results immediately.
2. To start from a common RF deployment scenario, use the **Load Preset...** dropdown in the top workspace bar:
   - *Classic B3 + n78 Co-Site (Outdoor)*
   - *Macro 4-Band + n78*
   - *Passive DAS Mall*
   - *B20 Two-Carrier Self-PIM*
   - *B3 Dual-Carrier Self-PIM*
3. To build a site from scratch, click **New**, enter your **Site Name / ID** and **Location**, and click **Save** anytime to store snapshots locally in your browser.

### Step 2: Configure Carriers, Bands, and RF Paths
1. In the **Site Carriers** grid on the **Workbench** tab, click **Add Carrier** to insert rows, or edit existing carriers directly.
2. Click any row's **Band (3GPP)** button to open the searchable 3G/4G/5G band picker. Filter by technology (`UMTS`, `LTE`, `NR`, `GSM`) or duplex mode (`FDD`, `TDD`, `SDL`, `SUL`). Selecting a band automatically populates valid channel bandwidths, duplex spacing (including reverse duplex), and default subcarrier spacing (SCS).
3. Switch between **MHz** and **ARFCN** mode in the table header to enter either centre frequency in MHz or 3GPP EARFCN / NR-ARFCN directly.
4. Enter **Tx Power (dBm)** at the PIM generation point (click **Tx Power Guide** for macro RRU, passive DAS POI, active DAS RU, and mMIMO AAU reference values).
5. Assign **Path Group** names:
   - Carriers with the **same Path Group** share a physical feeder/combiner/antenna port (`0 dB` isolation).
   - Carriers with **different Path Groups** use automatic sector isolation, or can be explicitly overridden in the **RF Path Group Relations Matrix** below the carrier table (same antenna different port, side-by-side, vertical separation, etc.).
6. Click the sliders icon on any carrier row to configure advanced options: **Victim Noise Figure (dB)**, **Custom BW**, **NRB Override**, **PRB Start Offset (Point A / offsetToCarrier)**, **PRACH Offset (PRB #)**, **PUCCH Edge PRBs**, or **TDD DL Ratio**.
7. Enable any **Optional Victim Bands** (GNSS L1/L5, Wi-Fi 2.4/5/6E, TETRA) or add custom victim frequency ranges below the carrier grid.

### Step 3: Set Analysis Order & Engine Options
Use the analysis control bar directly below the workspace toolbar:
- **Max Order (2 to 15):** Controls the highest harmonic and IM order calculated (default `7`).
- **Harmonics / Even orders / 3-tone:** Toggle harmonics, even-order products (IM2, IM4...), and 3-tone intermodulation products.
- **Check full UL/TDD band:** Also tests overlaps across the entire 3GPP UL/TDD operating band in addition to active carrier channels.
- **External PIM:** Evaluates an additional outdoor near-field ("rusty bolt") PIM scenario at `0 dB` coupling using the configured external PIM reference level.
- **Near-miss guard (MHz):** Flags products falling within this frequency margin outside a victim edge (default `5 MHz`).

All calculations execute automatically in a background Web Worker so the interface stays responsive.

### Step 4: Inspect the Full-Site Spectrum & Victim PRB Grid
1. In the **Full-Site RF Spectrum Overview**:
   - Scroll to zoom, drag to pan, switch between **Linear** and **Log** frequency axes, or click any **Zoom to victim** button.
   - Toggle individual order lanes (`Harmonics`, `IM2`, `IM3`, `IM4`, `IM5`, `IM7`, `IM9+`) and hide/show faded non-hitting products.
   - Click any product bar to draw dashed trace connectors back to its source aggressor carriers and highlight its corresponding hit row.
   - Click **SVG** or **PNG** to download publication-ready chart images.
2. Switch to the **Spectrum** tab to view the **Victim Channel & PRB Grid Detail View**:
   - Select any victim channel tab at the top.
   - Hover over any PRB cell to inspect its exact frequency bounds (MHz), estimated interference (dBm/PRB), IoT (dB), and contributing IM formulas.
   - Compare the **Estimated UL Interference per PRB** bar chart against the dotted thermal noise floor line and correlate directly with OSS per-PRB UL RSSI / interference counters.
   - Toggle **Show Optional Power Spectral Density (dBm/MHz) View** at the bottom to compare aggressor Tx PSDs, product PSDs at the victim, and receiver thermal noise floor per MHz.

### Step 5: Analyze Risks, Mitigations & Optimize Carrier Placement
1. Review the **Top Interference Risks** summary and click any risk or table row to open the **Recommended Mitigations & RF Diagnostics** panel (including both passive planning estimates and 3GPP co-location compliant cap values for active equipment).
2. Switch to the **PRB Impact per Victim** tab in the results table to see merged affected PRB ranges (e.g. `39-150`), PUCCH/PRACH flags, and worst-case IoT per carrier.
3. Open the **Matrix & Optimizer** tab:
   - Click any cell in the **Inter-Band Interference Matrix** to filter the Workbench hit table to that exact aggressor combination and victim.
   - In the **Carrier Placement Optimizer**, pick a carrier and step size (e.g., `0.1 MHz` or `1.0 MHz`), then click **Run Frequency Sweep**. The chart plots worst-case desense and CRITICAL+HIGH hit counts across the band, listing **Clean Frequency Windows** with one-click **Apply** buttons.

### Step 6: Calibrate Constants & Export Reports
1. Open the **Settings** tab to override any default IEC 62037 IM3 reference levels, slope factor, isolations, noise figures, or severity thresholds to match your equipment datasheets.
2. Open the **References** tab to browse 3GPP, ITU-R, IEC, vendor, and academic citations, or attach custom site documents (antenna datasheets, PIM test reports).
3. Export your work:
   - **Export PDF** (top-right button): Generates a structured landscape engineering report with site configuration, summary KPIs, PRB impact table, detailed hits, planning constants used, disclaimer, and cited standards references.
   - **Export Hits CSV / Export Per-PRB CSV**: Downloads spreadsheet-ready analysis tables.
   - **JSON / Import**: Saves or restores complete site configurations and settings for sharing across engineering teams.

---

## Local Development & Verification

### Prerequisites
- Node.js 20+ and npm

### Install & Run
```bash
npm install
npm run dev
```
The app runs at `http://localhost:3000`.

### Optional AI Engineering Explanation
If `GEMINI_API_KEY` is configured in `.env` (server-side only), an optional **"Explain results with AI"** button appears on the Top Interference Risks panel to summarize the top 20 hits in plain engineering language. The application works 100% client-side and fully without an API key.

### Run Engine Validation Tests (T1 - T14 + ARFCN)
```bash
npm test
```
Runs the Vitest suite (`src/engine/__tests__/pimEngine.test.ts`) verifying harmonic/IM2/IM3 frequency accuracy, reverse-duplex UL calculations, IEC 62037 power scaling, thermal noise floor, receiver desense, exact LTE/NR PRB boundary mapping, and 3GPP EARFCN/NR-ARFCN conversions.

### Production Build & Type Check
```bash
npm run lint
npm run build
npm start
```

---

## Project Structure

```text
├── server.ts                          # Express + Vite server & optional /api/ai/explain route
├── docs/screenshots/                  # README application snapshots
├── src/
│   ├── data/
│   │   ├── bands.ts                   # 3G UMTS, 4G LTE & 5G NR FDD/TDD/SDL/SUL band catalog
│   │   ├── nrb.ts                     # 3GPP TS 36.101 & TS 38.101-1/2 NRB lookup tables
│   │   ├── presets.ts                 # 5 one-click RF site presets
│   │   ├── references.ts              # 3GPP, ITU-R, IEC, vendor & academic reference catalog
│   │   └── types.ts                   # Core TypeScript interfaces
│   ├── engine/
│   │   ├── arfcn.ts                   # EARFCN & NR-ARFCN frequency conversions
│   │   ├── pimEngine.ts               # Pure RF PIM, harmonic, PRB & optimizer calculation engine
│   │   ├── pimWorker.ts               # Web Worker wrapper for non-blocking site analysis
│   │   └── __tests__/pimEngine.test.ts# Validation test suite (T1 - T14)
│   ├── components/
│   │   ├── CarrierTable.tsx           # Editable carrier grid, 3GPP band picker & path matrix
│   │   ├── OverviewSpectrumChart.tsx  # Full-site zoomable SVG spectrum with order lanes
│   │   ├── VictimDetailChart.tsx      # Zoomed PRB IoT heatmap & per-PRB Recharts plot
│   │   ├── PsdViewChart.tsx           # Power spectral density (dBm/MHz) view
│   │   ├── ResultsDashboard.tsx       # KPIs, top risks, hit table, PRB table & CSV exports
│   │   ├── InterferenceMatrix.tsx     # Aggressor combination vs victim heatmap
│   │   ├── CarrierOptimizer.tsx       # Frequency sweep & clean window finder
│   │   ├── SettingsPanel.tsx          # Editable planning model constants
│   │   ├── ReferencesPage.tsx         # Searchable standards directory & custom references
│   │   ├── PrintReportView.tsx        # Print / PDF report layout
│   │   ├── RefChip.tsx                # Inline clickable standards reference popover
│   │   └── SeverityLabel.tsx          # Accessible text + glyph severity indicator
│   └── utils/exportUtils.ts           # CSV, per-PRB CSV, JSON, SVG & PNG export helpers
```
