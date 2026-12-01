# PIM & Inter-Band Interference Analyzer

An engineering web workbench for RF planning and optimization engineers to calculate **Passive Intermodulation (PIM)** products, **harmonics (1st through Nth order)**, **PRB-level uplink interference**, and **receiver desensitization** across multi-carrier, multi-technology (GSM, 3G UMTS, 4G LTE, and 5G NR) mobile telecom sites.

> **Engineering Notice:** Frequency overlap and PRB index mappings are mathematically exact based on 3GPP channel and resource grid definitions. PIM power, isolation, and uplink desensitization values are planning estimates based on editable IEC 62037 / 3GPP reference levels and do not replace on-site PIM sweep testing or equipment datasheets.

---

## Quick Start: Download Standalone HTML (No Installation Required)

You can run the complete **PIM & Inter-Band Interference Analyzer** directly from a single self-contained HTML file with **no Node.js, no server, and no internet connection required**:

- **File in this repository:** [`PIM_InterBand_Analyzer.html`](PIM_InterBand_Analyzer.html)
- **Direct Download Link (Raw):** [Download `PIM_InterBand_Analyzer.html`](https://raw.githubusercontent.com/RamyRedaM/PIM-Inter-Band-Interference-Analyzer/main/PIM_InterBand_Analyzer.html)

### How to Download & Run from GitHub
1. Click [`PIM_InterBand_Analyzer.html`](PIM_InterBand_Analyzer.html) in the repository file list (or right-click the **Direct Download Link** above and choose **Save Link As...**).
2. On the GitHub file page, click the **Download raw file** button (top-right download icon) to save `PIM_InterBand_Analyzer.html` to your computer.
3. **Double-click** `PIM_InterBand_Analyzer.html` to open it directly in **Chrome, Edge, Firefox, or Safari**.
4. All RF calculations (3G UMTS, 4G LTE, 5G NR band catalog, harmonics, IM2-IM15, PRB heatmaps, Power Sensitivity simulator, Carrier Placement Optimizer, CSV/JSON/SVG/PNG/PDF exports, and browser `localStorage` site saving) work **100% offline** in the standalone HTML file.

> **Note:** Only the optional server-side **"Explain results with AI"** button requires running the Node.js server with a `GEMINI_API_KEY`; every RF calculation, chart, optimizer, and export works natively inside the standalone HTML file.

---

## What's New in v1.1 (Engineering Model Audit)

v1.1 changes how power and severity are calculated, so results on existing sites will change. Frequency and PRB maths are unchanged.

1. **Generation-point coupling model:** a product forms in one RF path. Carriers native to that path contribute full power; carriers from other paths arrive reduced by the isolation between paths. The worst generation point is used. Previously, one shared carrier made the whole product "shared path" at full power.
2. **Severity from power only:** severity follows desense thresholds. "Shared path, low order" and "Low-order harmonic" are now purple badges, not automatic CRITICAL / MEDIUM.
3. **Total per receive channel:** all products landing in one channel are power-summed. The dashboard's worst desense and the new "Total interference per receive channel" table use this sum.
4. **3GPP co-location limit:** shown only when the product forms inside one active unit, as limit at the connector minus the actual isolation, with a warning when isolation is below the 30 dB the limit assumes.
5. **TDD synchronised switch:** when on, products from TDD carriers into synchronised TDD receivers are shown as INFO and excluded from totals.
6. **In-overlap desense:** narrow products in wide channels are judged on the desense inside the overlapped part, not only the channel average.
7. **3-tone sums:** `f1 + f2 + f3` products (for example L800 + L1800 + L2100 into n79) are now included (toggle "3-tone sums").
8. **Smaller fixes:** NR PRACH uses the UL BWP start and an editable width (default 12 PRB); LTE PUCCH edge width is editable; custom victim NF and isolation are editable; the optimizer snaps to the channel raster and keeps manual UL centres; FDD carriers whose derived UL falls outside the band (for example B66 2180-2200 MHz) are treated as DL-only with a warning.

---

## Key Capabilities

- **Full 3G / 4G / 5G Band Database (FDD, TDD, SDL, SUL):** Includes 3GPP UMTS FDD & TDD bands (TS 25.101 / 25.102), LTE FDD/TDD/SDL bands with EARFCN offsets (TS 36.101), and 5G NR FR1 & FR2 FDD/TDD/SDL/SUL bands (TS 38.101-1 / 38.101-2), including reverse-duplex bands (B13, B20, B71) and custom user-defined bands.
- **Exact Harmonic & Intermodulation Engine (Web Worker):**
  - Harmonics (`k * f`, k = 2..15) with `k * BW` bandwidth expansion
  - Intra-carrier self-PIM spectral spread (odd orders 3..15)
  - 2-tone intermodulation (`|m*f1 +/- n*f2|`, orders 2..15)
  - 3-tone intermodulation (`|a*f1 +/- b*f2 +/- c*f3|`, orders 3 and 5, including all-positive sums)
  - Wideband product bandwidth expansion (`Span = sum(|coeff_i| * BW_i)`)
- **Power Level (dBm) vs. Frequency Spectrum (MHz) Analyzer:** Visualizes 1st-order Carriers (exact channel bandwidth `1x BW`) against 2nd..Nth order Harmonics (`k * BW`) and hitting IM3/IM5/IM7+ products with Marker 1 crosshair tracking, Peak Search, Zoom Victim RX, drag-to-zoom, and an interactive Harmonic Power & Bandwidth Roll-Off Ladder.
- **Dedicated Individual Victim RX Analyzers:** Automatically renders an isolated, high-resolution zoomed overlap graph for every jammed uplink receiver channel with exact `% RX BW` overlap, thermal noise floor, in-band PIM level, and inline mitigation power tuning.
- **Interactive Power Sensitivity & Radio HW Port Architecture:** Live non-destructive Master and Per-Carrier Power back-off sliders with System PIM Rating presets (`-160` to `-110 dBc`), plus a Radio HW Module port-allocation monitor showing shared-feeder (`0 dB` loss) vs. isolated RF ports.
- **PRB Grid Mapping & OSS Correlation (LTE & 5G NR):** Computes exact affected PRB ranges, partial edge PRBs, guard-band-only hits, per-PRB UL interference (dBm/PRB), per-PRB Interference over Thermal (IoT dB), and automatic PUCCH / PRACH region risk flags.
- **Persistence & Exports:** Auto-saves to browser `localStorage`, supports named site snapshots, JSON import/export, filtered Hits CSV download, one-click Copy CSV to clipboard, Per-PRB CSV export, SVG/PNG chart downloads, and print-ready landscape PDF engineering reports with cited standards references.

---

## Application Snapshots

### 1. Site Carrier Configuration & Full-Site RF Spectrum Overview
Configure multi-technology carriers (by MHz or EARFCN/NR-ARFCN, with synchronized dBm and Watts inputs), RF path groups, optional victims (GNSS, Wi-Fi, TETRA), and inspect every harmonic and PIM order lane across the entire site spectrum.

![Site Carrier Configuration and Spectrum Overview](docs/screenshots/01-workbench-carriers-spectrum.png)

### 2. Risk Dashboard, Top Interference Risks & Filterable Hit Table
Review site-wide KPIs (total products, severity breakdown, worst-case uplink desensitization), plain-language top risks, rule-based mitigations, and filterable hit and PRB impact tables with CSV download and clipboard copy.

![Results Dashboard and Hit Table](docs/screenshots/02-results-dashboard.png)

### 3. Victim Channel Detail View & Numbered PRB IoT Heatmap
Zoom into any LTE or 5G NR victim channel to inspect exact guard bands, numbered PRB cells color-coded by IoT severity (with hatched partial edge PRBs and PUCCH/PRACH overlays), hitting product bars, and per-PRB UL interference against the thermal noise floor.

![Victim PRB Grid Heatmap and Per-PRB Chart](docs/screenshots/03-victim-prb-heatmap.png)

### 4. Inter-Band Interference Matrix & Carrier Placement Optimizer
Inspect aggressor-combination vs. victim risk cells in the matrix, or sweep any carrier across its 3GPP operating band to locate PIM-free frequency windows and apply the optimal centre frequency in one click.

![Interference Matrix and Carrier Placement Optimizer](docs/screenshots/04-matrix-optimizer.png)

### 5. Editable Engineering Constants & Standards Calibration
Tune IEC 62037 2 x 43 dBm reference levels per system type, external PIM level, odd-order drop, power slope factor (`s`), coupling isolations, receiver noise figures, active 3GPP co-location spurious caps, and severity thresholds.

![Engineering Settings and Planning Constants](docs/screenshots/05-settings-calibration.png)

### 6. Built-In 3GPP, ITU-R, IEC, Vendor & Academic References
Every formula, table, and constant includes clickable `Ref` chips linked to the searchable standards directory, plus support for attaching custom operator/vendor site references that are included in exported PDF reports.

![Standards and References Directory](docs/screenshots/06-references.png)

---

## Complete Button, Control & Feature Reference

### 1. Top Navigation Bar

| Button / Control | Function |
|---|---|
| **PIM & Inter-Band Analyzer** (brand title) | Returns directly to the main **Workbench** view. |
| **Workbench** | Main engineering workspace combining the Executive KPI Strip, Harmonics Power vs. Spectrum Analyzer, Dedicated Victim RX Analyzers, Power Sensitivity Simulator, Radio HW Port Allocation Monitor, Site Carriers Table, Full-Site Spectrum Overview, and Results Dashboard. |
| **Spectrum** | Focused RF visualization view with the Power vs. Frequency Spectrum Analyzer, Dedicated Victim RX Analyzers, Full-Site Order-Lane Spectrum Overview, Zoomed Victim PRB IoT Heatmap, and optional Power Spectral Density (`dBm/MHz`) view. |
| **Matrix & Optimizer** | Opens the **Inter-Band Interference Matrix** (aggressor combinations vs. victims) and the **Carrier Placement Optimizer** (band-wide frequency sweep to find clean frequency windows). |
| **Settings** | Opens the **Engineering Planning Constants** page to calibrate IEC 62037 IM3/harmonic reference levels, power slope `s`, coupling isolations, noise figures, active 3GPP co-location caps, and severity thresholds. |
| **References** | Opens the searchable 3GPP, ITU-R, IEC, vendor, and academic standards library, plus custom site document citations. |
| **Export PDF** | Opens the browser print/PDF dialog formatted with a dedicated landscape engineering report containing site details, KPI summary, carrier list, PRB impact table, detailed hits, planning constants, engineering disclaimer, and all cited references. |

---

### 2. Workspace Control & Persistence Bar

| Button / Control | Function |
|---|---|
| **Site Name / ID** input | Sets the site title used in saved snapshots, CSV filenames, JSON exports, and PDF report headers. |
| **Location / Notes** input | Stores site location or sector notes included in JSON and PDF reports. |
| **Load Preset...** dropdown | Loads one of 5 ready-to-run RF scenarios (*Classic B3 + n78 Co-Site*, *Macro 4-Band + n78*, *Passive DAS Mall*, *B20 Two-Carrier Self-PIM*, *B3 Dual-Carrier Self-PIM*) and resets any temporary power tuning offsets. |
| **New** | Clears the workspace to a single blank LTE B3 carrier site for building a site from scratch. |
| **Save** | Saves a snapshot of the current site configuration and settings into browser `localStorage` (up to 25 sites). |
| **Saved (N)** dropdown | Opens the list of locally saved site snapshots to reload or delete (trash icon). |
| **JSON** | Downloads the complete site configuration, custom bands, custom victims, custom references, and settings as a `.json` file for backup or team sharing. |
| **Import** | Loads a previously exported `.json` site configuration file back into the analyzer. |
| **Light / Dark** toggle | Switches the entire application (including SVG spectrum charts and PRB heatmaps) between calibrated Dark and Light lab themes. |

---

### 3. Analysis Order & Engine Control Strip

| Control | Function |
|---|---|
| **Max Order (2 to 15)** slider | Sets the highest harmonic and intermodulation order computed (default `7`). Higher orders reveal weak higher-order overlaps at slightly higher compute cost. |
| **Ref** chip | Clicking any inline `Ref` chip opens a citation popover explaining the exact 3GPP / ITU-R / IEC formula and links directly to the References directory. |
| **Harmonics** checkbox | Enables or disables single-carrier harmonics (`2*f`, `3*f`, `4*f` ... up to Max Order). |
| **Even orders** checkbox | Enables or disables even-order intermodulation products (`IM2`, `IM4`, `IM6`, ...). |
| **3-tone (up to ord N)** checkbox | Enables or disables 3-carrier triple-beat intermodulation products (`f1 +/- f2 +/- f3`, plus order 5 mixes). |
| **Check full UL/TDD band** checkbox | In addition to checking active configured carrier channels, tests overlaps across the entire 3GPP UL/TDD operating band (useful for protecting other operators or unallocated operator spectrum). |
| **External PIM** checkbox | Adds an automatic outdoor near-field ("rusty bolt") PIM scenario at `0 dB` coupling using the configured external PIM reference level. |
| **Near-miss guard (MHz)** input | Flags products landing just outside a victim's edge within this frequency guard window (default `5 MHz`) as `NEAR_MISS`. |

---

### 4. Executive RF KPI Summary Strip

Displays 4 real-time executive cards at the top of the Workbench:
1. **Total Transmit Power:** Sum of all enabled carriers' transmit power in `dBm` and `Watts (W)`. When What-If power tuning sliders are active, shows both Effective power and Nominal power.
2. **Active PIM & Harmonics:** Total generated spectral products with a live split (`IM3 | IM5 | IM7+ | Harm`).
3. **Victim RX Impact Status:** Number of jammed uplink receiver channels (`N Jammed RX` in crimson or `0 Hits (Protected)` in emerald) plus the worst victim's exact `% RX BW` overlap and MHz span.
4. **Worst In-Band PIM:** Strongest in-band interference power (`dBm`) integrated inside any victim channel and the resulting receiver desensitization (`+X.XX dB Noise Rise`).

---

### 5. Harmonics Power Level vs. Frequency Spectrum (`dBm` vs. `MHz`): Carriers (BW) vs. Harmonics

This primary RF spectrum analyzer plots **Y-axis = Power Level (dBm)** against **X-axis = Frequency Spectrum (MHz)**, comparing **1st-order Carriers with exact channel bandwidth (`1x BW`)** against **2nd, 3rd, 4th ... Nth order Harmonics (`k * BW`)** and hitting IM products.

| Button / Control | Function |
|---|---|
| **Carrier Filter** dropdown | Switch between `All Carriers (N)` or isolate a single carrier (`C1`, `C2`, ...) to inspect its clean 1st -> 2nd -> 3rd -> ... -> Nth harmonic roll-off staircase and bandwidth widening. |
| **Full Span** | Auto-scales the X-axis to display all carriers and all computed harmonics up to the highest order. |
| **Carriers Band** | Zooms the X-axis specifically to the active carriers' frequency window so each carrier's channel bandwidth (`10 MHz`, `20 MHz`, `100 MHz`) and in-band/adjacent harmonics are wide and legible. |
| **Linear MHz / Log MHz** | Switches the frequency axis between Linear scale (harmonics appear equally spaced at `f, 2f, 3f, 4f...`) and Logarithmic scale (expands low-band 700-900 MHz details alongside 3.5 GHz and higher harmonics). |
| **Zoom Victim RX** | Instantly zooms the spectrum plot straight into the worst jammed victim RX passband (`+/- 1.25 * BW`). |
| **Peak Search** | Snaps **Marker 1** directly onto the strongest offending PIM or harmonic peak and displays its exact frequency, power, and formula in the status bar. |
| **Zoom In (`+`) / Zoom Out (`-`)** | Halves or doubles the displayed frequency span around the current centre frequency. |
| **Reset** | Appears whenever zoomed in; restores the automatic Full Span frequency bounds. |
| **SVG / PNG** | Exports the current spectrum diagram as a crisp vector `.svg` or high-resolution 2x `.png` image. |
| **Hitting IM: `IM3` / `IM5` / `IM7+`** checkboxes | Independently toggle hitting 3rd-order, 5th-order, and 7th+ order intermodulation masks on top of the Carriers and Harmonics plot. |
| **BW callouts** checkbox | Toggles channel bandwidth labels (`10M`, `20M`, `100M`) and inner horizontal bandwidth dimension brackets (`|<- BW ->|`) inside resolved spectral masks. |
| **Roll-off envelope** checkbox | Toggles the dashed cyan roll-off curve connecting each carrier's `1st -> 2nd -> 3rd -> ... -> Nth` peaks to visualize harmonic power decay. |
| **Victim Rx BW** checkbox | Toggles victim receive channel windows (crimson if jammed, emerald dashed if clean) and their horizontal dashed thermal noise floor lines. |
| **Click & Drag horizontally on plot** | Drag across any frequency region on the chart to zoom straight into that MHz window. |
| **Marker 1 Status Bar** | Shows live frequency (`MHz`) and power (`dBm`) under the mouse crosshair (or pinned via **Peak Search**) plus current MHz span. |
| **Carrier Bandwidth vs. Harmonics Roll-Off Ladder** | Cards below the chart comparing `1st Carrier` through `Nth Harm` with exact `dBm`, `dBc` drop, `k * BW` proportional expansion bar, and frequency edges (`low - high MHz`). Click any carrier tab to switch ladders, or **click any card to zoom the chart directly to that harmonic**. |

---

### 6. Dedicated Individual Victim RX Analyzers Grid

Automatically creates one standalone zoomed RF spectrum card for **every jammed uplink receiver channel**:
- **Header Badge (`HIT XX% RX BW (X.X MHz)`):** Exact percentage and MHz width of the victim's RX channel overlapped by PIM or harmonics.
- **Crosshair Icon Button (top-right of card):** Jumps straight to the **Spectrum** tab focused on that victim's full numbered PRB IoT heatmap.
- **Zoomed Overlap Plot:** Displays the emerald dashed **RX Passband**, crimson **Jammed Overlap Slice**, horizontal **Thermal Noise Floor (dBm)**, horizontal **In-Band PIM (dBm)**, and the top offending PIM/harmonic spectral masks.
- **Quick Mitigation Tuning Slider:** Adjusts the primary contributing aggressor carrier's Tx power delta (`-15` to `+6 dB`) right inside the card so you can watch the in-band PIM drop below the thermal noise floor in real time.

---

### 7. Master Carrier Power Sensitivity & PIM Mitigation Simulator

Allows non-destructive "What-If" power back-off testing without overwriting your nominal site configuration:

| Button / Control | Function |
|---|---|
| **System PIM Rating** dropdown | Quick-sets the IEC 62037 IM3 reference level (`-160 dBc` Excellent Feeder, `-153 dBc` High-Grade, `-150 dBc` Standard Pass, `-140 dBc` Marginal Connector, `-125 dBc` Corroded Joint, `-110 dBc` Severe Rusty Bolt) across site equipment. |
| **All Carriers Master Power Offset** slider (`-12` to `+6 dB`) | Shifts all enabled carriers simultaneously to simulate uniform Tx power back-off. |
| **Per-Carrier Delta** sliders (`-15` to `+6 dB`) | Tunes individual carrier power offsets while displaying live effective `dBm` and `Watts (W)`. |
| **Reset 0 dB** | Appears when any offset is non-zero; immediately returns all offsets to `0.0 dB` (nominal power). |
| **Apply to Site** | Commits the simulated effective Tx powers permanently into the Site Carriers table and resets offsets to `0 dB`. |
| **Non-Linear Power Scaling Law** panel | Explains exact dB-for-dB PIM reduction slopes (e.g., `-3 dB` on carrier `a` reduces `2f_a - f_b` by `6 * s dB`) and displays live dominant hit power and desense. |

---

### 8. Radio Hardware Architecture & RF Port Allocation Monitor

Maps carriers onto physical RF ports (`Path Group`) and monitors shared-feeder mixing risk:

| Button / Control | Function |
|---|---|
| **Radio HW Architecture** dropdown | Selects a reference radio/antenna topology (*Dual-Band 4T4R B1+B3*, *Tri-Band 6T6R B28+B20+B8*, *8T8R High-Power*, *64T64R mMIMO AAU + Passive*, *Standard 2T2R*, *Single Shared Diplexed Feeder*) and maps carriers automatically. |
| **Auto-Map HW** | Re-applies the selected hardware module's standard RF port assignment to all current carriers. |
| **All Port 1 (Shared)** | Places all carriers on `Port 1` to evaluate worst-case single-feeder conducted PIM (`0 dB` coupling isolation). |
| **Split P1/P2** | Alternates carriers across `Port 1` and `Port 2` to simulate cross-polar branch separation. |
| **1 Port/CH** | Assigns each carrier to its own dedicated RF port (`Port 1` through `Port 8`) to test full port isolation. |
| **Cross-Port Isolation** dropdown | Adjusts `Same Antenna, Different Port` isolation (`20`, `25`, `30`, `35`, or `40 dB`) and syncs directly with Settings. |
| **Port Allocation Cards** | One card per active RF port showing total combined RF power (`W` & `dBm`), **Shared Feeder PIM Risk** (crimson, 2+ carriers sharing 0 dB path) vs. **Dedicated Isolated Port** (emerald, 1 carrier), and each mapped carrier. |

---

### 9. Site Carriers Table, Path Relations & Optional Victims

| Button / Control | Function |
|---|---|
| **MHz / ARFCN** toggle | Switches the DL frequency column between MHz entry and direct 3GPP `EARFCN` (LTE) / `NR-ARFCN` (5G NR) entry. |
| **Tx Power Guide** button | Opens reference Tx power guidance at the PIM generation point (Macro RRU, Passive DAS POI, Active DAS RU, mMIMO AAU). |
| **Add Carrier** button | Appends a new carrier row to the site. |
| **Add Custom Band** button | Opens a modal to define any non-standard FDD/TDD/SDL/SUL frequency band and add it to the 3GPP band picker. |
| **On** checkbox | Enables or disables a carrier without deleting it. |
| **Band (3GPP)** button | Opens the searchable 3G UMTS / 4G LTE / 5G NR band picker with Technology and Duplex filters. Auto-fills valid bandwidths, duplex spacing, and default SCS. |
| **UL / RX Status** column | Editable uplink centre frequency (for FDD) plus a live inline badge (`RX SAFE` in emerald or `HIT XX% (+X.XdB)` in crimson). |
| **Tx (dBm)** and **Pwr (W)** columns | Synchronized transmit power inputs: editing `dBm` updates `Watts` (`10^(dBm/10)/1000`) and editing `Watts` updates `dBm` (`10*log10(W*1000)`). Shows effective tuned value (`Eff:`) when What-If sliders are active. |
| **Agg / Vic** checkboxes | Controls whether a carrier acts as an Aggressor (generates Tx PIM/harmonics), a Victim (checked for RX interference), or both. |
| **Row Action Icons** | Reorder carrier up/down, duplicate carrier, open **Advanced Carrier Settings** drawer (Victim NF, Custom BW, NRB Override, PRB Start Offset, PRACH Offset, PUCCH Edge PRBs, TDD DL Ratio), or delete carrier. |
| **RF Path Group Relations Matrix** | Appears when 2+ Path Groups exist; lets you override the exact physical coupling path between any two path groups (`Auto`, `Shared path 0 dB`, `Same ant diff port`, `Side-by-side`, `Vertical sep`, `Diff sector`). |
| **Optional Victim Bands & Custom Victims** | One-click checkboxes for GNSS L1/L5, Wi-Fi 2.4/5/6E, and TETRA, plus a form to add any custom victim frequency range and noise floor. |

---

### 10. Full-Site RF Spectrum Overview (Order-Lane View)

- **Zoom / Pan Controls:** Mouse wheel zoom, click-and-drag pan, `Linear / Log` toggle, quick `Zoom to Victim` buttons, and `Reset`.
- **Order-Lane Filters:** Toggle `Harmonics`, `IM2`, `IM3`, `IM4`, `IM5`, `IM7`, `IM9+` lanes and toggle `Show non-hitting products`.
- **Source-Carrier Trace Lines:** Clicking any product bar draws dashed connector lines back to the exact aggressor carriers that created it and highlights the corresponding row in the Results Dashboard.
- **SVG / PNG Export:** Downloads the order-lane spectrum chart.

---

### 11. Results Dashboard (Risks, Diagnostics, Hits & PRB Tables)

| Button / Control | Function |
|---|---|
| **Summary Cards** | Total products, counts by severity (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`, `NEAR_MISS`), and worst desense victim. |
| **Top Interference Risks** | Plain-language top 10 highest-desense hits. Clicking any row opens its detailed **Mitigations & RF Diagnostics** drawer. |
| **Explain results with AI** (optional) | Appears only when `GEMINI_API_KEY` is configured on the server; generates a plain-language RF engineering summary of the top 20 hits. |
| **Hits & Products / PRB Impact per Victim** tabs | Switches between the per-product hit table and the per-victim merged PRB impact table. |
| **Export Hits CSV** | Downloads the currently filtered hits table as a `.csv` file. |
| **Copy CSV** | Copies the filtered hits CSV straight to your clipboard for instant pasting into Excel or Google Sheets. |
| **Export Per-PRB CSV** | Downloads per-PRB frequency bounds, interference (`dBm/PRB`), thermal noise floor, IoT (`dB`), and contributing product list for every PRB of every LTE/NR victim. |
| **Search, Filters & Columns** | Filter hits by text, severity, order, victim, product type, hide near-misses, hide external PIM scenarios, sort by any numeric column, or customize visible table columns. |

---

### 12. Spectrum Tab: Victim Channel PRB Heatmap & Optional PSD View

- **Victim Selector Tabs:** Pick any active victim channel to inspect in high resolution.
- **Numbered PRB IoT Heatmap:** Every PRB (`0` to `NRB-1`) is plotted between the exact 3GPP lower/upper guard bands and color-coded by Interference over Thermal (`IoT dB`). Partial edge PRBs are hatched, and **PUCCH** (band edges) / **PRACH** regions are highlighted. Hover any PRB for exact MHz bounds, `dBm/PRB`, `IoT dB`, and contributing formulas.
- **Per-PRB UL Interference vs. Thermal Noise Floor Chart:** Bar chart comparing estimated interference (`dBm/PRB`) against the dotted receiver thermal noise floor (`dBm/PRB`) for direct OSS counter correlation.
- **Show Optional Power Spectral Density (`dBm/MHz`) View:** Checkbox revealing a wideband PSD comparison of aggressor Tx PSDs, generated product PSDs, and victim receiver thermal noise density (`dBm/MHz`).

---

### 13. Matrix & Optimizer Tab

- **Inter-Band Interference Matrix:** Grid of Aggressor Combinations (rows) vs. Victims (columns) color-coded by worst severity and desense. Clicking any cell jumps back to the Workbench filtered to that exact aggressor-victim pair.
- **Carrier Placement Optimizer:** Choose any enabled carrier and a frequency step (`0.1`, `0.2`, `0.5`, `1.0`, `2.0 MHz`), then click **Run Frequency Sweep**. The sweep plots worst-case desense and `CRITICAL + HIGH` hit counts across the entire 3GPP band and lists **Clean Frequency Windows** with one-click **Apply** buttons to relocate the carrier immediately.

---

### 14. Settings & References Tabs

- **Settings Tab:** Edit IEC 62037 IM3 reference levels per system type, External PIM reference, odd-order drop (`dB/step`), even-order offset, power slope factor `s`, 2nd harmonic reference & harmonic order drop, active 3GPP co-location spurious cap (`dBm/100 kHz`), isolation defaults per coupling path, receiver noise figures, and severity desense thresholds. Click **Reset to Standards Defaults** anytime to restore factory values.
- **References Tab:** Filter built-in 3GPP, ITU-R, IEC, vendor, and academic standards by category or keyword, or add **Custom Site References** (e.g., site PIM test reports, antenna datasheets) that automatically appear in exported PDF reports.

---

## How to Read & Interpret the Output

### 1. Reading the Power Level (`dBm`) vs. Frequency Spectrum (`MHz`) Diagram
- **Y-Axis (`Power Level dBm`):** Vertical height shows absolute RF power from transmit carrier levels (typically `+40` to `+50 dBm`) down through harmonic and PIM levels (`-50` to `-140 dBm`) and receiver thermal noise floors (typically `-100` to `-115 dBm`).
- **X-Axis (`Frequency Spectrum MHz`):** Horizontal position and width show exact frequency occupancy in MHz.
- **Carriers (`1st Order`, Blue Hatched Blocks):** Plotted at their exact Tx power (`dBm`) and exact channel bandwidth (`1x BW`, e.g., `10 MHz`, `20 MHz`, `100 MHz`).
- **Harmonics (`2nd, 3rd, 4th ... Nth Order`, Color-Coded Trapezoids):**
  - Each `k`-th harmonic sits at `k * f_centre` and **widens in bandwidth by `k * BW`** (for example, a `10 MHz` carrier spreads to `20 MHz` at the 2nd harmonic, `30 MHz` at the 3rd harmonic, and `50 MHz` at the 5th harmonic).
  - Power level drops progressively with order according to the **2nd Harmonic Ref (`dBc`)** and **Harmonic Order Drop (`-dB/order`)**, traced visually by the dashed cyan **Roll-Off Envelope**.
  - Compare `dBc` values in the **Roll-Off Ladder** below the chart: `0.0 dBc` is the 1st-order carrier reference, while `-100.0 dBc` means the harmonic is `100 dB` below the fundamental carrier.
- **When a Harmonic or IM Mask Overlaps a Victim Rx Band:** If the mask's frequency range intersects a victim's Rx channel AND its in-band power approaches or exceeds the dashed **Thermal Noise Floor line**, uplink receiver desensitization occurs.

### 2. Reading Dedicated Victim RX Analyzers & Overlap Ratios
- **Emerald Dashed Box (`RX Passband`):** The victim receiver's full allocated uplink channel (`BW MHz`).
- **Crimson Shaded Slice (`HIT XX% RX BW`):** The exact frequency overlap between the offending PIM/harmonic product and the victim RX band.
  - `100% RX BW` means the entire uplink channel is blanketed by interference.
  - Partial overlap (e.g., `25% RX BW`) means only a subset of uplink PRBs is degraded; inspect the PRB heatmap to see whether control channels (`PUCCH` / `PRACH`) sit inside that slice.
- **In-Band PIM (`dBm`) vs. Thermal Noise Floor (`dBm`):**
  - Thermal noise floor is computed as `-174 + 10*log10(BW_Hz) + NF_dB`.
  - When **In-Band PIM equals the Noise Floor** (`I = N`), receiver desense is **`+3.01 dB`** (roughly halves uplink cell-edge SNR).
  - When **In-Band PIM is 10 dB below the Noise Floor** (`I = N - 10 dB`), desense is **`+0.41 dB`** (minor).
  - When **In-Band PIM is 10 dB above the Noise Floor** (`I = N + 10 dB`), desense is **`+10.41 dB`** (severe uplink jamming / dropped calls).

### 3. Understanding Severity Levels
Severity is assigned from receiver desensitization only (thresholds configurable in **Settings**), using the worse of the channel-average desense and the desense inside the overlapped part of the channel. Power-independent risks are shown separately as purple badges: **Shared path, low order** (order 5 or lower formed in the victim's own path) and **Low-order harmonic** (2nd or 3rd harmonic in the receiver).
- **`CRITICAL`** (`>= 3.0 dB` desense): Severe uplink coverage and throughput degradation; immediate RF mitigation required (port separation, filtering, carrier relocation, or PIM remediation).
- **`HIGH`** (`1.0` to `< 3.0 dB` desense): Measurable uplink noise rise visible in OSS counters; mitigation strongly recommended.
- **`MEDIUM`** (`0.1` to `< 1.0 dB` desense): Slight noise floor elevation; monitor OSS per-PRB RSSI/IoT counters.
- **`LOW`** (`< 0.1 dB` desense): Frequency overlap exists, but high isolation or low product order keeps power well below thermal noise.
- **`NEAR_MISS`:** Product does not overlap the victim directly but falls within the configured **Near-miss guard** margin (`MHz`); watch for frequency retunes or wider carrier bandwidths.
- **`INFO`:** Informational note (e.g., TDD self-slot exclusion, or a TDD aggressor into a synchronised TDD victim when **TDD synchronised** is on).

The **Worst UL Desense (all products)** card and the **Total interference per receive channel** table power-sum every product landing in the same receive channel. Single-product desense is still shown per hit.

### 4. Reading PRB Impact & OSS Correlation (LTE & 5G NR)
- **Affected PRB Range (e.g. `PRB 12-48`):** Maps exact overlap frequencies onto the 3GPP active transmission bandwidth (`NRB` resource blocks) excluding lower and upper guard bands.
- **Guard-Band-Only Hit:** Indicates the PIM/harmonic lands exclusively inside the channel guard band and touches `0` active PRBs.
- **Partial Edge PRBs:** Hatched cells on the PRB heatmap where the product edge splits a single resource block.
- **PUCCH / PRACH Risk Flags:**
  - **PUCCH Risk:** Triggered when edge PRBs (used for LTE/NR uplink control signaling) experience elevated IoT, which can cause HARQ ACK/NACK failures and call drops even at low traffic loads.
  - **PRACH Risk:** Triggered when PRBs overlapping the configured PRACH frequency offset are hit, which can degrade random-access (RACH) setup success rate.
- **IoT (`dB`):** Interference over Thermal per PRB (`10 * log10(1 + I_prb / N_prb)`), directly comparable to eNodeB/gNodeB per-PRB UL Interference / Noise Rise OSS KPIs.

### 5. Reading Coupling Paths, External PIM & 3GPP Co-Location Caps
- **Coupling Path & Isolation (`dB`):**
  - `Shared path (0 dB)`: The product forms in the victim's own feeder, combiner, or antenna port (highest conducted PIM risk).
  - **Generation point:** each product is evaluated at every path group that carries one of its carriers. Carriers from other path groups reach that point reduced by the isolation between the paths. The worst point is reported (see "Formed in path group" in the hit diagnostics).
  - `Same antenna, diff port` (default `25-30 dB`), `Side-by-side` (`40 dB`), `Vertical separation` (`50 dB`), `Different sector` (`55 dB`): Isolation directly attenuates product power arriving at the victim receiver.
- **External PIM (`External Scenario = Yes`):** Models metallic non-linear junctions in the near field of outdoor antennas ("rusty bolt" effect) where physical feeder separation alone does not eliminate PIM; requires physical site inspection and antenna tilt/azimuth clearance.
- **3GPP Co-Location Limit:** Shown only when the product forms inside one active unit (e.g., mMIMO AAU / active DAS remote). It is the highest level a 3GPP TS 36.104 / 38.104 compliant unit may emit at its antenna connector (`-96 dBm/100 kHz`, scaled to the overlap bandwidth), minus the actual isolation to the victim. A note warns when isolation is below the 30 dB coupling loss the limit assumes.

---

## Step-by-Step Engineering Workflow

1. **Select a Preset or Configure Site Carriers:** Pick a preset from **Load Preset...** or enter your carriers (Band, MHz/ARFCN, Bandwidth, Tx Power in dBm or Watts, System Type, and Path Group).
2. **Verify RF Port Architecture:** Check the **Radio HW Architecture & RF Port Allocation Monitor** to confirm which carriers share physical feeders (`0 dB` mixing) vs. isolated ports, and set your site's cross-port isolation.
3. **Check the Executive KPIs & Power vs. Spectrum Diagram:** Review the 4 KPI cards, then inspect **Carriers (BW) vs. Harmonics** and hitting **IM3/IM5/IM7+** masks on the `dBm` vs. `MHz` plot. Use **Carriers Band**, **Zoom Victim RX**, **Peak Search**, or drag-to-zoom to examine tight overlaps.
4. **Inspect Every Jammed Victim Channel:** Review the **Dedicated Individual Victim RX Analyzers** to see exact `% RX BW` overlap and noise rise per victim. Use the inline mitigation slider (or the **Master Power Sensitivity Simulator**) to test how `3 dB` or `6 dB` power back-off or a better feeder PIM rating (`-150` vs. `-160 dBc`) restores uplink sensitivity.
5. **Correlate PRB & Control-Channel Impact:** Switch to the **Spectrum** tab to inspect exact affected PRBs, PUCCH/PRACH flags, and per-PRB IoT against thermal noise.
6. **Optimize & Export:** Use **Matrix & Optimizer** to sweep carriers for PIM-free frequency windows and apply clean frequencies in one click. Export **Hits CSV**, **Copy CSV**, **Per-PRB CSV**, **SVG/PNG** charts, or click **Export PDF** for a complete engineering sign-off report.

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

### Production Build, Standalone HTML & Type Check
```bash
npm run lint
npm run build
npm start
```

To rebuild the single-file offline HTML release (`PIM_InterBand_Analyzer.html`) after editing the source code:
```bash
npm run build:html
```

---

## Project Structure

```text
├── PIM_InterBand_Analyzer.html          # Self-contained offline single-file HTML build for direct download
├── scripts/build-standalone.mjs         # Bundles compiled CSS & JS into PIM_InterBand_Analyzer.html
├── server.ts                            # Express + Vite server & optional /api/ai/explain route
├── docs/screenshots/                    # README application snapshots
├── src/
│   ├── data/
│   │   ├── bands.ts                     # 3G UMTS, 4G LTE & 5G NR FDD/TDD/SDL/SUL band catalog
│   │   ├── nrb.ts                       # 3GPP TS 36.101 & TS 38.101-1/2 NRB lookup tables
│   │   ├── presets.ts                   # 5 one-click RF site presets
│   │   ├── references.ts                # 3GPP, ITU-R, IEC, vendor & academic reference catalog
│   │   └── types.ts                     # Core TypeScript interfaces
│   ├── engine/
│   │   ├── arfcn.ts                     # EARFCN & NR-ARFCN frequency conversions
│   │   ├── pimEngine.ts                 # Pure RF PIM, harmonic, PRB & optimizer calculation engine
│   │   ├── pimWorker.ts                 # Web Worker wrapper for non-blocking site analysis
│   │   └── __tests__/pimEngine.test.ts  # Validation test suite (T1 - T14)
│   ├── components/
│   │   ├── KpiSummaryStrip.tsx          # 4-card executive RF KPI strip (dBm/W, products, hits, desense)
│   │   ├── HarmonicsPowerChart.tsx      # Power (dBm) vs Spectrum (MHz) Carriers (BW) vs Harmonics & IM analyzer
│   │   ├── DedicatedVictimGrid.tsx      # Side-by-side zoomed individual victim RX overlap analyzers
│   │   ├── PowerSensitivityPanel.tsx    # Live Master & per-carrier power tuning & PIM rating simulator
│   │   ├── PortAllocationPanel.tsx      # Radio HW module presets & RF port sharing monitor
│   │   ├── CarrierTable.tsx             # Editable carrier grid (MHz/ARFCN, dBm/W, 3GPP picker, path matrix)
│   │   ├── OverviewSpectrumChart.tsx    # Full-site zoomable SVG spectrum with order lanes
│   │   ├── VictimDetailChart.tsx        # Zoomed PRB IoT heatmap & per-PRB Recharts plot
│   │   ├── PsdViewChart.tsx             # Power spectral density (dBm/MHz) view
│   │   ├── ResultsDashboard.tsx         # KPIs, top risks, hit table, PRB table, CSV & Copy CSV
│   │   ├── InterferenceMatrix.tsx       # Aggressor combination vs victim heatmap
│   │   ├── CarrierOptimizer.tsx         # Frequency sweep & clean window finder
│   │   ├── SettingsPanel.tsx            # Editable planning model constants
│   │   ├── ReferencesPage.tsx           # Searchable standards directory & custom references
│   │   ├── PrintReportView.tsx          # Landscape print / PDF report layout
│   │   ├── RefChip.tsx                  # Inline clickable standards reference popover
│   │   └── SeverityLabel.tsx            # Accessible text + glyph severity indicator
│   └── utils/exportUtils.ts             # CSV, Copy CSV, per-PRB CSV, JSON, SVG & PNG export helpers
```
