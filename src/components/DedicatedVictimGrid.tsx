import React, { useMemo } from 'react';
import { computeDesenseDb, isConductedActiveHit } from '../engine/pimEngine';
import { CheckCircle2, Crosshair, Microscope } from 'lucide-react';
import { AnalysisResult, Carrier, Hit } from '../data/types';

interface DedicatedVictimGridProps {
  result: AnalysisResult;
  carriers: Carrier[];
  carrierDeltasDb: Record<string, number>;
  onChangeCarrierDelta: (carrierId: string, db: number) => void;
  onInspectVictimDetail: (victimId: string) => void;
}

const ORDER_COLORS: Record<number, string> = {
  2: '#a855f7',
  3: '#e11d48',
  4: '#f59e0b',
  5: '#d97706',
  6: '#14b8a6',
  7: '#7c3aed',
};

function getHitColor(order: number, isHarmonic: boolean): string {
  if (isHarmonic) return ORDER_COLORS[order] ?? '#a855f7';
  if (order === 3) return '#e11d48';
  if (order === 5) return '#d97706';
  if (order === 7) return '#7c3aed';
  return '#ec4899';
}

export const DedicatedVictimGrid: React.FC<DedicatedVictimGridProps> = ({
  result,
  carriers,
  carrierDeltasDb,
  onChangeCarrierDelta,
  onInspectVictimDetail,
}) => {
  const carrierMap = useMemo(
    () => new Map(carriers.map((c) => [c.id, c])),
    [carriers]
  );

  // Group direct overlapping non-external hits per victim channel
  const groupedVictims = useMemo(() => {
    const map = new Map<string, Hit[]>();
    for (const h of result.hits) {
      if (!isConductedActiveHit(h)) continue;
      const arr = map.get(h.victimId) ?? [];
      arr.push(h);
      map.set(h.victimId, arr);
    }

    return Array.from(map.entries())
      .map(([victimId, hits]) => {
        const sorted = [...hits].sort((a, b) => b.desenseDb - a.desenseDb);
        const primary = sorted[0];
        const victim = result.victims.find((v) => v.id === victimId);
        // Power sum of all conducted products in this channel (same as the dashboard totals table)
        const sumMw = hits.reduce(
          (acc, h) => acc + (Number.isFinite(h.pimInVictimDbm) ? Math.pow(10, h.pimInVictimDbm / 10) : 0),
          0
        );
        const totalDbm = sumMw > 0 ? 10 * Math.log10(sumMw) : -Infinity;
        const totalDesenseDb = Number.isFinite(totalDbm)
          ? computeDesenseDb(totalDbm, primary.noiseFloorDbm)
          : 0;
        return {
          victimId,
          victim,
          primary,
          hits: sorted,
          totalDbm,
          totalDesenseDb,
        };
      })
      .sort((a, b) => b.totalDesenseDb - a.totalDesenseDb);
  }, [result]);

  return (
    <section className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      <div className="px-4 py-3 bg-slate-50/80 dark:bg-[#0A101E] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Microscope className="w-4 h-4 text-rose-500 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Dedicated Individual Victim RX Analyzers (Zoomed Overlap per Jammed Channel)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Isolated high-resolution frequency window per impacted uplink receiver showing exact bandwidth overlap, noise floor, and live mitigation tuning
            </p>
          </div>
        </div>
        <div
          className={`font-mono text-xs font-semibold ${
            groupedVictims.length > 0
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {groupedVictims.length > 0
            ? `${groupedVictims.length} Jammed Victim Channel${groupedVictims.length !== 1 ? 's' : ''}`
            : '0 Jammed Channels (All Clear)'}
        </div>
      </div>

      {groupedVictims.length === 0 ? (
        <div className="p-8 text-center text-xs font-mono text-slate-500 dark:text-slate-400 flex flex-col items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          <span>
            All active uplink receiver channels have 0% PIM or harmonic bandwidth overlap.
          </span>
        </div>
      ) : (
        <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
          {groupedVictims.map((group) => {
            const { victimId, victim, primary, hits } = group;
            const rxLow = primary.victimLow;
            const rxHigh = primary.victimHigh;
            const rxBw = Math.max(0.2, rxHigh - rxLow);
            const rxCentre = (rxLow + rxHigh) / 2;
            const spanPad = Math.max(3, rxBw * 0.75);
            const fMin = rxLow - spanPad;
            const fMax = rxHigh + spanPad;

            const topPim = Math.max(
              primary.pimInVictimDbm,
              ...hits.slice(0, 6).map((h) => h.pimInVictimDbm)
            );
            const dbmTop = Math.max(-70, Math.ceil((topPim + 15) / 10) * 10);
            const dbmBottom = Math.min(-125, Math.floor((primary.noiseFloorDbm - 20) / 10) * 10);
            const dbmSpan = Math.max(20, dbmTop - dbmBottom);

            const svgW = 540;
            const svgH = 225;
            const padL = 52;
            const padR = 14;
            const padT = 18;
            const padB = 28;
            const plotW = svgW - padL - padR;
            const plotH = svgH - padT - padB;

            const fx = (f: number) => padL + ((f - fMin) / Math.max(1e-6, fMax - fMin)) * plotW;
            const fy = (dbm: number) => {
              const clamped = Math.max(dbmBottom, Math.min(dbmTop, dbm));
              return padT + ((dbmTop - clamped) / dbmSpan) * plotH;
            };

            const rxX1 = fx(rxLow);
            const rxX2 = fx(rxHigh);
            const rxW = Math.max(4, rxX2 - rxX1);

            const ovLow = Math.max(rxLow, primary.product.low);
            const ovHigh = Math.min(rxHigh, primary.product.high);
            const ovX1 = fx(ovLow);
            const ovX2 = fx(ovHigh);
            const ovW = Math.max(4, ovX2 - ovX1);

            const yNoise = fy(primary.noiseFloorDbm);
            const yInBand = fy(primary.pimInVictimDbm);
            const baseY = padT + plotH;

            // Dominant aggressor carrier for inline mitigation tuning
            const domTerm = primary.product.terms[0];
            const domCarrier = domTerm ? carrierMap.get(domTerm.carrierId) : undefined;
            const domDelta = domCarrier ? carrierDeltasDb[domCarrier.id] ?? 0 : 0;

            const victimCarrier = victim?.carrierId ? carrierMap.get(victim.carrierId) : undefined;

            return (
              <div
                key={victimId}
                className="rounded-lg border border-rose-500/45 bg-white dark:bg-[#0B1221] overflow-hidden flex flex-col"
              >
                {/* Card Header */}
                <div className="px-3.5 py-2.5 bg-rose-500/10 border-b border-rose-500/30 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400 truncate">
                      VICTIM RX: {primary.victimName}
                    </span>
                    {victimCarrier && (
                      <span className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-[10px] text-slate-700 dark:text-slate-300">
                        {victimCarrier.pathGroup}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-mono text-[10px] font-bold tabular-nums">
                      HIT {primary.pctOfVictim.toFixed(0)}% RX BW ({primary.overlapMHz.toFixed(1)} MHz)
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectVictimDetail(victimId)}
                      title="Open full PRB grid and deep dive for this victim"
                      className="p-1 rounded border border-rose-500/40 text-rose-600 dark:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Zoomed RF Spectrum SVG */}
                <div className="bg-white dark:bg-[#070C17]">
                  <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto block">
                    <defs>
                      <clipPath id={`victim-clip-${victimId.replace(/[^a-zA-Z0-9_-]/g, '_')}`}>
                        <rect x={padL} y={padT} width={plotW} height={plotH} />
                      </clipPath>
                    </defs>

                    {/* Graticule */}
                    {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                      const y = padT + t * plotH;
                      const val = dbmTop - t * dbmSpan;
                      return (
                        <g key={`y-${t}`}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={padL + plotW}
                            y2={y}
                            className="stroke-slate-200 dark:stroke-slate-800"
                            strokeDasharray="2 2"
                          />
                          <text
                            x={padL - 5}
                            y={y + 3}
                            textAnchor="end"
                            className="fill-slate-500 dark:fill-slate-400 font-mono text-[9px]"
                          >
                            {Math.round(val)}
                          </text>
                        </g>
                      );
                    })}
                    {[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => {
                      const x = padL + t * plotW;
                      const f = fMin + t * (fMax - fMin);
                      return (
                        <g key={`x-${t}`}>
                          <line
                            x1={x}
                            y1={padT}
                            x2={x}
                            y2={baseY}
                            className="stroke-slate-200 dark:stroke-slate-800"
                            strokeDasharray="2 2"
                          />
                          <text
                            x={x}
                            y={svgH - 8}
                            textAnchor="middle"
                            className="fill-slate-500 dark:fill-slate-400 font-mono text-[9px]"
                          >
                            {f.toFixed(1)}M
                          </text>
                        </g>
                      );
                    })}

                    <g clipPath={`url(#victim-clip-${victimId.replace(/[^a-zA-Z0-9_-]/g, '_')})`}>
                      {/* RX Passband (Emerald Dashed) */}
                      <rect
                        x={rxX1}
                        y={padT}
                        width={rxW}
                        height={plotH}
                        fill="#10b981"
                        fillOpacity={0.1}
                        stroke="#10b981"
                        strokeWidth={1.3}
                        strokeDasharray="4 3"
                      />
                      <text
                        x={rxX1 + 5}
                        y={padT + 12}
                        className="fill-emerald-600 dark:fill-emerald-400 font-mono text-[9px] font-semibold"
                      >
                        RX Passband ({rxBw.toFixed(1)} MHz)
                      </text>

                      {/* Jammed Overlap Slice (Crimson) */}
                      <rect
                        x={ovX1}
                        y={padT}
                        width={ovW}
                        height={plotH}
                        fill="#e11d48"
                        fillOpacity={0.2}
                        stroke="#e11d48"
                        strokeWidth={1.4}
                      />

                      {/* Offending PIM / Harmonic Spectral Masks (Top 5) */}
                      {hits.slice(0, 5).map((h, idx) => {
                        const xL = fx(h.product.low);
                        const xR = fx(h.product.high);
                        const w = Math.max(6, xR - xL);
                        const yP = fy(h.pimInVictimDbm);
                        const shoulder = Math.min(10, w * 0.15);
                        const color = getHitColor(h.product.order, h.product.type === 'HARMONIC');
                        const pts = `${xL},${baseY} ${xL + shoulder},${yP} ${xL + w - shoulder},${yP} ${xL + w},${baseY}`;
                        return (
                          <g key={h.id}>
                            <polygon
                              points={pts}
                              fill={color}
                              fillOpacity={idx === 0 ? 0.3 : 0.16}
                              stroke={color}
                              strokeWidth={idx === 0 ? 2 : 1.2}
                            />
                            {idx === 0 && (
                              <text
                                x={Math.max(padL + 60, Math.min(padL + plotW - 60, (xL + xR) / 2))}
                                y={Math.max(padT + 24, yP - 5)}
                                textAnchor="middle"
                                fill={color}
                                className="font-mono text-[9.5px] font-bold"
                              >
                                {h.product.formula} ({h.pimInVictimDbm.toFixed(1)} dBm)
                              </text>
                            )}
                          </g>
                        );
                      })}

                      {/* Thermal Noise Floor Line */}
                      <line
                        x1={padL}
                        y1={yNoise}
                        x2={padL + plotW}
                        y2={yNoise}
                        stroke="#64748b"
                        strokeWidth={1.3}
                        strokeDasharray="3 3"
                      />
                      <text
                        x={padL + 6}
                        y={yNoise - 4}
                        className="fill-slate-500 dark:fill-slate-400 font-mono text-[8.5px]"
                      >
                        Noise Floor ({primary.noiseFloorDbm.toFixed(1)} dBm)
                      </text>

                      {/* Worst In-Band PIM Reference Line */}
                      <line
                        x1={padL}
                        y1={yInBand}
                        x2={padL + plotW}
                        y2={yInBand}
                        stroke="#e11d48"
                        strokeWidth={1.2}
                        strokeDasharray="2 2"
                      />
                    </g>

                    <rect
                      x={padL}
                      y={padT}
                      width={plotW}
                      height={plotH}
                      fill="none"
                      className="stroke-slate-300 dark:stroke-slate-700"
                    />
                  </svg>
                </div>

                {/* Telemetry Strip & Inline Mitigation Slider */}
                <div className="px-3.5 py-2.5 bg-slate-50/80 dark:bg-[#0A101E] border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="grid grid-cols-4 gap-2 text-[11px] font-mono">
                    <div>
                      <div className="text-[9.5px] uppercase text-slate-400">RX Centre</div>
                      <div className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {rxCentre.toFixed(1)} MHz
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] uppercase text-slate-400">Channel BW</div>
                      <div className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {rxBw.toFixed(1)} MHz
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] uppercase text-slate-400" title="All conducted products in this channel, power-summed">
                        In-Band PIM (all)
                      </div>
                      <div className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                        {Number.isFinite(group.totalDbm) ? group.totalDbm.toFixed(1) : '--'} dBm
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] uppercase text-slate-400" title="Noise rise from all conducted products in this channel">
                        Noise Rise (all)
                      </div>
                      <div className="font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                        +{group.totalDesenseDb.toFixed(2)} dB
                      </div>
                    </div>
                  </div>

                  {domCarrier && (
                    <div className="p-2 rounded bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="flex items-center justify-between text-[10.5px] font-mono">
                        <span className="font-semibold text-cyan-700 dark:text-cyan-400">
                          Quick Mitigation Tuning ({domCarrier.id} {domCarrier.bandId})
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          Cause: {primary.product.formula} ({hits.length} hit{hits.length !== 1 ? 's' : ''})
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-mono">
                        <span className="text-slate-500 dark:text-slate-400 shrink-0">
                          {domCarrier.id} Delta:
                        </span>
                        <input
                          type="range"
                          min={-15}
                          max={6}
                          step={0.5}
                          value={domDelta}
                          onChange={(e) =>
                            onChangeCarrierDelta(domCarrier.id, parseFloat(e.target.value))
                          }
                          className="flex-1 accent-cyan-500 cursor-pointer"
                        />
                        <span className="w-16 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {domDelta > 0 ? `+${domDelta.toFixed(1)}` : domDelta.toFixed(1)} dB
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
