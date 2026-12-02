# PIM & Inter-Band Interference Analyzer

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
![Version](https://img.shields.io/badge/version-1.2.0-informational)
![Tests](https://img.shields.io/badge/tests-82%20passing-brightgreen)
![Runs offline](https://img.shields.io/badge/runs-offline%20single%20HTML-0aa)

An engineering web workbench for RF planning and optimization engineers to calculate **Passive Intermodulation (PIM)** products, **harmonics (1st through Nth order)**, **PRB-level uplink interference**, and **receiver desensitization** across multi-carrier, multi-technology (GSM, 3G UMTS, 4G LTE, and 5G NR) mobile telecom sites.

> **Engineering Notice:** Frequency overlap and PRB index mappings are mathematically exact based on 3GPP channel and resource grid definitions. PIM power, isolation, and uplink desensitization values are planning estimates based on editable IEC 62037 / 3GPP reference levels and do not replace on-site PIM sweep testing or equipment datasheets.


## Contents

- [Quick Start: Download Standalone HTML](#quick-start-download-standalone-html-no-installation-required)
- [What's New in v1.2](#whats-new-in-v12-input--output-audit)
- [What's New in v1.1](#whats-new-in-v11-engineering-model-audit)
- [Key Capabilities](#key-capabilities)
- [User Guide: Screens, Buttons & Controls](#user-guide-screens-buttons--controls)
- [How to Read & Interpret the Output](#how-to-read--interpret-the-output)
- [Step-by-Step Engineering Workflow](#step-by-step-engineering-workflow)
- [Local Development & Verification](#local-development--verification)
- [Project Structure](#project-structure)
- [License](#license)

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

## What's New in v1.2 (Input & Output Audit)

v1.2 checks that every input reaches the results and that every screen shows the same numbers. Engine maths is unchanged; the fixes are in how the app feeds and displays it.

1. **Optimizer reliability:** a sweep no longer cancels an analysis that is still running; sweep results are cleared as soon as the site, settings or power tuning change (so **Apply** can never use an outdated sweep); and the sweep uses the same power-tuned carriers as the dashboard.
2. **One rule for "active" hits on every screen:** the KPI strip, victim analyzers, spectrum charts, matrix, PSD view, carrier status badges and PDF report now all exclude TDD-synchronised hits the same way the dashboard does.
3. **DL-only carriers detected for real:** the carrier table always stores a UL centre, so the engine now treats a UL equal to DL minus the duplex spacing as derived. The B66 2180-2200 MHz DL-only warning now fires in the app, and a manually entered UL outside its band is kept but flagged.
4. **Same totals everywhere:** the KPI strip ("Worst In-Band PIM (all products)"), each victim analyzer ("In-Band PIM (all)", "Noise Rise (all)"), the matrix cells and the carrier status badges use the power sum of all products in the channel, matching the dashboard totals table. The power simulator shows both the dominant product and the channel total.
5. **Site PIM Rating:** the rating selector now changes only the system types used on this site and shows "Mixed" when they differ, instead of overwriting all seven system types.
6. **New controls:** maximum 3-tone order (3 / 5 / 7 / 9), a **Self-spread** toggle for single-carrier spreading into its own UL, and **Harmonic drop per order** in Settings.
7. **GSM channel marking:** enter a GSM carrier's ARFCN list (advanced drawer); hits report which ARFCNs inside the victim UL channel are affected (TS 45.005 mapping for GSM 850 / 900 / 1800 / 1900), with a warning for ARFCNs not valid in the band.
8. **PSD view:** a noise-floor segment over each receive channel, and an axis that fits the data (products below -150 dBm/MHz were previously not drawn).
9. **Tests:** 50 new tests (82 total), including an input sensitivity guard that fails if any carrier, victim, path or settings input stops affecting the results.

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

## User Guide: Screens, Buttons & Controls

This guide walks through every screen in the order you normally use it. All screenshots are from v1.1 with the **Macro 4-Band + n78** preset loaded (L800 B20, L1800 B3, L2100 B1 and L2600 B7 on one shared multiband antenna, plus an n78 64T64R AAU on its own path).

Controls marked **New in v1.1** were added by the engineering model audit.

---

### 1. Top Navigation, Workspace Bar & Analysis Options

![Workbench toolbar, KPI strip and harmonics spectrum](docs/screenshots/01-workbench-toolbar-kpi-spectrum.png)

#### 1.1 Top navigation bar

| Button / Control | Function |
|---|---|
| **PIM & Inter-Band Analyzer** (title) | Returns to the **Workbench** view. |
| **Workbench** | Main workspace: KPI strip, harmonics spectrum, victim RX analyzers, power sensitivity simulator, port allocation monitor, carrier table, full-site spectrum overview and results dashboard. |
| **Spectrum** | Focused RF view: harmonics spectrum, victim RX analyzers, full-site order-lane overview, victim PRB heatmap and the optional PSD view. |
| **Matrix & Optimizer** | Interference matrix (aggressor combinations vs. victims) and the carrier placement optimizer. |
| **Settings** | Engineering planning constants: PIM reference levels, slopes, isolations, noise figures, 3GPP co-location limit, custom victim defaults and severity thresholds. |
| **References** | Searchable 3GPP, ITU-R, IEC, vendor and academic library, plus your own site references. |
| **Export PDF** | Opens the print dialog with a landscape engineering report: site details, KPI summary, carriers, PRB impact, hits, planning constants, disclaimer and cited references. |

#### 1.2 Workspace and persistence bar

| Button / Control | Function |
|---|---|
| **Site Name / ID** | Title used in saved snapshots, CSV and JSON file names and the PDF header. |
| **Location / Notes** | Free text stored in JSON and printed in the PDF report. |
| **Load Preset...** | Loads one of 5 ready scenarios: *Classic B3 + n78 Co-Site*, *Macro 4-Band + n78*, *Passive DAS Mall*, *B20 Two-Carrier Self-PIM*, *B3 Dual-Carrier Self-PIM*. Resets temporary power tuning offsets. |
| **New** | Clears the workspace to a single blank LTE B3 carrier. |
| **Save** | Saves a snapshot of the site and settings in browser `localStorage` (up to 25 sites). |
| **Saved (N)** | Lists saved snapshots to reload or delete. |
| **JSON** | Downloads the full site (carriers, custom bands, custom victims, references, settings) as `.json`. |
| **Import** | Loads a previously exported `.json` site. Sites saved by v1.0 load fine; new v1.1 settings take their default values. |
| **Light / Dark** | Switches the whole app, including charts and heatmaps, between dark and light themes. |

#### 1.3 Analysis options strip

| Control | Function |
|---|---|
| **Max Order** slider (2 to 15) | Highest harmonic and intermodulation order computed (default `7`). |
| **Ref** chip | Opens the formula and standard behind a value; links to the References tab. |
| **Harmonics** | Single-carrier harmonics `k x f` up to Max Order. |
| **Even orders** | Even-order intermodulation products (`IM2`, `IM4`, `IM6` ...). Harmonics stay on even when this is off. |
| **3-tone up to ord [3 / 5 / 7 / 9]** | Three-carrier difference products (`f1 + f2 - f3`, `2f1 + f2 - 2f3` ...), up to the selected order (default 5, also capped by Max Order). The order selector is new in v1.2. |
| **Self-spread** (New in v1.2) | Single wide carrier spreading into its own UL (intra-carrier odd orders, e.g. a 20 MHz B3 carrier into B3 UL). Untick to see cross-band PIM only. Default on. |
| **3-tone sums** (New in v1.1) | Adds all-positive three-carrier sums (`f1 + f2 + f3`). Example: 806 + 1842.5 + 2140 = 4788.5 MHz, inside n79. Default on. |
| **TDD synchronised** (New in v1.1) | Tick when the TDD networks on site are frame-synchronised. Products that include a TDD carrier exist only in its DL slots, when a synchronised TDD victim is not receiving, so those hits become `INFO` and leave the totals. Default off (conservative). |
| **Check full UL/TDD band** | Also tests the whole 3GPP UL or TDD band, not only your configured channels (useful to protect other operators or unused spectrum). |
| **External PIM** | Adds an outdoor near-field ("rusty bolt") scenario at 0 dB coupling, using the External PIM reference level from Settings. |
| **Near-miss guard (MHz)** | Products landing within this distance of a victim edge are flagged `NEAR_MISS` (default `5 MHz`). |

#### 1.4 Executive KPI strip

1. **Total Transmit Power:** sum of all enabled carriers in `dBm` and `W` (effective and nominal when power tuning is active).
2. **Active PIM & Harmonics:** number of generated products, split `IM3 | IM5 | IM7+ | Harm`.
3. **Victim RX Impact Status:** number of receive channels with at least one overlapping product, and the worst `% RX BW` overlap.
4. **Worst In-Band PIM (all products):** the receive channel with the highest total conducted interference (all products power-summed, v1.2), its total level, noise rise and product count.

#### 1.5 Harmonics power level vs. frequency spectrum

Plots power (`dBm`, Y axis) against frequency (`MHz`, X axis): carriers at their real bandwidth, harmonics at `k x f` with `k x BW` width, and hitting IM products.

| Button / Control | Function |
|---|---|
| **Carrier filter** | `All Carriers (N)` or one carrier, to see its clean harmonic staircase. |
| **Full Span / Carriers Band** | Auto-scale to all products, or zoom to the carriers' own frequency window. |
| **Linear MHz / Log MHz** | Linear (harmonics equally spaced) or logarithmic frequency axis. |
| **Zoom Victim RX** | Zooms to the worst affected receive channel. |
| **Peak Search** | Puts Marker 1 on the strongest offending product and shows its frequency, power and formula. |
| **Zoom In / Zoom Out / Reset** | Halve or double the span, or return to Full Span. |
| **SVG / PNG** | Export the chart. |
| **Hitting IM: IM3 / IM5 / IM7+** | Show or hide hitting IM masks by order. |
| **BW callouts / Roll-off envelope / Victim Rx BW** | Bandwidth labels, the dashed harmonic decay curve, and victim receive windows with their noise floors. |
| **Drag on the plot** | Zooms to the dragged frequency range. |
| **Roll-off ladder cards** | Below the chart: `1st Carrier` to `Nth Harm` with `dBm`, `dBc`, `k x BW` and edges. Click a card to zoom to that harmonic. |

---

### 2. Dedicated Victim RX Analyzers

![Victim RX analyzers](docs/screenshots/02-victim-rx-analyzers.png)

One zoomed card per affected receive channel:

- **Header badge `HIT xx% RX BW (x MHz)`:** share of the receive channel overlapped by products.
- **Crosshair button:** opens the **Spectrum** tab on that victim's PRB heatmap.
- **Plot:** RX passband, overlap slice, thermal noise floor, in-band PIM level and the main offending products.
- **Footer:** RX centre, channel bandwidth, **In-Band PIM (all)** and **Noise Rise (all)**: all conducted products in the channel power-summed (v1.2), matching the dashboard totals table.
- **Quick Mitigation Tuning slider:** changes the main aggressor's Tx power (`-15` to `+6 dB`) so you can watch the in-band PIM fall below the noise floor.

---

### 3. Power Sensitivity Simulator & RF Port Allocation

![Power sensitivity simulator and RF port allocation](docs/screenshots/03-power-sensitivity-ports.png)

#### 3.1 Master carrier power sensitivity & PIM mitigation simulator

"What-if" power back-off that does not change your saved site until you apply it.

| Button / Control | Function |
|---|---|
| **Site PIM Rating** | Sets the IM3 reference level for the system types used on this site only (v1.2): `-160 dBc` excellent feeder, `-153` high-grade, `-150` standard pass, `-140` marginal connector, `-125` corroded joint, `-110` severe rusty bolt. Shows **Mixed** when the site's system types have different ratings; set those individually in Settings. |
| **All Carriers Master Power Offset** (`-12` to `+6 dB`) | Shifts every enabled carrier together. |
| **Per-carrier delta sliders** (`-15` to `+6 dB`) | Tunes one carrier at a time, with live effective `dBm` and `W`. |
| **Reset 0 dB** | Returns all offsets to zero. |
| **Apply to Site** | Writes the tuned powers into the carrier table. |
| **Non-Linear Power Scaling Law** | Explains the dB-for-dB PIM slopes (for example `-3 dB` on carrier a lowers `2f_a - f_b` by `6 x s dB`) and shows the dominant product plus its channel total (v1.2). |

#### 3.2 Radio hardware architecture & RF port allocation monitor

| Button / Control | Function |
|---|---|
| **Radio HW Architecture** | Reference topology (Dual-Band 4T4R, Tri-Band 6T6R, 8T8R, 64T64R mMIMO AAU + passive, 2T2R, single diplexed feeder) that maps carriers to ports. |
| **Auto-Map HW** | Re-applies the selected topology's port mapping. |
| **All Port 1 (Shared) / Split P1/P2 / 1 Port/CH** | Quick worst-case, cross-polar split or fully isolated port layouts. |
| **Cross-Port Isolation** | Same-antenna, different-port isolation (20 to 40 dB), synced with Settings. |
| **Port cards** | Combined power per port and whether it is a shared-feeder PIM risk or a dedicated isolated port. |

The port and path group you set here drive the **generation-point coupling model** (v1.1): carriers on the same path mix at full power, carriers on other paths only reach that path after the isolation between them.

---

### 4. Site Carriers Table & Advanced Carrier Parameters

![Site carriers table with the advanced parameters drawer open](docs/screenshots/04-carriers-table-advanced.png)

| Button / Control | Function |
|---|---|
| **MHz / ARFCN** | Enter DL frequency in MHz or as `EARFCN` (LTE) / `NR-ARFCN` (5G NR). |
| **Tx Power Guide** | Typical power at the PIM generation point for macro RRU, passive DAS POI, active DAS RU and mMIMO AAU. |
| **Custom Band** | Define any non-standard FDD / TDD / SDL / SUL band. |
| **Add Carrier** | Adds a carrier row. |
| **On** | Enables or disables the carrier without deleting it. |
| **Band (3GPP)** | Searchable 3G / 4G / 5G band picker with technology and duplex filters; fills valid bandwidths, duplex spacing and default SCS. |
| **UL / RX Status** | UL centre (auto from duplex spacing, editable) and a live `RX SAFE` or `HIT xx%` badge. |
| **Tx (dBm) / Pwr (W)** | Linked power inputs. |
| **System Type** | Indoor passive DAS, indoor active DAS, outdoor passive antenna, outdoor mMIMO AAU, small cell, shared tower (other operator), custom. Sets the default PIM rating and NF. |
| **Path Group** | Carriers in the same group share a feeder, combiner or antenna port (0 dB). |
| **Sector** | Used for automatic isolation between path groups (same sector vs. different sector). |
| **SCS (kHz)** | NR subcarrier spacing (LTE fixed at 15 kHz); sets the PRB grid. |
| **Agg / Vic** | Whether the carrier transmits products (aggressor), is checked for interference (victim), or both. |
| **Row icons** | Advanced parameters drawer, move up / down, duplicate, delete. |

**Advanced carrier parameters drawer** (the sliders icon on each row):

| Field | Function |
|---|---|
| **Victim NF (dB)** | Receiver noise figure for this carrier's UL / TDD channel. |
| **Custom BW (MHz)** | UL bandwidth if different from DL. |
| **NRB Override** | Force the number of PRBs instead of the 3GPP table value. |
| **PRB Start Offset (MHz)** | Exact grid start from the channel edge, if known (otherwise the grid is centred). |
| **PRACH Offset (PRB #)** | LTE `prach-FrequencyOffset` or NR `msg1-FrequencyStart`. |
| **PRACH Width (PRB)** (New in v1.1) | PRACH width in PUSCH PRBs. LTE default 6, NR default 12 (short formats; long formats are 3 to 6 PRBs depending on SCS). |
| **UL BWP Start (PRB)** (New in v1.1, NR only) | Start of the initial UL bandwidth part. NR `msg1-FrequencyStart` counts from here, so the PRACH flag lands on the right PRBs. |
| **PUCCH Edge PRBs** | PRBs at each channel edge treated as PUCCH. Now editable for LTE as well as NR (v1.1). |
| **TDD DL Ratio** (TDD only) | Share of time in DL, used in notes on TDD aggressors. |
| **GSM ARFCN list** (New in v1.2, GSM only) | Comma-separated ARFCNs. Each maps to its 200 kHz UL channel (TS 45.005) for the carrier's band, and hits list which ARFCNs inside the victim UL channel are affected. Invalid ARFCNs are ignored with a warning. |
| **UL / RX Status badge** | `HIT xx%` overlap and the channel's total desense from all products (v1.2). |

If an FDD carrier's UL channel equals DL minus the duplex spacing (the value the table fills in) and falls outside its band's UL range, for example a B66 carrier at 2180 to 2200 MHz (DL-only spectrum), the tool treats it as DL-only, creates no UL victim, and shows an amber warning. If you type a different UL centre that is outside the band, it is still analysed but flagged.

---

### 5. Optional & Custom Victim Bands, Path Relations and Full-Site Overview

![Optional and custom victim bands, path relations and full-site overview](docs/screenshots/05-optional-custom-victims.png)

| Button / Control | Function |
|---|---|
| **Optional victim checkboxes** | GNSS L1 / E1, GNSS L5 / E5, Wi-Fi 2.4 / 5 GHz / 6E and TETRA / PMR 380-400. |
| **NF / Iso inputs** (New in v1.1) | Per-victim receiver noise figure and isolation from the site transmitters. Leave blank (`def`) to use the defaults in Settings (5 dB NF, 40 dB isolation). |
| **Add custom victim band** | Any range (microwave IF, public safety, telemetry ...) by name, low and high MHz. |
| **RF Path Group Relations Matrix** | Appears with 2 or more path groups. Overrides the physical relation between two groups: `Auto (by sector)`, `Shared path 0 dB`, `Same ant diff port`, `Side-by-side`, `Vertical sep`, `Diff sector`. |

**Full-Site RF Spectrum Overview** (below): every 3GPP band, carrier, victim channel and product on one zoomable frequency axis, with one lane per order (Harmonics, IM2 to IM9+). Use the lane chips, the `3-tone`, `Even IM` and `Non-hitting (faded)` toggles, `Zoom to victim` buttons, `Linear / Log`, `Reset`, `SVG` and `PNG`. Click a product bar to draw trace lines back to its source carriers and highlight its row in the results table.

---

### 6. Results Dashboard: Summary, Totals per Channel & Top Risks

![Summary cards, total interference per receive channel and top risks](docs/screenshots/06-results-totals-top-risks.png)

| Element | Function |
|---|---|
| **Summary cards** | Products generated, active victim hits (+ near misses), counts by severity, and **Worst UL Desense (all products)**. |
| **Worst UL Desense (all products)** (New in v1.1) | Desense of the worst receive channel with **all** products in it power-summed, not just the single strongest product. |
| **Amber warnings** (New in v1.1) | Configuration warnings, for example a carrier in DL-only spectrum. |
| **Total interference per receive channel** (New in v1.1) | One row per victim: severity, number of products, total in-band power, noise floor, and desense for the conducted path and for the external (near-field) scenario separately. Severity uses the worse of the two, plus the worst PRB. |
| **Top Interference Risks** | Plain-language top 10 hits, sorted by severity and effective desense. Click a row to open its diagnostics. |
| **Explain results with AI** (optional) | Shown only when the server has `GEMINI_API_KEY`. Summarises the top 20 hits. |

In the example above, the conducted desense is low on every channel (the n78 AAU is on its own path and the four FDD bands are -150 to -153 dBc rated), while the **external** scenario (a -140 dBc rusty bolt in the near field) drives the CRITICAL rows. That tells you the site risk is in the surroundings, not the RF path.

---

### 7. Hit Diagnostics & Mitigations

![Hit diagnostics panel](docs/screenshots/07-hit-diagnostics.png)

Opens when you click a top risk, a table row or a matrix cell.

| Element | Function |
|---|---|
| **Severity and badges** | Power-based severity, plus purple structural-risk badges (New in v1.1). |
| **Inspect Victim PRBs / Open Optimizer** | Jump to the PRB heatmap or the carrier sweep. |
| **Recommended Mitigations** | Rule-based actions for this hit (split feeders, low-PIM components, filtering, site audit, re-planning ...). |
| **Coupling ... Formed in path group** (New in v1.1) | Coupling path and isolation used, and the path group where the product is assumed to form (worst case). |
| **Desense: channel / inside overlap** (New in v1.1) | Desense averaged over the whole receive channel, and desense inside only the overlapped part. A 5 MHz product in a 100 MHz channel can be harmless on average but heavy on the PRBs it covers. |
| **P_gen / P_in / Noise Floor** | Product power where it forms, power reaching the victim, and the victim's thermal noise floor. |
| **3GPP co-location limit** (New in v1.1 behaviour) | Only when the product forms inside one active unit: the most a 3GPP-compliant unit may put into this receiver (limit at the connector minus the actual isolation), and the desense it would cause. |
| **GSM ARFCNs hit** (New in v1.2) | For GSM victims with an ARFCN list: the affected ARFCNs. |
| **Notes** | TDD notes, even-order notes, generation-point note, GSM channel note, and a warning when isolation is below the 30 dB the 3GPP co-location limit assumes. |

---

### 8. Hits Table, Filters & Exports

![Hits table with structural-risk badges](docs/screenshots/08-hits-table-badges.png)

| Button / Control | Function |
|---|---|
| **Hits & Products / PRB Impact per Victim** | Per-product hit table, or one row per victim with merged PRB ranges, worst PRB and PUCCH / PRACH flags. |
| **Export Hits CSV / Copy CSV** | Download or copy the filtered hits. v1.1 adds columns: in-overlap desense, generation path group, structural risks and 3GPP limit P_in; v1.2 adds GSM ARFCNs hit. |
| **Export Per-PRB CSV** | Per-PRB bounds, interference (`dBm/PRB`), noise floor, IoT and contributing products for every LTE / NR victim. |
| **Search / Severity / Order / Type / Victim filters** | Narrow the table. |
| **Hide near-misses / Hide external PIM** | Hide near misses, or hide the near-field scenario rows to see only conducted paths. |
| **Columns** | Choose visible columns. |
| **Severity cell** | Severity plus purple badges (New in v1.1): **Shared path, low order** (order 5 or lower formed in the victim's own path) and **Low-order harmonic** (2nd or 3rd harmonic in the receiver). Badges flag structural risk; they no longer force CRITICAL or MEDIUM. |
| **Desense cell** | Channel desense, with `in-overlap` desense underneath when it is higher (New in v1.1), and the 3GPP limit case where it applies. |

---

### 9. Spectrum Tab: Victim Channel PRB Heatmap

![Victim channel PRB grid and per-PRB interference chart](docs/screenshots/09-victim-prb-heatmap.png)

| Element | Function |
|---|---|
| **Victim tabs** | Pick the receive channel to inspect; the number is how many products hit it. |
| **Summary line** | Channel, NRB and SCS, affected PRB range, worst IoT, and PUCCH / PRACH flags. TDD victims note that impact applies to UL slots only. |
| **PRB grid** | Every PRB between the guard bands, coloured by IoT (`clean`, `0.1-1`, `1-3`, `3-6`, `6+ dB`). Hatched PRBs are partially covered. Hover for MHz bounds, `dBm/PRB`, IoT and contributing products. |
| **PUCCH / PRACH overlay** | Marks the PUCCH edge PRBs and the PRACH PRBs (using PRACH width and UL BWP start in v1.1). |
| **Hitting IM bars** | Each product over the PRBs it covers. |
| **Estimated UL interference per PRB** | Interference per PRB against the dotted thermal noise floor, for comparison with OSS per-PRB interference counters. In v1.1 the axis fits the data, so the chart stays readable even when interference is far below thermal, and clean PRBs show no bar. |
| **SVG / PNG** | Export the PRB view. |
| **Show optional PSD view** | Aggressor PSD and product PSD at the victim in `dBm/MHz`, with a dashed noise-floor segment over each receive channel (v1.2). The axis fits the data, so products far below thermal are still drawn. |

---

### 10. Matrix & Optimizer Tab

#### 10.1 Inter-band interference matrix

![Interference matrix](docs/screenshots/10-interference-matrix.png)

Rows are aggressor combinations, columns are victims. Each cell shows the worst severity, the number of hits and the desense of all products in that cell power-summed (conducted and external scenario separately, the worse shown; v1.2). Click a cell to filter the Workbench results to that pair.

#### 10.2 Carrier placement optimizer

![Carrier placement optimizer](docs/screenshots/11-carrier-optimizer.png)

| Control | Function |
|---|---|
| **Carrier selector** | The carrier to move. |
| **Step** | Sweep step (`0.1` to `2.0 MHz`). In v1.1 the step and every tested centre snap to the channel raster: 200 kHz GSM / UMTS, 100 kHz LTE and NR below 3 GHz, 15 kHz NR 3 to 24.25 GHz, 60 kHz FR2. |
| **Run Frequency Sweep** | Re-runs the analysis at each centre across the band, using the same power-tuned carriers as the dashboard (v1.2). A manually entered UL centre keeps its DL-UL offset during the sweep (v1.1). Any change to the site, settings or power tuning clears the sweep, so results always match the current site. |
| **Chart** | Worst desense (all products, left axis) and CRITICAL + HIGH hit count (right axis) against centre frequency. |
| **Clean Frequency Windows** | Ranges with zero CRITICAL / HIGH hits, the best centre in each, and **Apply** to move the carrier there. |

---

### 11. Settings: Engineering Planning Constants

![Settings](docs/screenshots/12-settings-calibration.png)

| Group | Fields |
|---|---|
| **PIM power model** | IM3 reference (dBc at 2 x 43 dBm) per system type, External / rusty bolt PIM reference, odd-order step drop, even-order offset, power slope factor `s`, 2nd harmonic reference, and **Harmonic drop per order above 2nd** (New in v1.2, default 10 dB). |
| **3GPP co-location** | Active co-location limit (`dBm/100 kHz`) and, new in v1.1, **Coupling assumed by co-location limit** (default 30 dB; used for the low-isolation warning). |
| **Custom victim defaults** (New in v1.1) | Default NF (5 dB) and isolation (40 dB) for optional and custom victim bands without their own values. |
| **Coupling path isolation** | Shared path, same antenna different port, same sector separate antenna, vertical separation, different sector, other operator. |
| **Noise figure & severity** | Default receiver NF per system type, and the CRITICAL / HIGH / MEDIUM desense thresholds. |
| **Reset to 3GPP / IEC Defaults** | Restores all constants. |

---

### 12. References

![References](docs/screenshots/13-references.png)

Filter the built-in 3GPP, ITU-R, IEC, vendor and academic references by category or keyword, open links, and add **Custom Site References** (PIM test reports, antenna datasheets, vendor documents). Every `Ref` chip in the app links here, and the PDF report lists the references used in the analysis.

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
2. **Verify RF Port Architecture:** Check the **Radio HW Architecture & RF Port Allocation Monitor** to confirm which carriers share physical feeders (`0 dB` mixing) vs. isolated ports, and set your site's cross-port isolation. Use the **RF Path Group Relations Matrix** for any relation the sector rule gets wrong.
3. **Set the Site Options:** Tick **TDD synchronised** if your TDD layers are frame-synchronised, keep **3-tone sums** on when n77 / n79 are on site, and enter PRACH width / UL BWP start and custom victim NF / isolation where you know them.
4. **Check the Executive KPIs & Power vs. Spectrum Diagram:** Review the 4 KPI cards, then inspect **Carriers (BW) vs. Harmonics** and hitting **IM3/IM5/IM7+** masks on the `dBm` vs. `MHz` plot. Use **Carriers Band**, **Zoom Victim RX**, **Peak Search**, or drag-to-zoom to examine tight overlaps.
5. **Inspect Every Jammed Victim Channel:** Review the **Dedicated Individual Victim RX Analyzers** to see exact `% RX BW` overlap and noise rise per victim. Use the inline mitigation slider (or the **Master Power Sensitivity Simulator**) to test how `3 dB` or `6 dB` power back-off or a better feeder PIM rating (`-150` vs. `-160 dBc`) restores uplink sensitivity.
6. **Read the Totals per Receive Channel:** In the Results Dashboard, compare conducted vs. external desense per victim to decide whether to fix the RF path or audit the surroundings. Use the purple badges to prioritise PIM testing of shared paths.
7. **Correlate PRB & Control-Channel Impact:** Switch to the **Spectrum** tab to inspect exact affected PRBs, PUCCH/PRACH flags, and per-PRB IoT against thermal noise.
8. **Optimize & Export:** Use **Matrix & Optimizer** to sweep carriers for PIM-free frequency windows and apply clean frequencies in one click. Export **Hits CSV**, **Copy CSV**, **Per-PRB CSV**, **SVG/PNG** charts, or click **Export PDF** for a complete engineering sign-off report.

---

## Local Development & Verification

### Prerequisites
- Node.js 20.11+ with npm, or Bun (`npm install` and `bun install` both work)

### Install & Run
```bash
npm install
npm run dev
```
The app runs at `http://localhost:3000`.

### Optional AI Engineering Explanation
If `GEMINI_API_KEY` is configured in `.env` (server-side only), an optional **"Explain results with AI"** button appears on the Top Interference Risks panel to summarize the top 20 hits in plain engineering language. Set `GEMINI_MODEL` in `.env` to choose the Gemini model (see `.env.example`). The application works 100% client-side and fully without an API key.

### Run Engine Validation Tests (82 tests)
```bash
npm test
```
Runs two Vitest suites:
- `src/engine/__tests__/pimEngine.test.ts` (15 tests, T1 - T14 + ARFCN): harmonic / IM2 / IM3 frequency accuracy, reverse-duplex UL, IEC 62037 power scaling, thermal noise floor, desense, exact LTE / NR PRB mapping and EARFCN / NR-ARFCN conversions.
- `src/engine/__tests__/inputOutputAudit.test.ts` (50 tests): shared hit filters, stored-UL DL-only detection, GSM ARFCN mapping and channel hits, PRACH / PUCCH / BWP flags, and an input sensitivity guard checking that 47 carrier, victim, path and settings inputs each change the result (43 in the generic guard plus PRACH offset, BWP start, PRACH width and PUCCH edge on a partial-hit site).
- `src/engine/__tests__/auditFixes.test.ts` (17 tests): v1.1 generation-point coupling, power-only severity and badges, per-victim power sum, 3GPP co-location limit, TDD synchronisation, in-overlap desense, 3-tone sums, NR PRACH / BWP, custom victim NF / isolation, optimizer raster snapping, DL-only carrier warning and editable LTE PUCCH edge.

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
├── LICENSE                              # GNU General Public License v3.0
├── docs/screenshots/                    # User guide screenshots (v1.1)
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
│   │   └── __tests__/
│   │       ├── pimEngine.test.ts        # Validation suite (T1 - T14 + ARFCN)
│   │       ├── auditFixes.test.ts       # v1.1 engineering model audit tests
│   │       └── inputOutputAudit.test.ts # v1.2 input sensitivity & consistency tests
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

---

## License

Copyright (C) 2026 Ramy Reda

This program is free software: you can redistribute it and/or modify it under the terms of the **GNU General Public License version 3** as published by the Free Software Foundation. See the [`LICENSE`](LICENSE) file for the full text.

This program is distributed in the hope that it will be useful, but **without any warranty**; without even the implied warranty of merchantability or fitness for a particular purpose. Results are planning estimates and do not replace on-site PIM testing (IEC 62037), vendor specifications or regulatory compliance checks.

In short, GPL-3.0 lets anyone use, study, modify and share this tool, including commercially, as long as any distributed modified version is also released under GPL-3.0 with its source code.
