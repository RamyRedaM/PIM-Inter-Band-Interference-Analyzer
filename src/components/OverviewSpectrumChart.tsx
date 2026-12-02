import React, { useMemo, useRef, useState } from 'react';
import { isActiveHit, isConductedActiveHit } from '../engine/pimEngine';
import { Download, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import {
  AnalysisResult,
  BandDef,
  Carrier,
  CustomReference,
  Hit,
  Product,
  VictimWindow,
} from '../data/types';
import { findBandById } from '../data/bands';
import { exportSvgElement } from '../utils/exportUtils';
import { RefChip } from './RefChip';

interface OverviewSpectrumChartProps {
  carriers: Carrier[];
  customBands: BandDef[];
  result: AnalysisResult;
  selectedHitId: string | null;
  selectedProductId: string | null;
  customReferences: CustomReference[];
  onSelectProduct: (product: Product, matchingHit?: Hit) => void;
  onSelectVictim: (victimId: string) => void;
  onNavigateToReferences: (refId?: string) => void;
}

type LaneKey = 'HARMONIC' | 'IM2' | 'IM3' | 'IM4' | 'IM5' | 'IM7' | 'IM9+';

const LANE_META: Record<LaneKey, { label: string; color: string; dashed?: boolean }> = {
  HARMONIC: { label: 'Harmonics', color: '#a855f7' },
  IM2: { label: 'IM2 (even)', color: '#ec4899', dashed: true },
  IM3: { label: 'IM3', color: '#ef4444' },
  IM4: { label: 'IM4 (even)', color: '#f43f5e', dashed: true },
  IM5: { label: 'IM5', color: '#f97316' },
  IM7: { label: 'IM7', color: '#eab308' },
  'IM9+': { label: 'IM9+', color: '#94a3b8' },
};

const ALL_LANES: LaneKey[] = ['HARMONIC', 'IM2', 'IM3', 'IM4', 'IM5', 'IM7', 'IM9+'];

function productLaneKey(p: Product): LaneKey {
  if (p.type === 'HARMONIC') return 'HARMONIC';
  if (p.order === 2) return 'IM2';
  if (p.order === 3) return 'IM3';
  if (p.order === 4) return 'IM4';
  if (p.order === 5) return 'IM5';
  if (p.order === 6 || p.order === 7) return 'IM7';
  return 'IM9+';
}

interface PackedBar {
  product: Product;
  row: number;
  hits: Hit[];
  isHit: boolean;
}

function packLaneBars(
  products: Product[],
  hitsByProduct: Map<string, Hit[]>,
  maxRows = 8
): { bars: PackedBar[]; rowCount: number } {
  // Prioritize hitting products so they always occupy top rows
  const sorted = [...products].sort((a, b) => {
    const aHit = (hitsByProduct.get(a.id)?.length ?? 0) > 0 ? 0 : 1;
    const bHit = (hitsByProduct.get(b.id)?.length ?? 0) > 0 ? 0 : 1;
    if (aHit !== bHit) return aHit - bHit;
    if (a.order !== b.order) return a.order - b.order;
    return a.low - b.low;
  });

  const rowEnds: number[] = [];
  const bars: PackedBar[] = [];

  for (const p of sorted) {
    const pHits = hitsByProduct.get(p.id) ?? [];
    let placedRow = -1;
    for (let r = 0; r < rowEnds.length; r++) {
      if (p.low >= rowEnds[r] + 0.5) {
        placedRow = r;
        rowEnds[r] = p.high;
        break;
      }
    }
    if (placedRow === -1) {
      if (rowEnds.length < maxRows) {
        placedRow = rowEnds.length;
        rowEnds.push(p.high);
      } else {
        // Place in row with smallest end
        let minIdx = 0;
        for (let r = 1; r < rowEnds.length; r++) {
          if (rowEnds[r] < rowEnds[minIdx]) minIdx = r;
        }
        placedRow = minIdx;
        rowEnds[minIdx] = Math.max(rowEnds[minIdx], p.high);
      }
    }
    bars.push({
      product: p,
      row: placedRow,
      hits: pHits,
      isHit: pHits.length > 0,
    });
  }

  return { bars, rowCount: Math.max(1, rowEnds.length) };
}

export const OverviewSpectrumChart: React.FC<OverviewSpectrumChartProps> = ({
  carriers,
  customBands,
  result,
  selectedHitId,
  selectedProductId,
  customReferences,
  onSelectProduct,
  onSelectVictim,
  onNavigateToReferences,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);

  const [scaleMode, setScaleMode] = useState<'LINEAR' | 'LOG'>('LINEAR');
  const [visibleLanes, setVisibleLanes] = useState<Record<LaneKey, boolean>>({
    HARMONIC: true,
    IM2: true,
    IM3: true,
    IM4: true,
    IM5: true,
    IM7: true,
    'IM9+': true,
  });
  const [showThreeTone, setShowThreeTone] = useState(true);
  const [showEvenOrders, setShowEvenOrders] = useState(true);
  const [showNonHitting, setShowNonHitting] = useState(true);
  const [hoveredProduct, setHoveredProduct] = useState<{
    product: Product;
    hits: Hit[];
    x: number;
    y: number;
  } | null>(null);

  // Auto frequency bounds covering all bands, victims, and hitting products
  const autoBounds = useMemo(() => {
    let minF = Infinity;
    let maxF = -Infinity;
    for (const c of carriers) {
      if (!c.enabled) continue;
      const b = findBandById(c.bandId, customBands);
      if (b) {
        minF = Math.min(minF, b.dlLow, b.ulLow ?? b.dlLow);
        maxF = Math.max(maxF, b.dlHigh, b.ulHigh ?? b.dlHigh);
      } else {
        minF = Math.min(minF, c.dlCentre - c.bandwidth / 2);
        maxF = Math.max(maxF, c.dlCentre + c.bandwidth / 2);
      }
    }
    for (const v of result.victims) {
      minF = Math.min(minF, v.low);
      maxF = Math.max(maxF, v.high);
    }
    // Include hitting products and up to 2nd harmonic
    for (const h of result.hits) {
      if (h.overlapMHz > 0) {
        minF = Math.min(minF, h.product.low);
        maxF = Math.max(maxF, h.product.high);
      }
    }
    if (!Number.isFinite(minF) || !Number.isFinite(maxF) || maxF <= minF) {
      return { min: 600, max: 4200 };
    }
    const pad = Math.max(50, (maxF - minF) * 0.08);
    return {
      min: Math.max(50, Math.floor((minF - pad) / 50) * 50),
      max: Math.ceil((maxF + pad) / 50) * 50,
    };
  }, [carriers, customBands, result.victims, result.hits]);

  const [viewRange, setViewRange] = useState<[number, number] | null>(null);
  const [dragState, setDragState] = useState<{ startX: number; origRange: [number, number] } | null>(
    null
  );

  const [domainMin, domainMax] = viewRange ?? [autoBounds.min, autoBounds.max];

  const hitsByProduct = useMemo(() => {
    const m = new Map<string, Hit[]>();
    for (const h of result.hits) {
      if (!isActiveHit(h)) continue;
      const arr = m.get(h.product.id) ?? [];
      arr.push(h);
      m.set(h.product.id, arr);
    }
    return m;
  }, [result.hits]);

  const activeSelectedProductId = useMemo(() => {
    if (selectedProductId) return selectedProductId;
    if (selectedHitId) {
      const h = result.hits.find((x) => x.id === selectedHitId);
      return h?.product.id ?? null;
    }
    return null;
  }, [selectedProductId, selectedHitId, result.hits]);

  // Unique input bands for Lane 1
  const inputBandBoxes = useMemo(() => {
    const map = new Map<string, BandDef>();
    for (const c of carriers) {
      if (!c.enabled) continue;
      const b = findBandById(c.bandId, customBands);
      if (b && !map.has(b.id)) map.set(b.id, b);
    }
    return Array.from(map.values());
  }, [carriers, customBands]);

  const enabledAggressors = useMemo(
    () => carriers.filter((c) => c.enabled && c.isAggressor),
    [carriers]
  );

  // Filter products visible in viewport
  const filteredProductsByLane = useMemo(() => {
    const byLane: Record<LaneKey, Product[]> = {
      HARMONIC: [],
      IM2: [],
      IM3: [],
      IM4: [],
      IM5: [],
      IM7: [],
      'IM9+': [],
    };
    for (const p of result.products) {
      if (p.high < domainMin || p.low > domainMax) continue;
      if (p.type === 'IM3TONE' && !showThreeTone) continue;
      if (p.evenOrder && p.type !== 'HARMONIC' && !showEvenOrders) continue;
      const pHits = hitsByProduct.get(p.id) ?? [];
      if (!showNonHitting && pHits.length === 0) continue;
      const lk = productLaneKey(p);
      if (!visibleLanes[lk]) continue;
      byLane[lk].push(p);
    }
    // Cap rendered non-hitting items per lane to keep SVG ultra-crisp at 60fps
    for (const lk of ALL_LANES) {
      if (byLane[lk].length > 180) {
        const hitting = byLane[lk].filter((p) => (hitsByProduct.get(p.id)?.length ?? 0) > 0);
        const nonHit = byLane[lk]
          .filter((p) => (hitsByProduct.get(p.id)?.length ?? 0) === 0)
          .slice(0, Math.max(0, 180 - hitting.length));
        byLane[lk] = [...hitting, ...nonHit];
      }
    }
    return byLane;
  }, [
    result.products,
    domainMin,
    domainMax,
    showThreeTone,
    showEvenOrders,
    showNonHitting,
    visibleLanes,
    hitsByProduct,
  ]);

  // SVG Layout Geometry
  const svgWidth = 1120;
  const leftLabelW = 128;
  const rightPad = 24;
  const plotW = svgWidth - leftLabelW - rightPad;
  const topAxisH = 34;

  const freqToX = (f: number): number => {
    if (scaleMode === 'LOG') {
      const safeMin = Math.max(1, domainMin);
      const safeMax = Math.max(safeMin + 1, domainMax);
      const safeF = Math.max(safeMin, Math.min(safeMax, f));
      const frac =
        (Math.log10(safeF) - Math.log10(safeMin)) / (Math.log10(safeMax) - Math.log10(safeMin));
      return leftLabelW + frac * plotW;
    }
    const frac = (f - domainMin) / Math.max(1e-6, domainMax - domainMin);
    return leftLabelW + frac * plotW;
  };

  const clampX = (x: number) => Math.max(leftLabelW, Math.min(leftLabelW + plotW, x));

  // Build lane positions vertically
  const laneLayout = useMemo(() => {
    let y = topAxisH + 6;
    const bandLaneY = y;
    const bandLaneH = 44;
    y += bandLaneH + 6;

    const aggLaneY = y;
    const aggLaneH = 40;
    y += aggLaneH + 6;

    const vicLaneY = y;
    const vicLaneH = 40;
    y += vicLaneH + 8;

    const productLanes: {
      key: LaneKey;
      y: number;
      h: number;
      packed: { bars: PackedBar[]; rowCount: number };
    }[] = [];

    for (const key of ALL_LANES) {
      if (!visibleLanes[key]) continue;
      const prods = filteredProductsByLane[key];
      const packed = packLaneBars(prods, hitsByProduct, 7);
      const barH = 14;
      const gap = 3;
      const laneH = Math.max(28, packed.rowCount * (barH + gap) + 8);
      productLanes.push({ key, y, h: laneH, packed });
      y += laneH + 4;
    }

    return {
      bandLaneY,
      bandLaneH,
      aggLaneY,
      aggLaneH,
      vicLaneY,
      vicLaneH,
      productLanes,
      totalH: y + 18,
    };
  }, [visibleLanes, filteredProductsByLane, hitsByProduct]);

  // Compute vertical red overlap columns across all lanes
  const overlapColumns = useMemo(() => {
    const cols: { low: number; high: number; hitId: string }[] = [];
    for (const h of result.hits) {
      if (!isConductedActiveHit(h)) continue;
      const ovLow = Math.max(h.product.low, h.victimLow);
      const ovHigh = Math.min(h.product.high, h.victimHigh);
      if (ovHigh > domainMin && ovLow < domainMax) {
        cols.push({ low: ovLow, high: ovHigh, hitId: h.id });
      }
    }
    return cols;
  }, [result.hits, domainMin, domainMax]);

  // Axis ticks
  const axisTicks = useMemo(() => {
    const count = 9;
    const ticks: number[] = [];
    if (scaleMode === 'LOG') {
      const logMin = Math.log10(Math.max(1, domainMin));
      const logMax = Math.log10(Math.max(2, domainMax));
      for (let i = 0; i <= count; i++) {
        const val = Math.pow(10, logMin + ((logMax - logMin) * i) / count);
        ticks.push(Math.round(val));
      }
    } else {
      const span = domainMax - domainMin;
      const rawStep = span / count;
      const mag = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 0.01))));
      const step = Math.ceil(rawStep / mag) * mag;
      const first = Math.ceil(domainMin / step) * step;
      for (let f = first; f <= domainMax + 1e-6; f += step) {
        ticks.push(Math.round(f * 100) / 100);
      }
    }
    return ticks;
  }, [domainMin, domainMax, scaleMode]);

  const zoomBy = (factor: number, anchorFreq?: number) => {
    const center = anchorFreq ?? (domainMin + domainMax) / 2;
    const halfSpan = ((domainMax - domainMin) / 2) * factor;
    const clampedHalf = Math.max(5, Math.min(30000, halfSpan));
    const nextMin = Math.max(10, center - clampedHalf);
    const nextMax = nextMin + clampedHalf * 2;
    setViewRange([Math.round(nextMin * 10) / 10, Math.round(nextMax * 10) / 10]);
  };

  const zoomToVictim = (v: VictimWindow) => {
    const pad = Math.max(25, v.bw * 1.5);
    setViewRange([Math.max(10, Math.round(v.low - pad)), Math.round(v.high + pad)]);
    onSelectVictim(v.id);
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    if (!e.ctrlKey && !e.shiftKey && Math.abs(e.deltaY) < 4) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * svgWidth;
    const frac = Math.max(0, Math.min(1, (relX - leftLabelW) / plotW));
    const anchor = domainMin + frac * (domainMax - domainMin);
    zoomBy(e.deltaY > 0 ? 1.25 : 0.78, anchor);
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    setDragState({ startX: e.clientX, origRange: [domainMin, domainMax] });
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragState) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dxSvg = ((e.clientX - dragState.startX) / rect.width) * svgWidth;
    const span = dragState.origRange[1] - dragState.origRange[0];
    const df = -(dxSvg / plotW) * span;
    const nextMin = Math.max(10, dragState.origRange[0] + df);
    setViewRange([Math.round(nextMin * 10) / 10, Math.round((nextMin + span) * 10) / 10]);
  };

  const handleMouseUp = () => setDragState(null);

  // Selected product connector lines to source aggressors
  const selectedBarInfo = useMemo(() => {
    if (!activeSelectedProductId) return null;
    for (const lane of laneLayout.productLanes) {
      const bar = lane.packed.bars.find((b) => b.product.id === activeSelectedProductId);
      if (bar) {
        return {
          product: bar.product,
          x: freqToX(bar.product.centre),
          y: lane.y + 4 + bar.row * 17 + 7,
        };
      }
    }
    return null;
  }, [activeSelectedProductId, laneLayout, domainMin, domainMax, scaleMode]);

  return (
    <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      {/* Header & Primary Controls */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Full-Site RF Spectrum Overview
          </h3>
          <RefChip
            topic="imFormulas"
            customReferences={customReferences}
            onNavigateToReferences={onNavigateToReferences}
            label="IM Model Ref"
          />
          <RefChip
            topic="productBandwidth"
            customReferences={customReferences}
            onNavigateToReferences={onNavigateToReferences}
            label="Span Ref"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Manual Min / Max MHz */}
          <div className="inline-flex items-center gap-1 font-mono">
            <input
              type="number"
              value={Math.round(domainMin)}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v < domainMax - 1) setViewRange([v, domainMax]);
              }}
              aria-label="Minimum frequency MHz"
              className="w-16 px-1.5 py-1 bg-slate-50 dark:bg-[#090F1D] border border-slate-200 dark:border-slate-700 rounded text-xs tabular-nums"
            />
            <span className="text-slate-400">to</span>
            <input
              type="number"
              value={Math.round(domainMax)}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v > domainMin + 1) setViewRange([domainMin, v]);
              }}
              aria-label="Maximum frequency MHz"
              className="w-16 px-1.5 py-1 bg-slate-50 dark:bg-[#090F1D] border border-slate-200 dark:border-slate-700 rounded text-xs tabular-nums"
            />
            <span className="text-slate-400">MHz</span>
          </div>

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
              Linear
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
              Log
            </button>
          </div>

          <button
            type="button"
            onClick={() => zoomBy(0.65)}
            title="Zoom in"
            className="p-1.5 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(1.5)}
            title="Zoom out"
            className="p-1.5 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewRange(null)}
            title="Reset zoom"
            className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={() => exportSvgElement(svgRef.current, 'pim_spectrum_overview', 'svg')}
            className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>SVG</span>
          </button>
          <button
            type="button"
            onClick={() => exportSvgElement(svgRef.current, 'pim_spectrum_overview', 'png')}
            className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      {/* Lane Toggles & Zoom to Victim Buttons */}
      <div className="px-4 py-2 bg-slate-50/80 dark:bg-[#0A101E] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          {ALL_LANES.map((lk) => (
            <button
              key={lk}
              type="button"
              onClick={() => setVisibleLanes((prev) => ({ ...prev, [lk]: !prev[lk] }))}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border transition-colors cursor-pointer font-mono ${
                visibleLanes[lk]
                  ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                  : 'border-transparent text-slate-400 line-through'
              }`}
            >
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: LANE_META[lk].color }}
              />
              <span>{LANE_META[lk].label}</span>
            </button>
          ))}
          <span className="text-slate-300 dark:text-slate-700 mx-1">|</span>
          <label className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showThreeTone}
              onChange={(e) => setShowThreeTone(e.target.checked)}
              className="accent-cyan-500"
            />
            <span>3-tone</span>
          </label>
          <label className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showEvenOrders}
              onChange={(e) => setShowEvenOrders(e.target.checked)}
              className="accent-cyan-500"
            />
            <span>Even IM</span>
          </label>
          <label className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showNonHitting}
              onChange={(e) => setShowNonHitting(e.target.checked)}
              className="accent-cyan-500"
            />
            <span>Non-hitting (faded)</span>
          </label>
        </div>

        {/* Zoom to victim quick buttons */}
        {result.victims.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-slate-400 mr-1">Zoom to victim:</span>
            {result.victims.slice(0, 6).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => zoomToVictim(v)}
                className="px-2 py-0.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-mono transition-colors cursor-pointer whitespace-nowrap"
              >
                {v.name.split(' (')[0]}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Interactive SVG Spectrum Canvas */}
      <div className="relative overflow-x-auto select-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${svgWidth} ${laneLayout.totalH}`}
          className="w-full min-w-[820px] h-auto block cursor-crosshair bg-white dark:bg-[#090F1C]"
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            setDragState(null);
            setHoveredProduct(null);
          }}
        >
          <defs>
            <pattern
              id="tdd-hatch"
              width="6"
              height="6"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="6" stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.35" />
            </pattern>
            <clipPath id="spectrum-plot-clip">
              <rect x={leftLabelW} y={topAxisH} width={plotW} height={laneLayout.totalH - topAxisH} />
            </clipPath>
          </defs>

          {/* Frequency Grid Lines & Top Axis */}
          <rect x={0} y={0} width={svgWidth} height={topAxisH} className="fill-slate-100 dark:fill-[#0C1322]" />
          <line
            x1={leftLabelW}
            y1={topAxisH}
            x2={leftLabelW + plotW}
            y2={topAxisH}
            className="stroke-slate-300 dark:stroke-slate-700"
          />

          {axisTicks.map((tick) => {
            const x = freqToX(tick);
            if (x < leftLabelW || x > leftLabelW + plotW) return null;
            return (
              <g key={tick}>
                <line
                  x1={x}
                  y1={topAxisH}
                  x2={x}
                  y2={laneLayout.totalH}
                  className="stroke-slate-200/70 dark:stroke-slate-800/70"
                  strokeDasharray="2 3"
                />
                <text
                  x={x}
                  y={topAxisH - 10}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
                >
                  {tick} MHz
                </text>
              </g>
            );
          })}

          {/* Lane Left Label Gutter */}
          <rect
            x={0}
            y={topAxisH}
            width={leftLabelW}
            height={laneLayout.totalH - topAxisH}
            className="fill-slate-50 dark:fill-[#0B1220]"
          />
          <line
            x1={leftLabelW}
            y1={0}
            x2={leftLabelW}
            y2={laneLayout.totalH}
            className="stroke-slate-300 dark:stroke-slate-700"
          />

          {/* Vertical Translucent Red Hit Bands across all lanes */}
          <g clipPath="url(#spectrum-plot-clip)">
            {overlapColumns.map((col, idx) => {
              const x1 = clampX(freqToX(col.low));
              const x2 = clampX(freqToX(col.high));
              const w = Math.max(2, x2 - x1);
              return (
                <rect
                  key={`${col.hitId}-${idx}`}
                  x={x1}
                  y={topAxisH}
                  width={w}
                  height={laneLayout.totalH - topAxisH}
                  fill="#ef4444"
                  fillOpacity={col.hitId === selectedHitId ? 0.24 : 0.1}
                />
              );
            })}
          </g>

          {/* LANE 1: Band Allocations */}
          <g>
            <text
              x={10}
              y={laneLayout.bandLaneY + 25}
              className="fill-slate-600 dark:fill-slate-300 text-[11px] font-semibold"
            >
              3GPP Bands
            </text>
            <line
              x1={0}
              y1={laneLayout.bandLaneY + laneLayout.bandLaneH + 3}
              x2={svgWidth}
              y2={laneLayout.bandLaneY + laneLayout.bandLaneH + 3}
              className="stroke-slate-200 dark:stroke-slate-800"
            />
            <g clipPath="url(#spectrum-plot-clip)">
              {inputBandBoxes.map((b) => {
                const boxes: { low: number; high: number; label: string; kind: 'UL' | 'DL' | 'TDD' | 'SDL' }[] = [];
                if (b.duplex === 'TDD') {
                  boxes.push({ low: b.dlLow, high: b.dlHigh, label: `${b.id} TDD`, kind: 'TDD' });
                } else if (b.duplex === 'SDL') {
                  boxes.push({ low: b.dlLow, high: b.dlHigh, label: `${b.id} SDL`, kind: 'SDL' });
                } else {
                  if (b.ulLow !== undefined && b.ulHigh !== undefined) {
                    boxes.push({ low: b.ulLow, high: b.ulHigh, label: `${b.id} UL`, kind: 'UL' });
                  }
                  boxes.push({ low: b.dlLow, high: b.dlHigh, label: `${b.id} DL`, kind: 'DL' });
                }
                return boxes.map((bx, i) => {
                  const x1 = freqToX(bx.low);
                  const x2 = freqToX(bx.high);
                  const w = Math.max(3, x2 - x1);
                  const yPos = laneLayout.bandLaneY + (bx.kind === 'UL' ? 2 : 16);
                  const h = bx.kind === 'TDD' ? 36 : 20;
                  return (
                    <g key={`${b.id}-${i}`}>
                      <rect
                        x={x1}
                        y={bx.kind === 'TDD' ? laneLayout.bandLaneY + 3 : yPos}
                        width={w}
                        height={h}
                        rx={2}
                        fill={
                          bx.kind === 'TDD'
                            ? 'url(#tdd-hatch)'
                            : bx.kind === 'UL'
                              ? 'rgba(16, 185, 129, 0.14)'
                              : 'rgba(59, 130, 246, 0.14)'
                        }
                        stroke={
                          bx.kind === 'UL'
                            ? '#10b981'
                            : bx.kind === 'TDD'
                              ? '#06b6d4'
                              : '#3b82f6'
                        }
                        strokeWidth={1}
                        strokeDasharray={bx.kind === 'SDL' ? '3 2' : undefined}
                      />
                      {w > 28 && (
                        <text
                          x={x1 + w / 2}
                          y={(bx.kind === 'TDD' ? laneLayout.bandLaneY + 3 : yPos) + h / 2 + 3.5}
                          textAnchor="middle"
                          className="fill-slate-700 dark:fill-slate-200 font-mono text-[9.5px]"
                        >
                          {bx.label}
                        </text>
                      )}
                    </g>
                  );
                });
              })}
            </g>
          </g>

          {/* LANE 2: Aggressor Carriers (Blue) */}
          <g>
            <text
              x={10}
              y={laneLayout.aggLaneY + 23}
              className="fill-blue-600 dark:fill-blue-400 text-[11px] font-semibold"
            >
              Aggressors (Tx)
            </text>
            <line
              x1={0}
              y1={laneLayout.aggLaneY + laneLayout.aggLaneH + 3}
              x2={svgWidth}
              y2={laneLayout.aggLaneY + laneLayout.aggLaneH + 3}
              className="stroke-slate-200 dark:stroke-slate-800"
            />
            <g clipPath="url(#spectrum-plot-clip)">
              {enabledAggressors.map((c) => {
                const x1 = freqToX(c.dlCentre - c.bandwidth / 2);
                const x2 = freqToX(c.dlCentre + c.bandwidth / 2);
                const w = Math.max(4, x2 - x1);
                const isSource =
                  selectedBarInfo?.product.terms.some((t) => t.carrierId === c.id) ?? false;
                return (
                  <g key={c.id}>
                    <rect
                      x={x1}
                      y={laneLayout.aggLaneY + 7}
                      width={w}
                      height={24}
                      rx={2}
                      fill={isSource ? '#06b6d4' : '#2563eb'}
                      fillOpacity={isSource ? 0.95 : 0.78}
                      stroke={isSource ? '#f8fafc' : '#60a5fa'}
                      strokeWidth={isSource ? 2 : 1}
                    />
                    <text
                      x={x1 + w / 2}
                      y={laneLayout.aggLaneY + 22}
                      textAnchor="middle"
                      className="fill-white font-mono text-[9.5px] font-semibold pointer-events-none"
                    >
                      {w > 40 ? c.label : c.id}
                    </text>
                  </g>
                );
              })}
            </g>
          </g>

          {/* LANE 3: Victim Channels (Green) */}
          <g>
            <text
              x={10}
              y={laneLayout.vicLaneY + 23}
              className="fill-emerald-600 dark:fill-emerald-400 text-[11px] font-semibold"
            >
              Victims (Rx)
            </text>
            <line
              x1={0}
              y1={laneLayout.vicLaneY + laneLayout.vicLaneH + 4}
              x2={svgWidth}
              y2={laneLayout.vicLaneY + laneLayout.vicLaneH + 4}
              className="stroke-slate-300 dark:stroke-slate-700"
            />
            <g clipPath="url(#spectrum-plot-clip)">
              {result.victims.map((v) => {
                const x1 = freqToX(v.low);
                const x2 = freqToX(v.high);
                const w = Math.max(4, x2 - x1);
                return (
                  <g
                    key={v.id}
                    onClick={() => onSelectVictim(v.id)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x1}
                      y={laneLayout.vicLaneY + 7}
                      width={w}
                      height={24}
                      rx={2}
                      fill="#10b981"
                      fillOpacity={v.isFullBand ? 0.25 : 0.72}
                      stroke="#34d399"
                      strokeWidth={1}
                    />
                    {w > 22 && (
                      <text
                        x={x1 + w / 2}
                        y={laneLayout.vicLaneY + 22}
                        textAnchor="middle"
                        className="fill-white font-mono text-[9.5px] font-semibold pointer-events-none"
                      >
                        {w > 56 ? v.name.split(' (')[0] : v.carrierId ?? 'Rx'}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </g>

          {/* PRODUCT LANES BY ORDER */}
          {laneLayout.productLanes.map((lane) => {
            const meta = LANE_META[lane.key];
            return (
              <g key={lane.key}>
                <text
                  x={10}
                  y={lane.y + 17}
                  className="text-[11px] font-mono font-semibold"
                  fill={meta.color}
                >
                  {meta.label}
                </text>
                <text
                  x={10}
                  y={lane.y + 29}
                  className="fill-slate-400 font-mono text-[9.5px]"
                >
                  {lane.packed.bars.filter((b) => b.isHit).length} hit / {lane.packed.bars.length}
                </text>
                <line
                  x1={0}
                  y1={lane.y + lane.h + 2}
                  x2={svgWidth}
                  y2={lane.y + lane.h + 2}
                  className="stroke-slate-200/80 dark:stroke-slate-800/80"
                />

                <g clipPath="url(#spectrum-plot-clip)">
                  {lane.packed.bars.map((bar) => {
                    const p = bar.product;
                    const x1 = freqToX(p.low);
                    const x2 = freqToX(p.high);
                    const w = Math.max(4, x2 - x1);
                    const by = lane.y + 4 + bar.row * 17;
                    const isSelected = activeSelectedProductId === p.id;
                    return (
                      <g
                        key={p.id}
                        className="cursor-pointer"
                        onClick={() => onSelectProduct(p, bar.hits[0])}
                        onMouseEnter={(e) => {
                          const rect = svgRef.current?.getBoundingClientRect();
                          setHoveredProduct({
                            product: p,
                            hits: bar.hits,
                            x: e.clientX - (rect?.left ?? 0),
                            y: e.clientY - (rect?.top ?? 0),
                          });
                        }}
                        onMouseLeave={() => setHoveredProduct(null)}
                      >
                        <rect
                          x={x1}
                          y={by}
                          width={w}
                          height={14}
                          rx={2}
                          fill={meta.color}
                          fillOpacity={isSelected ? 0.95 : bar.isHit ? 0.8 : 0.22}
                          stroke={isSelected ? '#ffffff' : bar.isHit ? meta.color : meta.color}
                          strokeWidth={isSelected ? 2 : bar.isHit ? 1.5 : 0.75}
                          strokeDasharray={meta.dashed ? '3 2' : undefined}
                        />
                        {w > 48 && (
                          <text
                            x={x1 + w / 2}
                            y={by + 10.5}
                            textAnchor="middle"
                            className={`font-mono text-[9px] pointer-events-none ${
                              bar.isHit || isSelected
                                ? 'fill-white font-semibold'
                                : 'fill-slate-600 dark:fill-slate-300'
                            }`}
                          >
                            {p.formula.length > Math.floor(w / 6)
                              ? `${p.type === 'HARMONIC' ? `H${p.order}` : `IM${p.order}`} ${p.centre.toFixed(0)}`
                              : p.formula}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              </g>
            );
          })}

          {/* Connector lines from selected product back to source aggressors */}
          {selectedBarInfo && (
            <g clipPath="url(#spectrum-plot-clip)" className="pointer-events-none">
              {selectedBarInfo.product.terms.map((t) => {
                const c = carriers.find((x) => x.id === t.carrierId);
                if (!c) return null;
                const ax = freqToX(c.dlCentre);
                const ay = laneLayout.aggLaneY + 31;
                return (
                  <g key={t.carrierId}>
                    <path
                      d={`M ${selectedBarInfo.x} ${selectedBarInfo.y} C ${selectedBarInfo.x} ${(selectedBarInfo.y + ay) / 2}, ${ax} ${(selectedBarInfo.y + ay) / 2}, ${ax} ${ay}`}
                      fill="none"
                      stroke="#06b6d4"
                      strokeWidth={1.75}
                      strokeDasharray="4 3"
                    />
                    <circle cx={ax} cy={ay} r={3.5} fill="#06b6d4" />
                  </g>
                );
              })}
            </g>
          )}
        </svg>

        {/* Hover Tooltip */}
        {hoveredProduct && (
          <div
            style={{
              left: Math.min(Math.max(12, hoveredProduct.x + 14), 680),
              top: Math.max(12, hoveredProduct.y - 10),
            }}
            className="pointer-events-none absolute z-30 w-72 p-3 rounded-md bg-slate-950/95 text-slate-100 border border-slate-700 shadow-xl text-xs space-y-1"
          >
            <div className="font-mono font-semibold text-cyan-400">
              {hoveredProduct.product.formula}
            </div>
            <div className="font-mono text-[11px] text-slate-300">
              Order {hoveredProduct.product.order} ({hoveredProduct.product.type}) · Centre{' '}
              {hoveredProduct.product.centre.toFixed(2)} MHz
            </div>
            <div className="font-mono text-[11px] text-slate-400">
              Range: {hoveredProduct.product.low.toFixed(2)} - {hoveredProduct.product.high.toFixed(2)}{' '}
              MHz (Span {hoveredProduct.product.span.toFixed(2)} MHz)
            </div>
            {hoveredProduct.hits.length > 0 ? (
              <div className="pt-1 mt-1 border-t border-slate-800 space-y-1">
                {hoveredProduct.hits.slice(0, 3).map((h) => (
                  <div key={h.id} className="text-[11px]">
                    <span className="text-rose-400 font-semibold">{h.severity}</span> on{' '}
                    <span className="text-emerald-300">{h.victimName}</span>:{' '}
                    {h.overlapMHz.toFixed(2)} MHz overlap, P_gen {h.pimAtGenDbm.toFixed(1)} dBm,
                    Desense {h.desenseDb.toFixed(2)} dB
                    {h.prb && !h.prb.guardBandOnly
                      ? ` (PRB ${h.prb.firstPrb}-${h.prb.lastPrb})`
                      : ''}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-slate-400 pt-1">
                No victim overlap in current site configuration.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mini-map scrubber bar */}
      <div className="px-4 py-2 bg-slate-50 dark:bg-[#0A101E] border-t border-slate-200 dark:border-slate-800 flex items-center gap-3 text-[11px]">
        <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
          Drag chart to pan, scroll to zoom, click any product bar to trace source carriers.
        </span>
        <div className="flex-1 h-2 bg-slate-200 dark:bg-slate-800 rounded relative overflow-hidden min-w-[120px]">
          <div
            className="absolute top-0 bottom-0 bg-cyan-500/60 rounded"
            style={{
              left: `${Math.max(0, Math.min(100, ((domainMin - autoBounds.min) / Math.max(1, autoBounds.max - autoBounds.min)) * 100))}%`,
              width: `${Math.max(4, Math.min(100, ((domainMax - domainMin) / Math.max(1, autoBounds.max - autoBounds.min)) * 100))}%`,
            }}
          />
        </div>
      </div>
    </div>
  );
};
