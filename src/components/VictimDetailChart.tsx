import React, { useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnalysisResult, Carrier, CustomReference, Hit, PrbImpact } from '../data/types';
import { exportSvgElement } from '../utils/exportUtils';
import { RefChip } from './RefChip';
import { getPrachPrbRange } from '../engine/pimEngine';

interface VictimDetailChartProps {
  result: AnalysisResult;
  carriers: Carrier[];
  selectedVictimId: string | null;
  customReferences: CustomReference[];
  onSelectVictim: (victimId: string) => void;
  onNavigateToReferences: (refId?: string) => void;
}

function iotHeatColor(iotDb: number): string {
  if (iotDb <= 0.001) return '#334155'; // clean neutral slate
  if (iotDb < 0.1) return '#475569';
  if (iotDb < 1) return '#eab308'; // light yellow
  if (iotDb < 3) return '#f97316'; // orange
  if (iotDb < 6) return '#ef4444'; // red
  return '#991b1b'; // dark red 6 dB+
}

export const VictimDetailChart: React.FC<VictimDetailChartProps> = ({
  result,
  carriers,
  selectedVictimId,
  customReferences,
  onSelectVictim,
  onNavigateToReferences,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [showPucchOverlay, setShowPucchOverlay] = useState(true);
  const [hoveredPrb, setHoveredPrb] = useState<{
    index: number;
    low: number;
    high: number;
    iot: number;
    intDbm: number;
    products: string[];
    isPartial: boolean;
    x: number;
    y: number;
  } | null>(null);

  const activeVictimId = selectedVictimId ?? result.victims[0]?.id ?? null;
  const victim = result.victims.find((v) => v.id === activeVictimId) ?? result.victims[0];
  const prbImpact: PrbImpact | undefined = result.prbImpacts.find(
    (p) => p.victimId === victim?.id
  );
  const victimCarrier = carriers.find((c) => c.id === victim?.carrierId);

  const victimHits: Hit[] = useMemo(() => {
    if (!victim) return [];
    return result.hits.filter(
      (h) => h.victimId === victim.id && h.overlapMHz > 0 && !h.isSelfTdd && !h.isExternalScenario
    );
  }, [result.hits, victim]);

  // Y axis fitted to both the noise floor and the actual interference levels, so the chart is never
  // empty when interference sits far below thermal. Bars rise from the axis floor; clean PRBs have no bar.
  const perPrbAxis = useMemo(() => {
    if (!prbImpact) return { lo: -140, hi: -100 };
    const finite = prbImpact.perPrbInterferenceDbm.filter((v) => Number.isFinite(v));
    const nf = prbImpact.perPrbNoiseFloorDbm;
    const minV = finite.length ? Math.min(...finite) : nf - 15;
    const maxV = finite.length ? Math.max(...finite) : nf;
    const lo = Math.floor(Math.min(nf - 15, minV - 5) / 5) * 5;
    const hi = Math.ceil(Math.max(nf + 5, maxV + 3) / 5) * 5;
    return { lo, hi };
  }, [prbImpact]);

  const perPrbChartData = useMemo(() => {
    if (!prbImpact) return [];
    return Array.from({ length: prbImpact.nrb }, (_, k) => {
      const intDbm = prbImpact.perPrbInterferenceDbm[k];
      const clean = !Number.isFinite(intDbm);
      return {
        prb: k,
        interferenceDbm: clean ? null : Number(intDbm.toFixed(2)),
        range: clean ? null : [perPrbAxis.lo, Number(intDbm.toFixed(2))],
        isClean: clean,
        iotDb: Number(prbImpact.perPrbIoTDb[k].toFixed(2)),
      };
    });
  }, [prbImpact, perPrbAxis]);

  if (!victim) {
    return (
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-6 text-xs text-slate-500">
        No active victim channels configured. Enable at least one UL/TDD carrier or optional victim band.
      </div>
    );
  }

  // Axis bounds: victim channel +- 10% (min +- 5 MHz)
  const marginMHz = Math.max(5, victim.bw * 0.1);
  const viewLow = victim.low - marginMHz;
  const viewHigh = victim.high + marginMHz;

  const svgW = 1080;
  const padL = 70;
  const padR = 30;
  const plotW = svgW - padL - padR;
  const freqToX = (f: number) =>
    padL + ((f - viewLow) / Math.max(1e-6, viewHigh - viewLow)) * plotW;

  const prbRowY = 44;
  const prbRowH = 44;
  const hitsStartY = prbRowY + prbRowH + 34;
  const hitBarH = 20;
  const hitGap = 6;
  const displayedHits = victimHits.slice(0, 12);
  const svgH = Math.max(180, hitsStartY + displayedHits.length * (hitBarH + hitGap) + 24);

  const edgeWidth = victimCarrier?.pucchEdgePrbs ?? (victimCarrier?.tech === 'LTE' ? 2 : 4);
  const prachRange = victimCarrier ? getPrachPrbRange(victimCarrier) : null;
  const prachStart = prachRange?.start;
  const prachWidth = prachRange ? prachRange.end - prachRange.start + 1 : 6;

  // Plain-language summary string (Section 6.3.2)
  const summaryLine = prbImpact
    ? `${prbImpact.victimName} (${victim.low.toFixed(1)}-${victim.high.toFixed(1)} MHz, ${prbImpact.nrb} PRB @ ${prbImpact.scsKHz} kHz): ${
        prbImpact.affectedPrbCount > 0
          ? `PRB ${prbImpact.affectedRanges} affected (${prbImpact.affectedPrbCount} PRB, ${prbImpact.pctOfPrbs.toFixed(1)}%). Worst IoT ${prbImpact.worstIoTDb.toFixed(2)} dB at PRB ${prbImpact.worstPrb}.`
          : prbImpact.guardBandOnlyHits > 0
            ? 'Interference falls only inside guard band; 0 PRBs affected.'
            : 'Clean channel (0 PRBs affected).'
      }`
    : `${victim.name} (${victim.low.toFixed(2)}-${victim.high.toFixed(2)} MHz): ${victimHits.length} hitting product(s).`;

  return (
    <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden space-y-4 pb-4">
      {/* Header & Victim Tabs */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Victim Channel &amp; PRB Grid Detail View
          </h3>
          <RefChip
            topic="nrbPrbGrid"
            customReferences={customReferences}
            onNavigateToReferences={onNavigateToReferences}
            label="PRB / NRB Ref"
          />
          <RefChip
            topic="pucchPrach"
            customReferences={customReferences}
            onNavigateToReferences={onNavigateToReferences}
            label="PUCCH / PRACH Ref"
          />
        </div>

        <div className="flex items-center gap-2 text-xs">
          {prbImpact && (
            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showPucchOverlay}
                onChange={(e) => setShowPucchOverlay(e.target.checked)}
                className="accent-cyan-500"
              />
              <span>PUCCH / PRACH overlay</span>
            </label>
          )}
          <button
            type="button"
            onClick={() =>
              exportSvgElement(svgRef.current, `victim_prb_${victim.id}`, 'svg')
            }
            className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
          >
            <Download className="w-3 h-3" /> SVG
          </button>
          <button
            type="button"
            onClick={() =>
              exportSvgElement(svgRef.current, `victim_prb_${victim.id}`, 'png')
            }
            className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer"
          >
            <Download className="w-3 h-3" /> PNG
          </button>
        </div>
      </div>

      {/* Victim selector pills/tabs */}
      <div className="px-4 flex flex-wrap items-center gap-1.5">
        {result.victims.map((v) => {
          const vHits = result.hits.filter(
            (h) => h.victimId === v.id && h.overlapMHz > 0 && !h.isSelfTdd && !h.isExternalScenario
          ).length;
          const active = v.id === victim.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelectVictim(v.id)}
              className={`px-3 py-1.5 rounded text-xs font-mono transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-cyan-600 text-white font-semibold'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50'
              }`}
            >
              {v.name} ({vHits})
            </button>
          );
        })}
      </div>

      {/* Summary Banner */}
      <div className="mx-4 px-3.5 py-2.5 rounded-md bg-slate-50 dark:bg-[#0A101E] border border-slate-200 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-slate-800 dark:text-slate-100">{summaryLine}</span>
        <div className="flex items-center gap-3 text-[11px] font-mono">
          {prbImpact?.pucchFlag && (
            <span className="text-rose-600 dark:text-rose-400 font-semibold">
              ▲ PUCCH edge region affected
            </span>
          )}
          {prbImpact?.prachFlag && (
            <span className="text-orange-600 dark:text-orange-400 font-semibold">
              ▲ PRACH region affected
            </span>
          )}
          {victim.duplex === 'TDD' && (
            <span className="text-slate-500 dark:text-slate-400">Impact applies to UL slots only</span>
          )}
        </div>
      </div>

      {/* IoT Heatmap Legend */}
      {prbImpact && (
        <div className="px-4 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3 font-mono">
            <span>PRB IoT Heatmap:</span>
            {[
              { label: 'Clean', color: '#334155' },
              { label: '0.1-1 dB', color: '#eab308' },
              { label: '1-3 dB', color: '#f97316' },
              { label: '3-6 dB', color: '#ef4444' },
              { label: '6+ dB', color: '#991b1b' },
            ].map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded-xs inline-block" style={{ backgroundColor: item.color }} />
                <span>{item.label}</span>
              </span>
            ))}
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs inline-block border border-slate-400 bg-stripes" />
              <span>Diagonal hatch = partial edge PRB</span>
            </span>
          </div>
          <span className="font-mono text-[11px]">
            Verify NRB against the 3GPP release your network uses.
          </span>
        </div>
      )}

      {/* Zoomed PRB Grid + Hitting Product Bars SVG */}
      <div className="relative overflow-x-auto px-4">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full min-w-[780px] h-auto block rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090F1C]"
          onMouseLeave={() => setHoveredPrb(null)}
        >
          <defs>
            <pattern
              id="partial-prb-hatch"
              width="5"
              height="5"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="5" stroke="#ffffff" strokeWidth="1.5" strokeOpacity="0.6" />
            </pattern>
            <clipPath id="victim-plot-clip">
              <rect x={padL} y={0} width={plotW} height={svgH} />
            </clipPath>
          </defs>

          {/* Frequency Axis */}
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map((frac) => {
            const f = viewLow + frac * (viewHigh - viewLow);
            const x = freqToX(f);
            return (
              <g key={frac}>
                <line
                  x1={x}
                  y1={24}
                  x2={x}
                  y2={svgH - 10}
                  className="stroke-slate-200/70 dark:stroke-slate-800/70"
                  strokeDasharray="2 3"
                />
                <text
                  x={x}
                  y={16}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
                >
                  {f.toFixed(2)} MHz
                </text>
              </g>
            );
          })}

          {/* Channel Outer Boundary */}
          <rect
            x={freqToX(victim.low)}
            y={prbRowY - 4}
            width={Math.max(2, freqToX(victim.high) - freqToX(victim.low))}
            height={prbRowH + 8}
            fill="rgba(16, 185, 129, 0.08)"
            stroke="#10b981"
            strokeWidth={1.5}
          />

          {/* Guard Bands & PRB Grid (LTE / NR) */}
          {prbImpact ? (
            <g>
              {/* Left Guard Band */}
              {prbImpact.gridLowMHz > victim.low + 0.001 && (
                <g>
                  <rect
                    x={freqToX(victim.low)}
                    y={prbRowY}
                    width={Math.max(1, freqToX(prbImpact.gridLowMHz) - freqToX(victim.low))}
                    height={prbRowH}
                    fill="#64748b"
                    fillOpacity={0.28}
                  />
                  <text
                    x={(freqToX(victim.low) + freqToX(prbImpact.gridLowMHz)) / 2}
                    y={prbRowY + prbRowH + 14}
                    textAnchor="middle"
                    className="fill-slate-400 font-mono text-[9px]"
                  >
                    guard
                  </text>
                </g>
              )}

              {/* Right Guard Band */}
              {victim.high > prbImpact.gridHighMHz + 0.001 && (
                <g>
                  <rect
                    x={freqToX(prbImpact.gridHighMHz)}
                    y={prbRowY}
                    width={Math.max(1, freqToX(victim.high) - freqToX(prbImpact.gridHighMHz))}
                    height={prbRowH}
                    fill="#64748b"
                    fillOpacity={0.28}
                  />
                  <text
                    x={(freqToX(prbImpact.gridHighMHz) + freqToX(victim.high)) / 2}
                    y={prbRowY + prbRowH + 14}
                    textAnchor="middle"
                    className="fill-slate-400 font-mono text-[9px]"
                  >
                    guard
                  </text>
                </g>
              )}

              {/* Individual PRB Cells */}
              {Array.from({ length: prbImpact.nrb }, (_, k) => {
                const pLow = prbImpact.gridLowMHz + k * prbImpact.prbWidthMHz;
                const pHigh = pLow + prbImpact.prbWidthMHz;
                const x1 = freqToX(pLow);
                const x2 = freqToX(pHigh);
                const w = Math.max(1, x2 - x1);
                const iot = prbImpact.perPrbIoTDb[k];
                const isPartial = prbImpact.partialEdgePrbs.includes(k);
                const labelStep = prbImpact.nrb <= 25 ? 1 : prbImpact.nrb <= 100 ? 5 : 20;

                return (
                  <g
                    key={k}
                    onMouseEnter={(e) => {
                      const rect = svgRef.current?.getBoundingClientRect();
                      setHoveredPrb({
                        index: k,
                        low: pLow,
                        high: pHigh,
                        iot,
                        intDbm: prbImpact.perPrbInterferenceDbm[k],
                        products: prbImpact.perPrbProducts[k],
                        isPartial,
                        x: e.clientX - (rect?.left ?? 0),
                        y: e.clientY - (rect?.top ?? 0),
                      });
                    }}
                  >
                    <rect
                      x={x1}
                      y={prbRowY}
                      width={w}
                      height={prbRowH}
                      fill={iotHeatColor(iot)}
                      stroke="#0f172a"
                      strokeWidth={prbImpact.nrb > 150 ? 0.25 : 0.6}
                    />
                    {isPartial && (
                      <rect
                        x={x1}
                        y={prbRowY}
                        width={w}
                        height={prbRowH}
                        fill="url(#partial-prb-hatch)"
                        className="pointer-events-none"
                      />
                    )}
                    {(k % labelStep === 0 || k === prbImpact.nrb - 1) && (
                      <text
                        x={x1 + w / 2}
                        y={prbRowY + prbRowH + 14}
                        textAnchor="middle"
                        className="fill-slate-500 dark:fill-slate-400 font-mono text-[8.5px]"
                      >
                        {k}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* PUCCH / PRACH Overlays */}
              {showPucchOverlay && (
                <g className="pointer-events-none">
                  {/* Low edge PUCCH */}
                  <rect
                    x={freqToX(prbImpact.gridLowMHz)}
                    y={prbRowY - 8}
                    width={Math.max(
                      4,
                      freqToX(prbImpact.gridLowMHz + edgeWidth * prbImpact.prbWidthMHz) -
                        freqToX(prbImpact.gridLowMHz)
                    )}
                    height={4}
                    fill="#06b6d4"
                  />
                  {/* High edge PUCCH */}
                  <rect
                    x={freqToX(prbImpact.gridHighMHz - edgeWidth * prbImpact.prbWidthMHz)}
                    y={prbRowY - 8}
                    width={Math.max(
                      4,
                      freqToX(prbImpact.gridHighMHz) -
                        freqToX(prbImpact.gridHighMHz - edgeWidth * prbImpact.prbWidthMHz)
                    )}
                    height={4}
                    fill="#06b6d4"
                  />
                  {prachStart !== undefined && prachStart >= 0 && prachStart < prbImpact.nrb && (
                    <rect
                      x={freqToX(prbImpact.gridLowMHz + prachStart * prbImpact.prbWidthMHz)}
                      y={prbRowY - 8}
                      width={Math.max(
                        6,
                        freqToX(
                          prbImpact.gridLowMHz +
                            Math.min(prbImpact.nrb, prachStart + prachWidth) * prbImpact.prbWidthMHz
                        ) - freqToX(prbImpact.gridLowMHz + prachStart * prbImpact.prbWidthMHz)
                      )}
                      height={4}
                      fill="#f59e0b"
                    />
                  )}
                </g>
              )}
            </g>
          ) : (
            <text
              x={freqToX(victim.centre)}
              y={prbRowY + 26}
              textAnchor="middle"
              className="fill-emerald-500 font-mono text-xs"
            >
              {victim.name} ({victim.low.toFixed(2)} - {victim.high.toFixed(2)} MHz)
            </text>
          )}

          {/* Left label for PRB grid */}
          <text x={10} y={prbRowY + 24} className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">
            {prbImpact ? 'PRB Grid' : 'Channel'}
          </text>

          {/* Hitting Products Bars Below Grid */}
          <text x={10} y={hitsStartY + 13} className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">
            Hitting IM
          </text>
          <g clipPath="url(#victim-plot-clip)">
            {displayedHits.map((h, i) => {
              const x1 = Math.max(padL, freqToX(h.product.low));
              const x2 = Math.min(padL + plotW, freqToX(h.product.high));
              const w = Math.max(4, x2 - x1);
              const y = hitsStartY + i * (hitBarH + hitGap);
              const color =
                h.product.type === 'HARMONIC'
                  ? '#a855f7'
                  : h.product.order === 3
                    ? '#ef4444'
                    : h.product.order === 5
                      ? '#f97316'
                      : '#eab308';
              const prbLabel =
                h.prb && !h.prb.guardBandOnly
                  ? `PRB ${h.prb.firstPrb}-${h.prb.lastPrb}`
                  : h.prb?.guardBandOnly
                    ? 'guard band only'
                    : `${h.overlapMHz.toFixed(1)} MHz`;

              return (
                <g key={h.id}>
                  <rect
                    x={x1}
                    y={y}
                    width={w}
                    height={hitBarH}
                    rx={2}
                    fill={color}
                    fillOpacity={0.82}
                  />
                  <text
                    x={x1 + 6}
                    y={y + 13.5}
                    className="fill-white font-mono text-[10px] font-semibold"
                  >
                    {h.product.formula} (Ord {h.product.order}) · {prbLabel}
                  </text>
                </g>
              );
            })}
            {displayedHits.length === 0 && (
              <text
                x={padL + 12}
                y={hitsStartY + 14}
                className="fill-slate-400 font-mono text-xs"
              >
                No conducted PIM or harmonic products hit this victim channel.
              </text>
            )}
          </g>
        </svg>

        {/* PRB Hover Tooltip */}
        {hoveredPrb && (
          <div
            style={{
              left: Math.min(Math.max(12, hoveredPrb.x + 12), 680),
              top: Math.max(8, hoveredPrb.y + 12),
            }}
            className="pointer-events-none absolute z-30 w-64 p-2.5 rounded-md bg-slate-950/95 text-slate-100 border border-slate-700 shadow-xl text-[11px] font-mono space-y-1"
          >
            <div className="text-cyan-400 font-semibold">
              PRB #{hoveredPrb.index} {hoveredPrb.isPartial ? '(Partial Edge)' : ''}
            </div>
            <div>
              Range: {hoveredPrb.low.toFixed(4)} - {hoveredPrb.high.toFixed(4)} MHz
            </div>
            <div>
              Interference:{' '}
              {Number.isFinite(hoveredPrb.intDbm) ? `${hoveredPrb.intDbm.toFixed(2)} dBm/PRB` : 'Clean'}
            </div>
            <div>IoT: {hoveredPrb.iot.toFixed(2)} dB</div>
            {hoveredPrb.products.length > 0 && (
              <div className="text-slate-400 pt-1 border-t border-slate-800">
                Sources: {hoveredPrb.products.slice(0, 3).join(', ')}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Per-PRB UL Interference vs Thermal Noise Floor Chart (Recharts) */}
      {prbImpact && (
        <div className="px-4 pt-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Estimated UL Interference per PRB (dBm/PRB) vs Thermal Noise Floor
              </h4>
              <RefChip
                topic="perPrbOss"
                customReferences={customReferences}
                onNavigateToReferences={onNavigateToReferences}
                label="OSS Counters Ref"
              />
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Noise Floor: {prbImpact.perPrbNoiseFloorDbm.toFixed(2)} dBm/PRB ({(prbImpact.prbWidthMHz * 1000).toFixed(0)} kHz)
            </span>
          </div>

          <div className="h-56 w-full border border-slate-200 dark:border-slate-800 rounded-md p-2 bg-slate-50/40 dark:bg-[#090F1C]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={perPrbChartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis
                  dataKey="prb"
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  label={{ value: 'PRB Index', position: 'insideBottomRight', offset: -2, fontSize: 10, fill: '#94a3b8' }}
                />
                <YAxis
                  domain={[perPrbAxis.lo, perPrbAxis.hi]}
                  allowDataOverflow
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  unit=" dBm"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090f1c',
                    borderColor: '#334155',
                    fontSize: '11px',
                    fontFamily: 'IBM Plex Mono, monospace',
                    color: '#f1f5f9',
                  }}
                  formatter={(
                    _value: unknown,
                    _name: unknown,
                    props: { payload?: { isClean?: boolean; iotDb?: number; interferenceDbm?: number | null } }
                  ) => {
                    if (props.payload?.isClean) return ['Clean (no IM)', 'Interference'];
                    return [
                      `${props.payload?.interferenceDbm} dBm/PRB (IoT ${props.payload?.iotDb ?? 0} dB)`,
                      'Interference',
                    ];
                  }}
                  labelFormatter={(l) => `PRB #${l}`}
                />
                <ReferenceLine
                  y={Number(prbImpact.perPrbNoiseFloorDbm.toFixed(2))}
                  stroke="#06b6d4"
                  strokeDasharray="4 4"
                  label={{
                    value: `Thermal NF ${prbImpact.perPrbNoiseFloorDbm.toFixed(1)} dBm`,
                    fill: '#06b6d4',
                    fontSize: 10,
                    position: 'insideTopRight',
                  }}
                />
                <Bar dataKey="range" fill="#ef4444" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Mitigation note: {prbImpact.mitigationHint}
          </p>
        </div>
      )}
    </div>
  );
};
