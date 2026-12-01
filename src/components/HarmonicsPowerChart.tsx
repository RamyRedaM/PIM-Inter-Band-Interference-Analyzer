import React, { useMemo, useRef, useState } from 'react';
import { Crosshair, Download, RotateCcw, Target, ZoomIn, ZoomOut } from 'lucide-react';
import {
  AnalysisResult,
  AnalysisSettings,
  Carrier,
  CustomReference,
  Hit,
} from '../data/types';
import { computeProductPowerDbm } from '../engine/pimEngine';
import { exportSvgElement } from '../utils/exportUtils';
import { RefChip } from './RefChip';

interface HarmonicsPowerChartProps {
  carriers: Carrier[];
  settings: AnalysisSettings;
  result: AnalysisResult;
  customReferences: CustomReference[];
  onSelectHit?: (hit: Hit) => void;
  onNavigateToReferences: (refId?: string) => void;
}

interface SpectralPeak {
  id: string;
  carrierId: string;
  carrierLabel: string;
  bandId: string;
  tech: string;
  order: number;
  kind: 'FUNDAMENTAL' | 'HARMONIC' | 'IM';
  formula: string;
  centreMHz: number;
  lowMHz: number;
  highMHz: number;
  baseBandwidthMHz: number;
  spanMHz: number;
  powerDbm: number;
  relToFundDbc: number | null;
  hittingVictims: { name: string; desenseDb: number; hit: Hit }[];
}

const ORDER_COLORS: Record<number, string> = {
  1: '#3b82f6', // 1st order (Carrier Fundamental) - calibrated blue
  2: '#a855f7', // 2nd harmonic - purple
  3: '#ec4899', // 3rd harmonic - magenta
  4: '#f59e0b', // 4th harmonic - amber
  5: '#f97316', // 5th harmonic - orange
  6: '#14b8a6', // 6th harmonic - teal
  7: '#eab308', // 7th harmonic - yellow
};

function getOrderColor(order: number, kind: SpectralPeak['kind']): string {
  if (kind === 'IM') {
    if (order === 3) return '#e11d48';
    if (order === 5) return '#d97706';
    if (order >= 7) return '#7c3aed';
    return '#ef4444';
  }
  return ORDER_COLORS[order] ?? '#94a3b8';
}

function ordinalShort(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function formatBw(bw: number): string {
  return Number.isInteger(bw) ? `${bw}` : bw.toFixed(1);
}

export const HarmonicsPowerChart: React.FC<HarmonicsPowerChartProps> = ({
  carriers,
  settings,
  result,
  customReferences,
  onSelectHit,
  onNavigateToReferences,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);

  const enabledCarriers = useMemo(
    () => carriers.filter((c) => c.enabled),
    [carriers]
  );

  const [selectedCarrierId, setSelectedCarrierId] = useState<string>('ALL');
  const [scaleMode, setScaleMode] = useState<'LINEAR' | 'LOG'>('LINEAR');
  const [showEnvelope, setShowEnvelope] = useState(true);
  const [showIm3, setShowIm3] = useState(true);
  const [showIm5, setShowIm5] = useState(false);
  const [showIm7Plus, setShowIm7Plus] = useState(false);
  const [showVictimBands, setShowVictimBands] = useState(true);
  const [showBwBrackets, setShowBwBrackets] = useState(true);
  const [ladderCarrierId, setLadderCarrierId] = useState<string | null>(null);
  const [hoveredPeak, setHoveredPeak] = useState<{
    peak: SpectralPeak;
    x: number;
    y: number;
  } | null>(null);

  // Interactive Spectrum Analyzer Crosshair Marker
  const [marker, setMarker] = useState<{
    freqMHz: number;
    dbm: number;
    label?: string;
    pinned?: boolean;
  } | null>(null);

  // Drag-to-zoom state
  const [dragRange, setDragRange] = useState<{ startX: number; currentX: number } | null>(null);

  const carrierMap = useMemo(
    () => new Map<string, Carrier>(carriers.map((c) => [c.id, c])),
    [carriers]
  );

  const hitsByProductId = useMemo(() => {
    const map = new Map<string, Hit[]>();
    for (const h of result.hits) {
      if (h.overlapMHz <= 0 || h.isSelfTdd || h.isExternalScenario) continue;
      const arr = map.get(h.product.id) ?? [];
      arr.push(h);
      map.set(h.product.id, arr);
    }
    return map;
  }, [result.hits]);

  const effectiveCarrierId = useMemo(() => {
    if (selectedCarrierId === 'ALL') return 'ALL';
    return enabledCarriers.some((c) => c.id === selectedCarrierId)
      ? selectedCarrierId
      : 'ALL';
  }, [selectedCarrierId, enabledCarriers]);

  // Build 1st order carriers (with exact channel BW) + 2nd..Nth harmonics (with expanded k*BW)
  const { peaks, carrierEnvelopes, activeMaxOrder } = useMemo(() => {
    const list: SpectralPeak[] = [];
    const targetCarriers =
      effectiveCarrierId === 'ALL'
        ? enabledCarriers
        : enabledCarriers.filter((c) => c.id === effectiveCarrierId);

    // 1st order Carriers with full channel bandwidth
    for (const c of targetCarriers) {
      list.push({
        id: `fund-${c.id}`,
        carrierId: c.id,
        carrierLabel: c.label,
        bandId: c.bandId,
        tech: c.tech,
        order: 1,
        kind: 'FUNDAMENTAL',
        formula: `Carrier ${c.id} (${c.label} · ${formatBw(c.bandwidth)} MHz BW)`,
        centreMHz: c.dlCentre,
        lowMHz: c.dlCentre - c.bandwidth / 2,
        highMHz: c.dlCentre + c.bandwidth / 2,
        baseBandwidthMHz: c.bandwidth,
        spanMHz: c.bandwidth,
        powerDbm: c.txPowerDbm,
        relToFundDbc: 0,
        hittingVictims: [],
      });
    }

    const targetIds = new Set(targetCarriers.map((c) => c.id));

    // 2nd .. Nth order harmonics from engine products
    for (const p of result.products) {
      if (p.type === 'HARMONIC') {
        const cid = p.terms[0]?.carrierId;
        if (!cid || !targetIds.has(cid)) continue;
        const srcCarrier = carrierMap.get(cid);
        const { pGenDbm } = computeProductPowerDbm(p, carrierMap, settings, false);
        const hits = hitsByProductId.get(p.id) ?? [];
        list.push({
          id: p.id,
          carrierId: cid,
          carrierLabel: srcCarrier?.label ?? cid,
          bandId: srcCarrier?.bandId ?? '',
          tech: srcCarrier?.tech ?? '',
          order: p.order,
          kind: 'HARMONIC',
          formula: p.formula,
          centreMHz: p.centre,
          lowMHz: p.low,
          highMHz: p.high,
          baseBandwidthMHz: srcCarrier?.bandwidth ?? p.span / Math.max(1, p.order),
          spanMHz: p.span,
          powerDbm: pGenDbm,
          relToFundDbc: srcCarrier ? pGenDbm - srcCarrier.txPowerDbm : null,
          hittingVictims: hits.map((h) => ({
            name: h.victimName,
            desenseDb: h.desenseDb,
            hit: h,
          })),
        });
      } else if (p.type === 'IM2TONE' || p.type === 'IM3TONE') {
        const orderAllowed =
          (p.order === 3 && showIm3) ||
          (p.order === 5 && showIm5) ||
          (p.order >= 7 && showIm7Plus) ||
          (p.order === 2 && showIm3);
        if (!orderAllowed) continue;
        const hits = hitsByProductId.get(p.id) ?? [];
        if (hits.length === 0) continue;
        if (
          effectiveCarrierId !== 'ALL' &&
          !p.terms.some((t) => t.carrierId === effectiveCarrierId)
        ) {
          continue;
        }
        const { pGenDbm } = computeProductPowerDbm(p, carrierMap, settings, false);
        list.push({
          id: p.id,
          carrierId: p.terms[0]?.carrierId ?? '',
          carrierLabel: p.formula,
          bandId: '',
          tech: 'IM',
          order: p.order,
          kind: 'IM',
          formula: p.formula,
          centreMHz: p.centre,
          lowMHz: p.low,
          highMHz: p.high,
          baseBandwidthMHz: p.span,
          spanMHz: p.span,
          powerDbm: pGenDbm,
          relToFundDbc: null,
          hittingVictims: hits.map((h) => ({
            name: h.victimName,
            desenseDb: h.desenseDb,
            hit: h,
          })),
        });
      }
    }

    // Group 1st (Carrier) .. Nth harmonic envelopes per carrier
    const envMap = new Map<string, SpectralPeak[]>();
    let maxOrd = 1;
    for (const pk of list) {
      if (pk.kind === 'FUNDAMENTAL' || pk.kind === 'HARMONIC') {
        maxOrd = Math.max(maxOrd, pk.order);
        const arr = envMap.get(pk.carrierId) ?? [];
        arr.push(pk);
        envMap.set(pk.carrierId, arr);
      }
    }
    for (const arr of envMap.values()) {
      arr.sort((a, b) => a.order - b.order);
    }

    return {
      peaks: list,
      carrierEnvelopes: Array.from(envMap.entries()).map(([carrierId, items]) => ({
        carrierId,
        carrierLabel: items[0]?.carrierLabel ?? carrierId,
        bandId: items[0]?.bandId ?? '',
        bandwidthMHz: items[0]?.baseBandwidthMHz ?? 0,
        txPowerDbm: items[0]?.powerDbm ?? 43,
        items,
      })),
      activeMaxOrder: maxOrd,
    };
  }, [
    enabledCarriers,
    effectiveCarrierId,
    result.products,
    carrierMap,
    settings,
    hitsByProductId,
    showIm3,
    showIm5,
    showIm7Plus,
  ]);

  const jammedVictimIds = useMemo(() => {
    const set = new Set<string>();
    for (const h of result.hits) {
      if (h.overlapMHz > 0 && !h.isSelfTdd && !h.isExternalScenario) {
        set.add(h.victimId);
      }
    }
    return set;
  }, [result.hits]);

  const worstDirectHit = useMemo(() => {
    const active = result.hits.filter(
      (h) => h.overlapMHz > 0 && !h.isSelfTdd && !h.isExternalScenario
    );
    return [...active].sort((a, b) => b.desenseDb - a.desenseDb)[0] ?? null;
  }, [result.hits]);

  // Axis bounds (X = Spectrum MHz, Y = Power Level dBm)
  const autoFreqBounds = useMemo(() => {
    let minF = Infinity;
    let maxF = -Infinity;
    for (const pk of peaks) {
      minF = Math.min(minF, pk.lowMHz);
      maxF = Math.max(maxF, pk.highMHz);
    }
    if (showVictimBands) {
      for (const v of result.victims) {
        if (v.high <= maxF * 1.15) {
          minF = Math.min(minF, v.low);
          maxF = Math.max(maxF, v.high);
        }
      }
    }
    if (!Number.isFinite(minF) || !Number.isFinite(maxF) || maxF <= minF) {
      return { min: 500, max: 14000 };
    }
    const pad = Math.max(120, (maxF - minF) * 0.06);
    return {
      min: Math.max(50, Math.floor((minF - pad) / 50) * 50),
      max: Math.ceil((maxF + pad) / 50) * 50,
    };
  }, [peaks, result.victims, showVictimBands]);

  // Carriers Band zoom window (focuses on all Carriers + in-band/low harmonics so channel BW is wide & legible)
  const carriersBandRange = useMemo<[number, number]>(() => {
    let minF = Infinity;
    let maxF = -Infinity;
    for (const pk of peaks) {
      if (pk.kind === 'FUNDAMENTAL') {
        minF = Math.min(minF, pk.lowMHz);
        maxF = Math.max(maxF, pk.highMHz);
      }
    }
    if (showVictimBands) {
      for (const v of result.victims) {
        if (v.high <= maxF * 1.2) {
          minF = Math.min(minF, v.low);
          maxF = Math.max(maxF, v.high);
        }
      }
    }
    if (!Number.isFinite(minF) || !Number.isFinite(maxF) || maxF <= minF) {
      return [600, 4200];
    }
    const pad = Math.max(120, (maxF - minF) * 0.12);
    return [
      Math.max(50, Math.floor((minF - pad) / 50) * 50),
      Math.ceil((maxF + pad) / 50) * 50,
    ];
  }, [peaks, result.victims, showVictimBands]);

  const [manualRange, setManualRange] = useState<[number, number] | null>(null);
  const [xMin, xMax] = manualRange ?? [autoFreqBounds.min, autoFreqBounds.max];

  const { yMin, yMax } = useMemo(() => {
    let minP = -140;
    let maxP = 60;
    for (const pk of peaks) {
      minP = Math.min(minP, pk.powerDbm - 15);
      maxP = Math.max(maxP, pk.powerDbm + 14);
    }
    for (const v of result.victims) {
      minP = Math.min(minP, v.noiseFloorDbm - 15);
    }
    return {
      yMin: Math.max(-220, Math.floor(minP / 20) * 20),
      yMax: Math.ceil(maxP / 10) * 10,
    };
  }, [peaks, result.victims]);

  // SVG Layout
  const svgW = 1120;
  const svgH = 415;
  const padL = 74;
  const padR = 28;
  const padT = 30;
  const padB = 48;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const freqToX = (f: number): number => {
    if (scaleMode === 'LOG') {
      const sMin = Math.max(1, xMin);
      const sMax = Math.max(sMin + 1, xMax);
      const sF = Math.max(sMin, Math.min(sMax, f));
      const frac =
        (Math.log10(sF) - Math.log10(sMin)) / (Math.log10(sMax) - Math.log10(sMin));
      return padL + frac * plotW;
    }
    return padL + ((f - xMin) / Math.max(1e-6, xMax - xMin)) * plotW;
  };

  const xToFreq = (x: number): number => {
    const frac = Math.max(0, Math.min(1, (x - padL) / plotW));
    if (scaleMode === 'LOG') {
      const sMin = Math.max(1, xMin);
      const sMax = Math.max(sMin + 1, xMax);
      return Math.pow(10, Math.log10(sMin) + frac * (Math.log10(sMax) - Math.log10(sMin)));
    }
    return xMin + frac * (xMax - xMin);
  };

  const pwrToY = (dbm: number): number => {
    const clamped = Math.max(yMin, Math.min(yMax, dbm));
    const frac = (clamped - yMin) / Math.max(1e-6, yMax - yMin);
    return padT + plotH - frac * plotH;
  };

  const getSvgCoords = (clientX: number, clientY: number): { sx: number; sy: number } => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { sx: padL, sy: padT };
    return {
      sx: ((clientX - rect.left) / rect.width) * svgW,
      sy: ((clientY - rect.top) / rect.height) * svgH,
    };
  };

  const yToPwr = (y: number): number => {
    const frac = Math.max(0, Math.min(1, (padT + plotH - y) / plotH));
    return yMin + frac * (yMax - yMin);
  };

  const handleZoomStep = (factor: number) => {
    const span = xMax - xMin;
    const center = (xMin + xMax) / 2;
    const newSpan = Math.max(20, Math.min(autoFreqBounds.max - autoFreqBounds.min, span * factor));
    const nextMin = Math.max(20, center - newSpan / 2);
    const nextMax = nextMin + newSpan;
    setManualRange([Math.round(nextMin * 10) / 10, Math.round(nextMax * 10) / 10]);
  };

  const handleZoomWorstVictim = () => {
    if (!worstDirectHit) return;
    const bw = Math.max(5, worstDirectHit.victimHigh - worstDirectHit.victimLow);
    const pad = Math.max(15, bw * 1.25);
    setManualRange([
      Math.max(20, Math.round((worstDirectHit.victimLow - pad) * 10) / 10),
      Math.round((worstDirectHit.victimHigh + pad) * 10) / 10,
    ]);
  };

  const handlePeakSearch = () => {
    const nonFund = peaks.filter((p) => p.kind !== 'FUNDAMENTAL');
    const hitting = nonFund.filter((p) => p.hittingVictims.length > 0);
    const pool = hitting.length > 0 ? hitting : nonFund.length > 0 ? nonFund : peaks;
    if (pool.length === 0) return;
    const top = [...pool].sort((a, b) => b.powerDbm - a.powerDbm)[0];
    setMarker({
      freqMHz: top.centreMHz,
      dbm: top.powerDbm,
      label: `${top.formula} (${top.powerDbm.toFixed(1)} dBm)`,
      pinned: true,
    });
  };

  // X Ticks (Spectrum MHz)
  const xTicks = useMemo(() => {
    const count = 8;
    const ticks: number[] = [];
    if (scaleMode === 'LOG') {
      const lMin = Math.log10(Math.max(1, xMin));
      const lMax = Math.log10(Math.max(2, xMax));
      for (let i = 0; i <= count; i++) {
        ticks.push(Math.round(Math.pow(10, lMin + ((lMax - lMin) * i) / count)));
      }
    } else {
      const span = xMax - xMin;
      const rawStep = span / count;
      const mag = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 0.1))));
      const step = Math.ceil(rawStep / mag) * mag;
      const first = Math.ceil(xMin / step) * step;
      for (let f = first; f <= xMax + 1e-6; f += step) {
        ticks.push(Math.round(f * 10) / 10);
      }
    }
    return ticks;
  }, [xMin, xMax, scaleMode]);

  // Y Ticks (Power Level dBm)
  const yTicks = useMemo(() => {
    const ticks: number[] = [];
    const step = yMax - yMin > 180 ? 30 : 20;
    const start = Math.ceil(yMin / step) * step;
    for (let p = start; p <= yMax + 1e-6; p += step) {
      ticks.push(p);
    }
    return ticks;
  }, [yMin, yMax]);

  // Order ladder summary for the selected carrier (or active ladder tab when ALL)
  const ladderEnvelope = useMemo(() => {
    if (carrierEnvelopes.length === 0) return null;
    if (effectiveCarrierId !== 'ALL') {
      return carrierEnvelopes.find((e) => e.carrierId === effectiveCarrierId) ?? carrierEnvelopes[0];
    }
    if (ladderCarrierId) {
      const found = carrierEnvelopes.find((e) => e.carrierId === ladderCarrierId);
      if (found) return found;
    }
    return carrierEnvelopes[0];
  }, [carrierEnvelopes, effectiveCarrierId, ladderCarrierId]);

  // Collision-filtered peak labels (prioritize Carriers 1st, hitting harmonics, then lower orders)
  const visibleLabelIds = useMemo(() => {
    const shown = new Set<string>();
    const placed: { x: number; y: number }[] = [];
    const sorted = [...peaks].sort((a, b) => {
      const aHit = a.hittingVictims.length > 0 ? 0 : 1;
      const bHit = b.hittingVictims.length > 0 ? 0 : 1;
      if (aHit !== bHit) return aHit - bHit;
      return a.order - b.order;
    });
    for (const pk of sorted) {
      if (pk.highMHz < xMin || pk.lowMHz > xMax) continue;
      const cx =
        scaleMode === 'LOG'
          ? padL +
            ((Math.log10(Math.max(Math.max(1, xMin), Math.min(Math.max(2, xMax), pk.centreMHz))) -
              Math.log10(Math.max(1, xMin))) /
              Math.max(1e-6, Math.log10(Math.max(2, xMax)) - Math.log10(Math.max(1, xMin)))) *
              plotW
          : padL + ((pk.centreMHz - xMin) / Math.max(1e-6, xMax - xMin)) * plotW;
      const clampedP = Math.max(yMin, Math.min(yMax, pk.powerDbm));
      const topY = padT + plotH - ((clampedP - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;
      const collides = placed.some(
        (pt) => Math.abs(pt.x - cx) < 68 && Math.abs(pt.y - topY) < 28
      );
      if (!collides) {
        shown.add(pk.id);
        placed.push({ x: cx, y: topY });
      }
    }
    return shown;
  }, [peaks, xMin, xMax, yMin, yMax, scaleMode, padL, plotW, padT, plotH]);

  const maxLadderSpan = useMemo(() => {
    if (!ladderEnvelope) return 1;
    return Math.max(1, ...ladderEnvelope.items.map((i) => i.spanMHz));
  }, [ladderEnvelope]);

  return (
    <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      {/* Header & Controls */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Harmonics Power Level vs. Frequency Spectrum (dBm vs. MHz): Carriers (BW) vs. Harmonics
          </h3>
          <RefChip
            topic="harmonics"
            customReferences={customReferences}
            onNavigateToReferences={onNavigateToReferences}
            label="Harmonics Ref"
          />
          <RefChip
            topic="pimRefLevels"
            customReferences={customReferences}
            onNavigateToReferences={onNavigateToReferences}
            label="Power Model Ref"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Carrier selector */}
          <select
            value={effectiveCarrierId}
            onChange={(e) => {
              setSelectedCarrierId(e.target.value);
              setManualRange(null);
            }}
            aria-label="Filter carriers and harmonics"
            className="bg-slate-50 dark:bg-[#090F1D] border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-900 dark:text-slate-100"
          >
            <option value="ALL">All Carriers ({enabledCarriers.length})</option>
            {enabledCarriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id}: {c.label} · {formatBw(c.bandwidth)} MHz BW ({c.dlCentre} MHz, {c.txPowerDbm} dBm)
              </option>
            ))}
          </select>

          {/* Span Focus Presets */}
          <div className="inline-flex items-center p-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setManualRange(null)}
              className={`px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer ${
                manualRange === null
                  ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-400 font-semibold'
                  : 'text-slate-500'
              }`}
            >
              Full Span
            </button>
            <button
              type="button"
              onClick={() => setManualRange(carriersBandRange)}
              className={`px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer ${
                manualRange !== null &&
                manualRange[0] === carriersBandRange[0] &&
                manualRange[1] === carriersBandRange[1]
                  ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-400 font-semibold'
                  : 'text-slate-500'
              }`}
            >
              Carriers Band
            </button>
          </div>

          {/* Linear / Log toggle */}
          <div className="inline-flex items-center p-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setScaleMode('LINEAR')}
              className={`px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer ${
                scaleMode === 'LINEAR'
                  ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-400 font-semibold'
                  : 'text-slate-500'
              }`}
            >
              Linear MHz
            </button>
            <button
              type="button"
              onClick={() => setScaleMode('LOG')}
              className={`px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer ${
                scaleMode === 'LOG'
                  ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-400 font-semibold'
                  : 'text-slate-500'
              }`}
            >
              Log MHz
            </button>
          </div>

          <button
            type="button"
            onClick={handleZoomWorstVictim}
            disabled={!worstDirectHit}
            title="Zoom directly into the worst jammed Victim RX channel"
            className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-rose-500 disabled:opacity-40 cursor-pointer"
          >
            <Target className="w-3 h-3 text-rose-500" /> Zoom Victim RX
          </button>

          <button
            type="button"
            onClick={handlePeakSearch}
            title="Snap Marker 1 to the strongest PIM or harmonic peak"
            className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
          >
            <Crosshair className="w-3 h-3 text-cyan-500" /> Peak Search
          </button>

          <button
            type="button"
            onClick={() => handleZoomStep(0.5)}
            title="Zoom in frequency axis"
            className="inline-flex items-center px-1.5 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep(2)}
            title="Zoom out frequency axis"
            className="inline-flex items-center px-1.5 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          {manualRange && (
            <button
              type="button"
              onClick={() => setManualRange(null)}
              className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          )}

          <button
            type="button"
            onClick={() => exportSvgElement(svgRef.current, 'harmonics_power_vs_spectrum', 'svg')}
            className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
          >
            <Download className="w-3 h-3" /> SVG
          </button>
          <button
            type="button"
            onClick={() => exportSvgElement(svgRef.current, 'harmonics_power_vs_spectrum', 'png')}
            className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
          >
            <Download className="w-3 h-3" /> PNG
          </button>
        </div>
      </div>

      {/* Legend & Overlays Bar */}
      <div className="px-4 py-2 bg-slate-50/80 dark:bg-[#0A101E] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3 font-mono">
          {Array.from({ length: Math.min(activeMaxOrder, 7) }, (_, i) => i + 1).map((ord) => (
            <span key={ord} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{
                  backgroundColor: getOrderColor(ord, ord === 1 ? 'FUNDAMENTAL' : 'HARMONIC'),
                  border: ord === 1 ? '1px solid #93c5fd' : undefined,
                }}
              />
              <span>
                {ord === 1 ? '1st Carrier (1x BW)' : `${ordinalShort(ord)} Harm (${ord}x BW)`}
              </span>
            </span>
          ))}
          {activeMaxOrder > 7 && (
            <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <span className="w-2.5 h-2.5 rounded-xs inline-block bg-slate-400" />
              <span>8th-{ordinalShort(activeMaxOrder)}</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 font-mono">
            <span className="text-slate-400">Hitting IM:</span>
            <label className="inline-flex items-center gap-1 cursor-pointer text-rose-600 dark:text-rose-400 font-semibold">
              <input
                type="checkbox"
                checked={showIm3}
                onChange={(e) => setShowIm3(e.target.checked)}
                className="accent-rose-500"
              />
              <span>IM3</span>
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer text-amber-600 dark:text-amber-400 font-semibold">
              <input
                type="checkbox"
                checked={showIm5}
                onChange={(e) => setShowIm5(e.target.checked)}
                className="accent-amber-500"
              />
              <span>IM5</span>
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer text-purple-600 dark:text-purple-400 font-semibold">
              <input
                type="checkbox"
                checked={showIm7Plus}
                onChange={(e) => setShowIm7Plus(e.target.checked)}
                className="accent-purple-500"
              />
              <span>IM7+</span>
            </label>
          </div>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showBwBrackets}
              onChange={(e) => setShowBwBrackets(e.target.checked)}
              className="accent-blue-500"
            />
            <span>BW callouts</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showEnvelope}
              onChange={(e) => setShowEnvelope(e.target.checked)}
              className="accent-cyan-500"
            />
            <span>Roll-off envelope</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showVictimBands}
              onChange={(e) => setShowVictimBands(e.target.checked)}
              className="accent-emerald-500"
            />
            <span>Victim Rx BW</span>
          </label>
        </div>
      </div>

      {/* Main Spectrum Analyzer SVG (Y = Power dBm, X = Spectrum MHz) */}
      <div className="relative overflow-x-auto select-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full min-w-[820px] h-auto block cursor-crosshair bg-white dark:bg-[#090F1C]"
          onMouseDown={(e) => {
            const { sx } = getSvgCoords(e.clientX, e.clientY);
            if (sx >= padL && sx <= padL + plotW) {
              setDragRange({ startX: sx, currentX: sx });
            }
          }}
          onMouseMove={(e) => {
            const { sx, sy } = getSvgCoords(e.clientX, e.clientY);
            if (sx >= padL && sx <= padL + plotW && sy >= padT && sy <= padT + plotH) {
              setMarker({
                freqMHz: xToFreq(sx),
                dbm: yToPwr(sy),
                pinned: false,
              });
            }
            if (dragRange) {
              const clampedX = Math.max(padL, Math.min(padL + plotW, sx));
              setDragRange({ ...dragRange, currentX: clampedX });
            }
          }}
          onMouseUp={() => {
            if (dragRange && Math.abs(dragRange.currentX - dragRange.startX) > 12) {
              const f1 = xToFreq(Math.min(dragRange.startX, dragRange.currentX));
              const f2 = xToFreq(Math.max(dragRange.startX, dragRange.currentX));
              if (f2 - f1 >= 5) {
                setManualRange([Math.round(f1 * 10) / 10, Math.round(f2 * 10) / 10]);
              }
            }
            setDragRange(null);
          }}
          onMouseLeave={() => {
            setHoveredPeak(null);
            setDragRange(null);
            setMarker((prev) => (prev?.pinned ? prev : null));
          }}
        >
          <defs>
            <clipPath id="harm-power-clip">
              <rect x={padL} y={padT} width={plotW} height={plotH} />
            </clipPath>
            <pattern
              id="carrier-bw-hatch"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line x1="0" y1="0" x2="0" y2="6" stroke="#60a5fa" strokeOpacity="0.32" strokeWidth="1.5" />
            </pattern>
          </defs>

          {/* Plot Background */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            className="fill-slate-50/50 dark:fill-[#070C17]"
          />

          {/* Horizontal Y-Axis Gridlines (Power Level dBm) */}
          {yTicks.map((p) => {
            const y = pwrToY(p);
            const isZero = p === 0;
            return (
              <g key={p}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  className={
                    isZero
                      ? 'stroke-slate-400/60 dark:stroke-slate-600'
                      : 'stroke-slate-200/80 dark:stroke-slate-800/80'
                  }
                  strokeDasharray={isZero ? undefined : '2 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
                >
                  {p > 0 ? `+${p}` : p}
                </text>
              </g>
            );
          })}

          {/* Vertical X-Axis Gridlines (Frequency Spectrum MHz) */}
          {xTicks.map((f) => {
            const x = freqToX(f);
            if (x < padL || x > padL + plotW) return null;
            return (
              <g key={f}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  className="stroke-slate-200/70 dark:stroke-slate-800/70"
                  strokeDasharray="2 3"
                />
                <text
                  x={x}
                  y={padT + plotH + 16}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
                >
                  {f}
                </text>
              </g>
            );
          })}

          {/* Axis Titles */}
          <text
            x={16}
            y={padT + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${padT + plotH / 2})`}
            className="fill-slate-600 dark:fill-slate-300 font-mono text-[11px] font-semibold"
          >
            Power Level (dBm)
          </text>
          <text
            x={padL + plotW / 2}
            y={svgH - 8}
            textAnchor="middle"
            className="fill-slate-600 dark:fill-slate-300 font-mono text-[11px] font-semibold"
          >
            Frequency Spectrum (MHz) · Drag horizontally to zoom into Carrier &amp; Harmonic Bandwidths
          </text>

          {/* Clipped Plot Contents */}
          <g clipPath="url(#harm-power-clip)">
            {/* Victim Receive Channels (Rx BW + Thermal Noise Floor) */}
            {showVictimBands &&
              result.victims.map((v) => {
                if (v.high < xMin || v.low > xMax) return null;
                const vx1 = freqToX(v.low);
                const vx2 = freqToX(v.high);
                const vw = Math.max(3, vx2 - vx1);
                const nfY = pwrToY(v.noiseFloorDbm);
                const vBw = v.high - v.low;
                const isJammed = jammedVictimIds.has(v.id);
                return (
                  <g key={v.id}>
                    <rect
                      x={vx1}
                      y={padT}
                      width={vw}
                      height={plotH}
                      fill={isJammed ? '#e11d48' : '#10b981'}
                      fillOpacity={isJammed ? 0.12 : 0.08}
                      stroke={isJammed ? '#e11d48' : '#10b981'}
                      strokeOpacity={isJammed ? 0.55 : 0.35}
                      strokeWidth={isJammed ? 1.1 : 0.85}
                      strokeDasharray={isJammed ? undefined : '3 3'}
                    />
                    <line
                      x1={vx1}
                      y1={nfY}
                      x2={vx1 + vw}
                      y2={nfY}
                      stroke={isJammed ? '#f43f5e' : '#10b981'}
                      strokeWidth={1.6}
                      strokeDasharray="3 2"
                    />
                    {vw > 26 && (
                      <text
                        x={vx1 + vw / 2}
                        y={padT + 12}
                        textAnchor="middle"
                        className={
                          isJammed
                            ? 'fill-rose-600 dark:fill-rose-400 font-mono text-[8.5px] font-bold'
                            : 'fill-emerald-600 dark:fill-emerald-400 font-mono text-[8.5px]'
                        }
                      >
                        {isJammed ? 'HIT ' : ''}
                        {v.name.split(' (')[0]}
                        {vw > 68 ? ` (${formatBw(vBw)} MHz)` : ''}
                      </text>
                    )}
                  </g>
                );
              })}

            {/* Harmonic Roll-off Envelope Lines (connecting Carrier 1st -> 2nd -> 3rd -> ... -> Nth peaks) */}
            {showEnvelope &&
              carrierEnvelopes.map((env) => {
                if (env.items.length < 2) return null;
                const pts = env.items
                  .map((pk) => `${freqToX(pk.centreMHz)},${pwrToY(pk.powerDbm)}`)
                  .join(' ');
                return (
                  <polyline
                    key={`env-${env.carrierId}`}
                    points={pts}
                    fill="none"
                    stroke="#06b6d4"
                    strokeOpacity={0.45}
                    strokeWidth={1.25}
                    strokeDasharray="4 4"
                  />
                );
              })}

            {/* Spectral Masks: Carriers (1st Order Rectangular Channel Block with BW) vs Harmonics (k*BW Trapezoids) */}
            {peaks.map((pk) => {
              if (pk.highMHz < xMin || pk.lowMHz > xMax) return null;
              const rawX1 = freqToX(pk.lowMHz);
              const rawX2 = freqToX(pk.highMHz);
              const cx = freqToX(pk.centreMHz);
              const rawW = Math.max(0, rawX2 - rawX1);
              const minVisualW = pk.kind === 'FUNDAMENTAL' ? 7 : 6;
              const w = Math.max(minVisualW, rawW);
              const drawX1 = rawW < minVisualW ? cx - w / 2 : rawX1;
              const drawX2 = drawX1 + w;
              const topY = pwrToY(pk.powerDbm);
              const baseY = padT + plotH;
              const color = getOrderColor(pk.order, pk.kind);
              const isHitting = pk.hittingVictims.length > 0;
              const isCarrier = pk.kind === 'FUNDAMENTAL';

              // Carriers use steeper RF OFDM/channel edges; Harmonics use broadened trapezoidal spectral skirts
              const shoulder = isCarrier ? Math.min(3, w * 0.08) : Math.min(8, w * 0.2);
              const polyPts = `${drawX1},${baseY} ${drawX1 + shoulder},${topY} ${drawX2 - shoulder},${topY} ${drawX2},${baseY}`;

              return (
                <g
                  key={pk.id}
                  className="cursor-pointer"
                  onClick={() => {
                    if (pk.hittingVictims[0] && onSelectHit) {
                      onSelectHit(pk.hittingVictims[0].hit);
                    }
                  }}
                  onMouseEnter={(e) => {
                    const rect = svgRef.current?.getBoundingClientRect();
                    setHoveredPeak({
                      peak: pk,
                      x: e.clientX - (rect?.left ?? 0),
                      y: e.clientY - (rect?.top ?? 0),
                    });
                  }}
                  onMouseLeave={() => setHoveredPeak(null)}
                >
                  {/* Main RF Channel / Harmonic Mask */}
                  <polygon
                    points={polyPts}
                    fill={color}
                    fillOpacity={isCarrier ? 0.3 : isHitting ? 0.42 : 0.24}
                    stroke={isHitting ? '#ef4444' : color}
                    strokeWidth={isCarrier ? 1.8 : isHitting ? 2 : 1.35}
                  />

                  {/* Diagonal channel hatch overlay for Fundamental Carriers so they visually stand out from Harmonics */}
                  {isCarrier && <polygon points={polyPts} fill="url(#carrier-bw-hatch)" />}

                  {/* Flat-top Channel Cap */}
                  <line
                    x1={drawX1 + shoulder}
                    y1={topY}
                    x2={drawX2 - shoulder}
                    y2={topY}
                    stroke={isCarrier ? '#60a5fa' : color}
                    strokeWidth={isCarrier ? 2.6 : 2.1}
                  />

                  {/* Vertical Bandwidth Edge Drop Markers for Carriers when channel width is resolved */}
                  {isCarrier && rawW >= 8 && (
                    <>
                      <line
                        x1={rawX1}
                        y1={topY}
                        x2={rawX1}
                        y2={baseY}
                        stroke="#60a5fa"
                        strokeOpacity={0.65}
                        strokeWidth={1}
                        strokeDasharray="2 2"
                      />
                      <line
                        x1={rawX2}
                        y1={topY}
                        x2={rawX2}
                        y2={baseY}
                        stroke="#60a5fa"
                        strokeOpacity={0.65}
                        strokeWidth={1}
                        strokeDasharray="2 2"
                      />
                    </>
                  )}

                  {/* In-band Horizontal Bandwidth Dimension Bracket (|<- BW ->|) when span is resolved */}
                  {showBwBrackets && rawW >= 32 && (
                    <g className="pointer-events-none">
                      <line
                        x1={drawX1 + 2}
                        y1={topY + 14}
                        x2={drawX2 - 2}
                        y2={topY + 14}
                        stroke={isCarrier ? '#93c5fd' : color}
                        strokeWidth={1.1}
                      />
                      <line
                        x1={drawX1 + 2}
                        y1={topY + 10}
                        x2={drawX1 + 2}
                        y2={topY + 18}
                        stroke={isCarrier ? '#93c5fd' : color}
                        strokeWidth={1.1}
                      />
                      <line
                        x1={drawX2 - 2}
                        y1={topY + 10}
                        x2={drawX2 - 2}
                        y2={topY + 18}
                        stroke={isCarrier ? '#93c5fd' : color}
                        strokeWidth={1.1}
                      />
                      {rawW >= 48 && (
                        <text
                          x={cx}
                          y={topY + 25}
                          textAnchor="middle"
                          fill={isCarrier ? '#dbeafe' : color}
                          className="font-mono text-[8.5px] font-semibold"
                        >
                          {formatBw(pk.spanMHz)} MHz
                        </text>
                      )}
                    </g>
                  )}

                  <circle cx={cx} cy={topY} r={isCarrier ? 3 : isHitting ? 3.5 : 2.3} fill={color} />

                  {/* Order, Bandwidth & dBm Label Above Peak (collision-filtered) */}
                  {visibleLabelIds.has(pk.id) && (
                    <g className="pointer-events-none">
                      <text
                        x={cx}
                        y={Math.max(padT + 11, topY - 15)}
                        textAnchor="middle"
                        fill={isCarrier ? '#60a5fa' : color}
                        className="font-mono text-[9.5px] font-semibold"
                      >
                        {isCarrier
                          ? `${pk.carrierId} ${pk.bandId}${showBwBrackets ? ` (${formatBw(pk.spanMHz)}M)` : ''}`
                          : pk.kind === 'HARMONIC'
                            ? `${ordinalShort(pk.order)} ${pk.carrierId}${showBwBrackets ? ` (${formatBw(pk.spanMHz)}M)` : ''}`
                            : `IM${pk.order}`}
                      </text>
                      <text
                        x={cx}
                        y={Math.max(padT + 20, topY - 5)}
                        textAnchor="middle"
                        className="fill-slate-600 dark:fill-slate-300 font-mono text-[8.5px]"
                      >
                        {pk.powerDbm.toFixed(0)} dBm
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Interactive Crosshair Marker 1 */}
            {marker && marker.freqMHz >= xMin && marker.freqMHz <= xMax && (
              <g className="pointer-events-none">
                <line
                  x1={freqToX(marker.freqMHz)}
                  y1={padT}
                  x2={freqToX(marker.freqMHz)}
                  y2={padT + plotH}
                  stroke="#06b6d4"
                  strokeOpacity={0.75}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                <line
                  x1={padL}
                  y1={pwrToY(marker.dbm)}
                  x2={padL + plotW}
                  y2={pwrToY(marker.dbm)}
                  stroke="#06b6d4"
                  strokeOpacity={0.45}
                  strokeWidth={0.9}
                  strokeDasharray="3 3"
                />
                <circle
                  cx={freqToX(marker.freqMHz)}
                  cy={pwrToY(marker.dbm)}
                  r={4.2}
                  fill="#06b6d4"
                  stroke="#ffffff"
                  strokeWidth={1.2}
                />
              </g>
            )}

            {/* Drag-to-Zoom Selection Overlay */}
            {dragRange && Math.abs(dragRange.currentX - dragRange.startX) > 4 && (
              <rect
                x={Math.min(dragRange.startX, dragRange.currentX)}
                y={padT}
                width={Math.abs(dragRange.currentX - dragRange.startX)}
                height={plotH}
                fill="#06b6d4"
                fillOpacity={0.16}
                stroke="#06b6d4"
                strokeWidth={1}
                strokeDasharray="3 2"
              />
            )}
          </g>

          {/* Plot Border */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            fill="none"
            className="stroke-slate-300 dark:stroke-slate-700"
          />
        </svg>

        {/* Live Spectrum Analyzer Marker Status Bar */}
        <div className="px-4 py-1.5 bg-slate-50 dark:bg-[#0A101E] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <div className="text-slate-500 dark:text-slate-400">
            Span: <span className="text-slate-800 dark:text-slate-200 font-semibold tabular-nums">{xMin.toFixed(1)} to {xMax.toFixed(1)} MHz</span> ({(xMax - xMin).toFixed(1)} MHz)
          </div>
          <div className="font-semibold text-cyan-700 dark:text-cyan-400 tabular-nums">
            {marker
              ? `Marker 1: ${marker.freqMHz.toFixed(2)} MHz | ${marker.dbm.toFixed(1)} dBm${marker.label ? ` · ${marker.label}` : ''}`
              : 'Marker 1: Hover spectrum or click Peak Search'}
          </div>
        </div>

        {/* Floating Crosshair Hover Tooltip */}
        {hoveredPeak && (
          <div
            style={{
              left: Math.min(Math.max(16, hoveredPeak.x + 14), 680),
              top: Math.max(12, hoveredPeak.y - 12),
            }}
            className="pointer-events-none absolute z-30 w-80 p-3 rounded-md bg-slate-950/95 text-slate-100 border border-slate-700 shadow-xl text-xs font-mono space-y-1"
          >
            <div className="font-semibold text-cyan-400">{hoveredPeak.peak.formula}</div>
            <div className="text-[11px] text-slate-200">
              {hoveredPeak.peak.kind === 'FUNDAMENTAL' ? '1st (Carrier)' : `${ordinalShort(hoveredPeak.peak.order)} Order`}{' '}
              · Power:{' '}
              <span className="font-semibold text-white">
                {hoveredPeak.peak.powerDbm.toFixed(2)} dBm
              </span>
              {hoveredPeak.peak.relToFundDbc !== null && hoveredPeak.peak.order > 1 && (
                <span className="text-slate-400">
                  {' '}
                  ({hoveredPeak.peak.relToFundDbc.toFixed(1)} dBc)
                </span>
              )}
            </div>
            <div className="text-[11px] text-blue-300">
              Bandwidth:{' '}
              <span className="font-semibold text-white">
                {formatBw(hoveredPeak.peak.spanMHz)} MHz
              </span>
              {hoveredPeak.peak.kind === 'HARMONIC' && (
                <span className="text-slate-400">
                  {' '}
                  ({hoveredPeak.peak.order}x Carrier {formatBw(hoveredPeak.peak.baseBandwidthMHz)} MHz BW)
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-400">
              Centre: {hoveredPeak.peak.centreMHz.toFixed(2)} MHz · Edges:{' '}
              {hoveredPeak.peak.lowMHz.toFixed(2)} to {hoveredPeak.peak.highMHz.toFixed(2)} MHz
            </div>
            {hoveredPeak.peak.hittingVictims.length > 0 && (
              <div className="pt-1 mt-1 border-t border-slate-800 text-[11px] text-rose-400">
                Hits:{' '}
                {hoveredPeak.peak.hittingVictims
                  .map((v) => `${v.name} (${v.desenseDb.toFixed(2)} dB desense)`)
                  .join(', ')}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Warning if Harmonics toggle is disabled */}
      {!settings.includeHarmonics && (
        <div className="px-4 py-2.5 bg-amber-500/10 border-t border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
          Harmonic generation is currently unchecked in the top toolbar. Enable &ldquo;Harmonics&rdquo; to display 2nd through Nth order harmonic levels alongside the Carriers.
        </div>
      )}

      {/* Carriers (Bandwidth) vs. Harmonics Comparison Ladder */}
      {ladderEnvelope && (
        <div className="px-4 py-3 bg-slate-50/70 dark:bg-[#0A101E] border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Carrier Bandwidth vs. Harmonics Roll-Off:
              </span>
              {effectiveCarrierId === 'ALL' && carrierEnvelopes.length > 1 ? (
                <div className="inline-flex flex-wrap items-center gap-1">
                  {carrierEnvelopes.map((env) => {
                    const active = env.carrierId === ladderEnvelope.carrierId;
                    return (
                      <button
                        key={env.carrierId}
                        type="button"
                        onClick={() => setLadderCarrierId(env.carrierId)}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono border cursor-pointer transition-colors ${
                          active
                            ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-700 dark:text-cyan-300 font-semibold'
                            : 'bg-white dark:bg-[#0D1424] border-slate-200 dark:border-slate-700 text-slate-500 hover:border-slate-400'
                        }`}
                      >
                        {env.carrierId} {env.bandId} · {formatBw(env.bandwidthMHz)} MHz
                      </button>
                    );
                  })}
                </div>
              ) : (
                <span className="font-mono text-cyan-700 dark:text-cyan-400 font-semibold">
                  {ladderEnvelope.carrierId} ({ladderEnvelope.carrierLabel} · {formatBw(ladderEnvelope.bandwidthMHz)} MHz BW)
                </span>
              )}
            </div>
            <span className="font-mono text-slate-500 dark:text-slate-400">
              2nd Ref: {settings.harmonic2RefDbc} dBc @ 43 dBm · Drop: -{settings.harmonicOrderDropDb} dB/order · Slope s = {settings.powerSlopeFactor}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {ladderEnvelope.items.map((pk) => {
              const color = getOrderColor(pk.order, pk.kind);
              const hitCount = pk.hittingVictims.length;
              const bwPct = Math.max(12, Math.round((pk.spanMHz / maxLadderSpan) * 100));
              return (
                <div
                  key={pk.id}
                  onClick={() => {
                    const pad = Math.max(30, pk.spanMHz * 2.5);
                    setManualRange([
                      Math.max(20, Math.round((pk.lowMHz - pad) * 10) / 10),
                      Math.round((pk.highMHz + pad) * 10) / 10,
                    ]);
                  }}
                  title="Click to zoom spectrum diagram to this channel or harmonic"
                  className={`p-2.5 rounded border text-xs font-mono cursor-pointer transition-colors ${
                    hitCount > 0
                      ? 'border-rose-500/50 bg-rose-500/10'
                      : pk.order === 1
                        ? 'border-blue-500/40 bg-blue-500/5 dark:bg-blue-500/10 hover:border-blue-400'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] hover:border-cyan-500/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold" style={{ color }}>
                      {pk.order === 1 ? '1st Carrier' : `${ordinalShort(pk.order)} Harm`}
                    </span>
                    {hitCount > 0 && (
                      <span className="text-[10px] font-semibold text-rose-500">HIT</span>
                    )}
                  </div>
                  <div className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                    {pk.powerDbm.toFixed(1)} <span className="text-[10px] text-slate-400">dBm</span>
                  </div>
                  <div className="text-[10px] tabular-nums text-slate-400">
                    {pk.order === 1
                      ? 'Ref 0.0 dBc'
                      : `${(pk.relToFundDbc ?? 0).toFixed(1)} dBc`}
                  </div>

                  {/* Bandwidth Expansion Bar (1x BW -> 2x BW -> 3x BW -> ... Nx BW) */}
                  <div className="mt-1.5 pt-1.5 border-t border-slate-200/70 dark:border-slate-800/80 space-y-1">
                    <div className="flex items-center justify-between text-[10px] tabular-nums">
                      <span className="text-slate-600 dark:text-slate-300 font-semibold">
                        BW {formatBw(pk.spanMHz)} MHz
                      </span>
                      <span className="text-slate-400">{pk.order}x</span>
                    </div>
                    <div className="h-1.5 w-full rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded"
                        style={{ width: `${bwPct}%`, backgroundColor: color }}
                      />
                    </div>
                    <div className="text-[9.5px] tabular-nums text-slate-500 dark:text-slate-400 truncate">
                      {pk.lowMHz.toFixed(1)}-{pk.highMHz.toFixed(1)} MHz
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
