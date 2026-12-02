import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FilePlus2,
  FolderOpen,
  Moon,
  Printer,
  Save,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AnalysisResult,
  AnalysisSettings,
  BandDef,
  Carrier,
  CustomReference,
  CustomVictim,
  Hit,
  OptimizerResult,
  PathRelationType,
  Product,
  SiteConfig,
} from './data/types';
import { buildOptionalVictims, SITE_PRESETS } from './data/presets';
import { analyzeSite, DEFAULT_SETTINGS, sweepCarrierFrequency, isConductedActiveHit } from './engine/pimEngine';
import { exportSiteJson } from './utils/exportUtils';
import { KpiSummaryStrip } from './components/KpiSummaryStrip';
import { PortAllocationPanel } from './components/PortAllocationPanel';
import { PowerSensitivityPanel } from './components/PowerSensitivityPanel';
import { DedicatedVictimGrid } from './components/DedicatedVictimGrid';
import { CarrierTable } from './components/CarrierTable';
import { OverviewSpectrumChart } from './components/OverviewSpectrumChart';
import { HarmonicsPowerChart } from './components/HarmonicsPowerChart';
import { VictimDetailChart } from './components/VictimDetailChart';
import { PsdViewChart } from './components/PsdViewChart';
import { ResultsDashboard } from './components/ResultsDashboard';
import { InterferenceMatrix } from './components/InterferenceMatrix';
import { CarrierOptimizer } from './components/CarrierOptimizer';
import { SettingsPanel } from './components/SettingsPanel';
import { ReferencesPage } from './components/ReferencesPage';
import { PrintReportView } from './components/PrintReportView';
import { RefChip } from './components/RefChip';

type NavView = 'WORKBENCH' | 'SPECTRUM' | 'MATRIX' | 'SETTINGS' | 'REFERENCES';

const STORAGE_CURRENT_KEY = 'pim_analyzer_current_site_v1';
const STORAGE_SAVED_KEY = 'pim_analyzer_saved_sites_v1';
const STORAGE_THEME_KEY = 'pim_analyzer_theme_v1';

function createInitialSite(): SiteConfig {
  const preset = SITE_PRESETS[1]; // Macro 4-band + n78 showcases multi-band PIM, harmonics & PRB immediately
  return {
    id: `site-${Date.now()}`,
    name: preset.name,
    location: 'Macro Rooftop Site 01',
    notes: 'Multi-band FDD + 5G NR n78 co-siting PIM & harmonic evaluation.',
    updatedAt: new Date().toISOString(),
    carriers: preset.carriers.map((c) => ({ ...c })),
    customVictims: buildOptionalVictims(preset.enabledOptionalVictimIds ?? []),
    customBands: [],
    pathRelations: preset.pathRelations ? { ...preset.pathRelations } : {},
    settings: { ...DEFAULT_SETTINGS },
    customReferences: [],
  };
}

function loadSavedSites(): SiteConfig[] {
  try {
    const raw = localStorage.getItem(STORAGE_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadCurrentSite(): SiteConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CURRENT_KEY);
    if (!raw) return createInitialSite();
    const parsed = JSON.parse(raw) as SiteConfig;
    if (parsed && Array.isArray(parsed.carriers) && parsed.settings) {
      return {
        ...parsed,
        settings: { ...DEFAULT_SETTINGS, ...parsed.settings },
        customBands: parsed.customBands ?? [],
        customReferences: parsed.customReferences ?? [],
        pathRelations: parsed.pathRelations ?? {},
      };
    }
  } catch {
    // ignore corrupted localStorage
  }
  return createInitialSite();
}

export default function App() {
  const [site, setSite] = useState<SiteConfig>(() => loadCurrentSite());
  const [savedSites, setSavedSites] = useState<SiteConfig[]>(() => loadSavedSites());
  const [activeView, setActiveView] = useState<NavView>('WORKBENCH');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    return saved ? saved === 'dark' : true;
  });

  // Engine execution state (Web Worker + synchronous fallback)
  const [result, setResult] = useState<AnalysisResult>(() =>
    analyzeSite(
      site.carriers,
      site.customVictims,
      site.customBands,
      site.pathRelations,
      site.settings
    )
  );
  const [isComputing, setIsComputing] = useState(false);
  const [computeProgress, setComputeProgress] = useState(100);

  // Linked selection states across table, overview spectrum, victim detail, matrix
  const [selectedHitId, setSelectedHitId] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [selectedVictimId, setSelectedVictimId] = useState<string | null>(null);
  const [matrixFilter, setMatrixFilter] = useState<{
    aggressorKey: string;
    victimId: string;
  } | null>(null);
  const [showPsdChart, setShowPsdChart] = useState(false);
  const [highlightRefId, setHighlightRefId] = useState<string | null>(null);

  // Non-destructive What-If Power Tuning state (Master + Per-Carrier offsets in dB)
  const [masterPowerDeltaDb, setMasterPowerDeltaDb] = useState<number>(0);
  const [carrierPowerDeltasDb, setCarrierPowerDeltasDb] = useState<Record<string, number>>({});

  const effectiveCarriers = useMemo(
    () =>
      site.carriers.map((c) => {
        const delta = masterPowerDeltaDb + (carrierPowerDeltasDb[c.id] ?? 0);
        if (Math.abs(delta) < 0.001) return c;
        return {
          ...c,
          txPowerDbm: Math.round((c.txPowerDbm + delta) * 10) / 10,
        };
      }),
    [site.carriers, masterPowerDeltaDb, carrierPowerDeltasDb]
  );

  const hasPowerOffset = useMemo(
    () =>
      Math.abs(masterPowerDeltaDb) > 0.01 ||
      Object.values(carrierPowerDeltasDb).some((v) => Math.abs(v) > 0.01),
    [masterPowerDeltaDb, carrierPowerDeltasDb]
  );

  const effectivePowerByCarrierId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of effectiveCarriers) map[c.id] = c.txPowerDbm;
    return map;
  }, [effectiveCarriers]);

  const victimImpactByCarrierId = useMemo(() => {
    const map: Record<string, { overlapPct: number; desenseDb: number }> = {};
    for (const h of result.hits) {
      if (!isConductedActiveHit(h)) continue;
      const v = result.victims.find((vic) => vic.id === h.victimId);
      const cid = v?.carrierId;
      if (!cid) continue;
      const prev = map[cid];
      map[cid] = { overlapPct: Math.max(prev?.overlapPct ?? 0, h.pctOfVictim), desenseDb: 0 };
    }
    // Desense badge = all conducted products in the channel, power-summed
    for (const agg of result.victimAggregates ?? []) {
      const cid = result.victims.find((vic) => vic.id === agg.victimId)?.carrierId;
      if (cid && map[cid]) map[cid].desenseDb = agg.aggregateDesenseDb;
    }
    return map;
  }, [result]);

  // Optimizer state
  const [optimizerResult, setOptimizerResult] = useState<OptimizerResult | null>(null);
  const [isOptimizing, setIsOptimizing] = useState(false);

  // Saved sites menu & optional AI status
  const [showSavedMenu, setShowSavedMenu] = useState(false);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0); // analysis requests only
  const optReqIdRef = useRef(0); // optimizer requests only (separate so a sweep never cancels an analysis)
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem(STORAGE_THEME_KEY, 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem(STORAGE_THEME_KEY, 'light');
    }
  }, [darkMode]);

  // Check optional AI endpoint availability (app works fully without Gemini API key or server)
  useEffect(() => {
    const isStandalone =
      window.location.protocol === 'file:' ||
      Boolean((window as unknown as Record<string, unknown>).__STANDALONE_HTML__);
    if (isStandalone) {
      setAiAvailable(false);
      return;
    }
    fetch('/api/ai/status')
      .then((r) => r.json())
      .then((d) => setAiAvailable(Boolean(d?.available)))
      .catch(() => setAiAvailable(false));
  }, []);

  // Initialize Web Worker (disabled in standalone single-file HTML / file:// mode; uses synchronous engine)
  useEffect(() => {
    const isStandalone =
      window.location.protocol === 'file:' ||
      Boolean((window as unknown as Record<string, unknown>).__STANDALONE_HTML__);
    if (isStandalone) {
      workerRef.current = null;
      return;
    }
    try {
      const worker = new Worker(new URL('./engine/pimWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onerror = () => {
        worker.terminate();
        workerRef.current = null;
        setIsComputing(false);
        setIsOptimizing(false);
      };
      worker.onmessage = (e: MessageEvent) => {
        const msg = e.data;
        if (msg.type === 'PROGRESS' && msg.kind !== 'OPTIMIZE' && msg.requestId === reqIdRef.current) {
          setComputeProgress(msg.progress);
        } else if (msg.type === 'ANALYZE_RESULT' && msg.requestId === reqIdRef.current) {
          setResult(msg.result);
          setIsComputing(false);
          setComputeProgress(100);
        } else if (msg.type === 'OPTIMIZE_RESULT') {
          // Ignore sweeps started before the site last changed
          if (msg.requestId !== optReqIdRef.current) return;
          setOptimizerResult(msg.result);
          setIsOptimizing(false);
        } else if (msg.type === 'ERROR') {
          if (msg.kind === 'OPTIMIZE') {
            if (msg.requestId === optReqIdRef.current) setIsOptimizing(false);
          } else if (msg.requestId === reqIdRef.current) {
            setIsComputing(false);
          }
        }
      };
      workerRef.current = worker;
      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      workerRef.current = null;
    }
  }, []);

  // Auto-save current site to localStorage & trigger Web Worker calculation
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CURRENT_KEY, JSON.stringify(site));
    } catch {
      // ignore quota errors
    }

    const reqId = ++reqIdRef.current;
    // Any site or power change makes an earlier sweep stale: drop its result and any sweep in flight
    optReqIdRef.current++;
    setOptimizerResult(null);
    setIsOptimizing(false);
    if (workerRef.current) {
      setIsComputing(true);
      setComputeProgress(15);
      workerRef.current.postMessage({
        type: 'ANALYZE',
        requestId: reqId,
        carriers: effectiveCarriers,
        customVictims: site.customVictims,
        customBands: site.customBands,
        pathRelations: site.pathRelations,
        settings: site.settings,
      });
    } else {
      const res = analyzeSite(
        effectiveCarriers,
        site.customVictims,
        site.customBands,
        site.pathRelations,
        site.settings
      );
      setResult(res);
    }
  }, [site, effectiveCarriers]);

  const updateSite = useCallback((patch: Partial<SiteConfig>) => {
    setSite((prev) => ({
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<AnalysisSettings>) => {
    setSite((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const handleLoadPreset = (presetId: string) => {
    const preset = SITE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSite((prev) => ({
      ...prev,
      id: `site-${Date.now()}`,
      name: preset.name,
      notes: preset.description,
      updatedAt: new Date().toISOString(),
      carriers: preset.carriers.map((c) => ({ ...c })),
      customVictims: buildOptionalVictims(preset.enabledOptionalVictimIds ?? []),
      pathRelations: preset.pathRelations ? { ...preset.pathRelations } : {},
    }));
    setSelectedHitId(null);
    setSelectedProductId(null);
    setSelectedVictimId(null);
    setMatrixFilter(null);
    setOptimizerResult(null);
    setMasterPowerDeltaDb(0);
    setCarrierPowerDeltasDb({});
  };

  const handleNewSite = () => {
    const fresh: SiteConfig = {
      id: `site-${Date.now()}`,
      name: 'New RF Site',
      location: '',
      notes: '',
      updatedAt: new Date().toISOString(),
      carriers: [
        {
          id: 'C1',
          label: 'L1800 C1',
          bandId: 'B3',
          tech: 'LTE',
          dlCentre: 1842.5,
          bandwidth: 20,
          ulCentre: 1747.5,
          ulBandwidth: 20,
          txPowerDbm: 46,
          systemType: 'OUTDOOR_PASSIVE_ANTENNA',
          pathGroup: 'Group A',
          sector: 'S1',
          noiseFigureDb: 3,
          enabled: true,
          isVictim: true,
          isAggressor: true,
          scsKHz: 15,
        },
      ],
      customVictims: buildOptionalVictims([]),
      customBands: [],
      pathRelations: {},
      settings: { ...DEFAULT_SETTINGS },
      customReferences: [],
    };
    setSite(fresh);
    setSelectedHitId(null);
    setSelectedProductId(null);
    setSelectedVictimId(null);
    setMatrixFilter(null);
    setOptimizerResult(null);
    setMasterPowerDeltaDb(0);
    setCarrierPowerDeltasDb({});
  };

  const handleSaveSite = () => {
    const updated = [site, ...savedSites.filter((s) => s.id !== site.id)].slice(0, 25);
    setSavedSites(updated);
    localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(updated));
  };

  const handleDeleteSavedSite = (id: string) => {
    const updated = savedSites.filter((s) => s.id !== id);
    setSavedSites(updated);
    localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(updated));
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as SiteConfig;
        if (!parsed || !Array.isArray(parsed.carriers)) {
          throw new Error('Invalid JSON format: missing carriers array.');
        }
        setSite({
          ...parsed,
          id: parsed.id || `site-${Date.now()}`,
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
          customBands: parsed.customBands ?? [],
          customVictims: parsed.customVictims ?? buildOptionalVictims([]),
          pathRelations: parsed.pathRelations ?? {},
          customReferences: parsed.customReferences ?? [],
          updatedAt: new Date().toISOString(),
        });
      } catch (err: unknown) {
        setImportError(err instanceof Error ? err.message : 'Failed to parse JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleRunOptimizer = (carrierId: string, stepMHz: number) => {
    if (workerRef.current) {
      setIsOptimizing(true);
      workerRef.current.postMessage({
        type: 'OPTIMIZE',
        requestId: ++optReqIdRef.current,
        targetCarrierId: carrierId,
        stepMHz,
        // Same power-tuned carriers as the dashboard, so the sweep matches what is on screen
        carriers: effectiveCarriers,
        customVictims: site.customVictims,
        customBands: site.customBands,
        pathRelations: site.pathRelations,
        settings: site.settings,
      });
    } else {
      const opt = sweepCarrierFrequency(
        carrierId,
        stepMHz,
        effectiveCarriers,
        site.customVictims,
        site.customBands,
        site.pathRelations,
        site.settings
      );
      setOptimizerResult(opt);
    }
  };

  const handleApplyOptimizerCentre = (carrierId: string, newCentreMHz: number) => {
    updateSite({
      carriers: site.carriers.map((c) => {
        if (c.id !== carrierId) return c;
        const nextUl =
          c.ulCentre !== undefined ? Number((c.ulCentre + (newCentreMHz - c.dlCentre)).toFixed(3)) : undefined;
        return { ...c, dlCentre: newCentreMHz, ulCentre: nextUl };
      }),
    });
  };

  const handleSelectProduct = (product: Product, matchingHit?: Hit) => {
    setSelectedProductId(product.id);
    if (matchingHit) {
      setSelectedHitId(matchingHit.id);
      setSelectedVictimId(matchingHit.victimId);
    }
  };

  const handleSelectHit = (hit: Hit) => {
    setSelectedHitId(hit.id);
    setSelectedProductId(hit.product.id);
    setSelectedVictimId(hit.victimId);
  };

  const handleNavigateToReferences = (refId?: string) => {
    setHighlightRefId(refId ?? null);
    setActiveView('REFERENCES');
  };

  const navItems: { id: NavView; label: string }[] = [
    { id: 'WORKBENCH', label: 'Workbench' },
    { id: 'SPECTRUM', label: 'Spectrum' },
    { id: 'MATRIX', label: 'Matrix & Optimizer' },
    { id: 'SETTINGS', label: 'Settings' },
    { id: 'REFERENCES', label: 'References' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-slate-100">
      {/* Top Navigation Bar (Strict 3-zone contract: Brand - 5 Nav Links - 1 Primary Action) */}
      <header className="no-print sticky top-0 z-40 bg-white/95 dark:bg-[#090E1A]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveView('WORKBENCH')}
            className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            PIM &amp; Inter-Band Analyzer
          </button>

          <nav className="flex items-center gap-5 sm:gap-7 overflow-x-auto text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeView === item.id
                    ? 'border-cyan-500 text-cyan-700 dark:text-cyan-400 font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </header>

      {/* Workspace Control & Persistence Bar (below header) */}
      <div className="no-print bg-white dark:bg-[#0B111E] border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Site Identity */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={site.name}
              onChange={(e) => updateSite({ name: e.target.value })}
              aria-label="Site Name"
              placeholder="Site Name / ID"
              className="font-semibold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-[#090F1D] border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1 w-48 focus:outline-none focus:border-cyan-500"
            />
            <input
              type="text"
              value={site.location}
              onChange={(e) => updateSite({ location: e.target.value })}
              aria-label="Site Location"
              placeholder="Location / Notes"
              className="text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#090F1D] border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1 w-44 focus:outline-none focus:border-cyan-500 hidden md:block"
            />

            {/* One-Click Presets */}
            <select
              value=""
              onChange={(e) => e.target.value && handleLoadPreset(e.target.value)}
              aria-label="Load site preset"
              className="bg-slate-50 dark:bg-[#090F1D] border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1 text-slate-700 dark:text-slate-200 cursor-pointer focus:outline-none focus:border-cyan-500"
            >
              <option value="">Load Preset...</option>
              {SITE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* Site Persistence + JSON + Theme Switch */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleNewSite}
              className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
              title="Create blank site"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
            <button
              type="button"
              onClick={handleSaveSite}
              className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
              title="Save site snapshot to browser storage"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>

            {/* Saved Sites Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSavedMenu((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Saved ({savedSites.length})</span>
              </button>
              {showSavedMenu && (
                <div className="absolute right-0 top-full mt-1 z-40 w-72 p-2.5 rounded-lg bg-white dark:bg-[#0E1626] border border-slate-300 dark:border-slate-700 shadow-xl space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500 px-1 pb-1 border-b border-slate-200 dark:border-slate-800">
                    Saved Sites (localStorage)
                  </div>
                  {savedSites.length === 0 ? (
                    <div className="text-[11px] text-slate-400 p-2">
                      No saved sites yet. Click Save to store the current site.
                    </div>
                  ) : (
                    savedSites.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSite(s);
                            setShowSavedMenu(false);
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="font-medium truncate text-slate-800 dark:text-slate-100">
                            {s.name}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {s.carriers.length} carriers
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedSite(s.id)}
                          className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                          title="Delete saved site"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => exportSiteJson(site)}
              className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
              title="Export site config and settings as JSON"
            >
              <Download className="w-3.5 h-3.5" />
              <span>JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
              title="Import site config JSON"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportJson}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
              aria-label="Toggle light or dark theme"
              title="Switch light / dark theme"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-700" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>

        {/* Analysis Order & Engine Controls Strip (Section 4.1) */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2 border-t border-slate-200/70 dark:border-slate-800/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <label htmlFor="max-order-slider" className="font-medium text-slate-600 dark:text-slate-300">
                Max Order:
              </label>
              <input
                id="max-order-slider"
                type="range"
                min={2}
                max={15}
                value={site.settings.maxOrder}
                onChange={(e) => updateSettings({ maxOrder: parseInt(e.target.value, 10) })}
                className="w-24 accent-cyan-500 cursor-pointer"
              />
              <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-400 w-5 tabular-nums">
                {site.settings.maxOrder}
              </span>
              <RefChip
                topic="imFormulas"
                customReferences={site.customReferences}
                onNavigateToReferences={handleNavigateToReferences}
              />
            </div>

            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={site.settings.includeHarmonics}
                onChange={(e) => updateSettings({ includeHarmonics: e.target.checked })}
                className="accent-cyan-500"
              />
              <span>Harmonics</span>
            </label>

            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={site.settings.includeEvenOrders}
                onChange={(e) => updateSettings({ includeEvenOrders: e.target.checked })}
                className="accent-cyan-500"
              />
              <span>Even orders</span>
            </label>

            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={site.settings.includeThreeTone}
                onChange={(e) => updateSettings({ includeThreeTone: e.target.checked })}
                className="accent-cyan-500"
              />
              <span>3-tone up to ord</span>
            </label>
            <select
              value={site.settings.maxThreeToneOrder}
              onChange={(e) => updateSettings({ maxThreeToneOrder: parseInt(e.target.value, 10) })}
              disabled={!site.settings.includeThreeTone}
              aria-label="Maximum 3-tone order"
              title="Highest order for 3-carrier products (also capped by Max Order)"
              className="bg-transparent border border-slate-200 dark:border-slate-700 rounded px-1 py-0.5 text-[11px] font-mono disabled:opacity-40"
            >
              {[3, 5, 7, 9].map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>

            <label
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer"
              title="Single wide carrier spreading into its own UL (intra-carrier odd orders). Untick to see cross-band PIM only."
            >
              <input
                type="checkbox"
                checked={site.settings.includeIntraCarrier}
                onChange={(e) => updateSettings({ includeIntraCarrier: e.target.checked })}
                className="accent-cyan-500"
              />
              <span>Self-spread</span>
            </label>

            <label
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer"
              title="Include all-positive 3-tone sums such as f1+f2+f3 (can land in n77 / n79)"
            >
              <input
                type="checkbox"
                checked={site.settings.includeThreeToneSum}
                onChange={(e) => updateSettings({ includeThreeToneSum: e.target.checked })}
                className="accent-cyan-500"
              />
              <span>3-tone sums</span>
            </label>

            <label
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer"
              title="TDD networks on this site are frame-synchronised: products from TDD carriers into TDD receivers are shown as INFO"
            >
              <input
                type="checkbox"
                checked={site.settings.tddSynchronized}
                onChange={(e) => updateSettings({ tddSynchronized: e.target.checked })}
                className="accent-cyan-500"
              />
              <span>TDD synchronised</span>
            </label>

            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={site.settings.checkFullBand}
                onChange={(e) => updateSettings({ checkFullBand: e.target.checked })}
                className="accent-cyan-500"
              />
              <span>Check full UL/TDD band</span>
            </label>

            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={site.settings.includeExternalPimScenario}
                onChange={(e) => updateSettings({ includeExternalPimScenario: e.target.checked })}
                className="accent-cyan-500"
              />
              <span>External PIM</span>
            </label>

            <div className="inline-flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Near-miss guard:</span>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={site.settings.nearMissGuardMHz}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v) && v >= 0) updateSettings({ nearMissGuardMHz: v });
                }}
                className="w-12 font-mono tabular-nums bg-slate-50 dark:bg-[#090F1D] border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-xs"
              />
              <span className="font-mono text-slate-400">MHz</span>
            </div>
          </div>

          {/* Calculation Progress Indicator */}
          {isComputing && (
            <div className="flex items-center gap-2 text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
              <div className="w-20 h-1.5 bg-slate-200 dark:bg-slate-800 rounded overflow-hidden">
                <div
                  className="h-full bg-cyan-500 transition-all duration-150"
                  style={{ width: `${computeProgress}%` }}
                />
              </div>
              <span>Computing...</span>
            </div>
          )}
        </div>
      </div>

      {importError && (
        <div className="no-print max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-3">
          <div className="px-3 py-2 rounded bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
            Import error: {importError}
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="no-print flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {activeView === 'WORKBENCH' && (
          <>
            <KpiSummaryStrip
              nominalCarriers={site.carriers}
              effectiveCarriers={effectiveCarriers}
              result={result}
              hasPowerOffset={hasPowerOffset}
            />

            <HarmonicsPowerChart
              carriers={effectiveCarriers}
              settings={site.settings}
              result={result}
              customReferences={site.customReferences}
              onSelectHit={handleSelectHit}
              onNavigateToReferences={handleNavigateToReferences}
            />

            <DedicatedVictimGrid
              result={result}
              carriers={effectiveCarriers}
              carrierDeltasDb={carrierPowerDeltasDb}
              onChangeCarrierDelta={(cid, db) =>
                setCarrierPowerDeltasDb((prev) => ({ ...prev, [cid]: db }))
              }
              onInspectVictimDetail={(vid) => {
                setSelectedVictimId(vid);
                setActiveView('SPECTRUM');
              }}
            />

            <PowerSensitivityPanel
              nominalCarriers={site.carriers}
              masterDeltaDb={masterPowerDeltaDb}
              carrierDeltasDb={carrierPowerDeltasDb}
              settings={site.settings}
              result={result}
              onChangeMasterDelta={setMasterPowerDeltaDb}
              onChangeCarrierDelta={(cid, db) =>
                setCarrierPowerDeltasDb((prev) => ({ ...prev, [cid]: db }))
              }
              onResetDeltas={() => {
                setMasterPowerDeltaDb(0);
                setCarrierPowerDeltasDb({});
              }}
              onApplyDeltasToSite={() => {
                updateSite({ carriers: effectiveCarriers });
                setMasterPowerDeltaDb(0);
                setCarrierPowerDeltasDb({});
              }}
              onChangeIm3RefDbc={(im3RefDbc) => {
                // Only the system types used on this site; others keep their own calibration
                const types = new Set(site.carriers.filter((c) => c.enabled).map((c) => c.systemType));
                const next = { ...site.settings.im3RefDbcBySystem };
                for (const t of types) next[t] = im3RefDbc;
                updateSettings({ im3RefDbcBySystem: next });
              }}
            />

            <PortAllocationPanel
              carriers={site.carriers}
              effectiveCarriers={effectiveCarriers}
              settings={site.settings}
              onChangeCarriers={(carriers: Carrier[]) => updateSite({ carriers })}
              onChangeCrossPortIsolation={(isoDb) =>
                updateSettings({
                  isolationDb: {
                    ...site.settings.isolationDb,
                    SAME_ANTENNA_DIFF_PORT: isoDb,
                  },
                })
              }
            />

            <CarrierTable
              carriers={site.carriers}
              customVictims={site.customVictims}
              customBands={site.customBands}
              pathRelations={site.pathRelations}
              defaultNfBySystem={site.settings.defaultNfBySystem}
              customReferences={site.customReferences}
              effectivePowerByCarrierId={effectivePowerByCarrierId}
              victimImpactByCarrierId={victimImpactByCarrierId}
              onChangeCarriers={(carriers: Carrier[]) => updateSite({ carriers })}
              onChangeCustomVictims={(customVictims: CustomVictim[]) => updateSite({ customVictims })}
              onAddCustomBand={(band: BandDef) =>
                updateSite({ customBands: [...site.customBands, band] })
              }
              onChangePathRelation={(pairKey: string, rel: PathRelationType) =>
                updateSite({ pathRelations: { ...site.pathRelations, [pairKey]: rel } })
              }
              onNavigateToReferences={handleNavigateToReferences}
            />

            <OverviewSpectrumChart
              carriers={effectiveCarriers}
              customBands={site.customBands}
              result={result}
              selectedHitId={selectedHitId}
              selectedProductId={selectedProductId}
              customReferences={site.customReferences}
              onSelectProduct={handleSelectProduct}
              onSelectVictim={(vid) => {
                setSelectedVictimId(vid);
              }}
              onNavigateToReferences={handleNavigateToReferences}
            />

            <ResultsDashboard
              siteName={site.name}
              result={result}
              selectedHitId={selectedHitId}
              matrixFilter={matrixFilter}
              aiAvailable={aiAvailable}
              customReferences={site.customReferences}
              onClearMatrixFilter={() => setMatrixFilter(null)}
              onSelectHit={handleSelectHit}
              onSelectVictim={(vid) => {
                setSelectedVictimId(vid);
                setActiveView('SPECTRUM');
              }}
              onOpenOptimizer={() => setActiveView('MATRIX')}
              onNavigateToReferences={handleNavigateToReferences}
            />
          </>
        )}

        {activeView === 'SPECTRUM' && (
          <>
            <HarmonicsPowerChart
              carriers={effectiveCarriers}
              settings={site.settings}
              result={result}
              customReferences={site.customReferences}
              onSelectHit={handleSelectHit}
              onNavigateToReferences={handleNavigateToReferences}
            />

            <DedicatedVictimGrid
              result={result}
              carriers={effectiveCarriers}
              carrierDeltasDb={carrierPowerDeltasDb}
              onChangeCarrierDelta={(cid, db) =>
                setCarrierPowerDeltasDb((prev) => ({ ...prev, [cid]: db }))
              }
              onInspectVictimDetail={(vid) => setSelectedVictimId(vid)}
            />

            <OverviewSpectrumChart
              carriers={effectiveCarriers}
              customBands={site.customBands}
              result={result}
              selectedHitId={selectedHitId}
              selectedProductId={selectedProductId}
              customReferences={site.customReferences}
              onSelectProduct={handleSelectProduct}
              onSelectVictim={(vid) => setSelectedVictimId(vid)}
              onNavigateToReferences={handleNavigateToReferences}
            />

            <VictimDetailChart
              result={result}
              carriers={effectiveCarriers}
              selectedVictimId={selectedVictimId}
              customReferences={site.customReferences}
              onSelectVictim={(vid) => setSelectedVictimId(vid)}
              onNavigateToReferences={handleNavigateToReferences}
            />

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPsdChart}
                    onChange={(e) => setShowPsdChart(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  <span>Show Optional Power Spectral Density (dBm/MHz) View</span>
                </label>
              </div>
              {showPsdChart && (
                <PsdViewChart
                  carriers={effectiveCarriers}
                  result={result}
                  customReferences={site.customReferences}
                  onNavigateToReferences={handleNavigateToReferences}
                />
              )}
            </div>
          </>
        )}

        {activeView === 'MATRIX' && (
          <>
            <InterferenceMatrix
              result={result}
              onFilterByCell={(aggressorKey, victimId) => {
                setMatrixFilter({ aggressorKey, victimId });
                setActiveView('WORKBENCH');
              }}
            />

            <CarrierOptimizer
              carriers={site.carriers}
              optimizerResult={optimizerResult}
              isRunning={isOptimizing}
              onRunSweep={handleRunOptimizer}
              onApplyCentre={handleApplyOptimizerCentre}
            />
          </>
        )}

        {activeView === 'SETTINGS' && (
          <SettingsPanel
            settings={site.settings}
            customReferences={site.customReferences}
            onChange={(settings) => updateSite({ settings })}
            onNavigateToReferences={handleNavigateToReferences}
          />
        )}

        {activeView === 'REFERENCES' && (
          <ReferencesPage
            customReferences={site.customReferences}
            highlightRefId={highlightRefId}
            onChangeCustomReferences={(customReferences: CustomReference[]) =>
              updateSite({ customReferences })
            }
          />
        )}
      </main>

      {/* Print / PDF Report Container */}
      <PrintReportView site={site} result={result} />

      {/* Quiet Engineering Footer Disclaimer (Section 10) */}
      <footer className="no-print border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090E1A]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <p>
            Frequency overlap results are exact. PIM power and desense values are planning estimates based on editable reference levels and do not replace on-site PIM testing (IEC 62037) or vendor specifications.
          </p>
          <button
            type="button"
            onClick={() => handleNavigateToReferences()}
            className="font-mono text-cyan-700 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            3GPP / ITU-R / IEC References
          </button>
        </div>
      </footer>
    </div>
  );
}
