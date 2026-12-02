import React, { useMemo } from 'react';
import { isConductedActiveHit } from '../engine/pimEngine';
import { Check, RotateCcw, Sliders } from 'lucide-react';
import { AnalysisResult, AnalysisSettings, Carrier } from '../data/types';

interface PowerSensitivityPanelProps {
  nominalCarriers: Carrier[];
  masterDeltaDb: number;
  carrierDeltasDb: Record<string, number>;
  settings: AnalysisSettings;
  result: AnalysisResult;
  onChangeMasterDelta: (db: number) => void;
  onChangeCarrierDelta: (carrierId: string, db: number) => void;
  onResetDeltas: () => void;
  onApplyDeltasToSite: () => void;
  onChangeIm3RefDbc: (im3RefDbc: number) => void;
}

const PIM_RATING_PRESETS = [
  { value: -160, label: 'Excellent Feeder (-160 dBc @ 2x43 dBm)' },
  { value: -153, label: 'High-Grade Spec (-153 dBc @ 2x43 dBm)' },
  { value: -150, label: 'Standard Telecom Pass (-150 dBc @ 2x43 dBm)' },
  { value: -140, label: 'Marginal Connector (-140 dBc @ 2x43 dBm)' },
  { value: -125, label: 'Corroded Joint (-125 dBc @ 2x43 dBm)' },
  { value: -110, label: 'Severe Rusty Bolt (-110 dBc @ 2x43 dBm)' },
];

function dbmToWatts(dbm: number): number {
  return Math.pow(10, dbm / 10) / 1000;
}

function formatW(w: number): string {
  return w >= 1 ? `${w.toFixed(1)} W` : `${(w * 1000).toFixed(0)} mW`;
}

export const PowerSensitivityPanel: React.FC<PowerSensitivityPanelProps> = ({
  nominalCarriers,
  masterDeltaDb,
  carrierDeltasDb,
  settings,
  result,
  onChangeMasterDelta,
  onChangeCarrierDelta,
  onResetDeltas,
  onApplyDeltasToSite,
  onChangeIm3RefDbc,
}) => {
  const activeCarriers = useMemo(
    () => nominalCarriers.filter((c) => c.enabled),
    [nominalCarriers]
  );

  const hasOffsets = useMemo(() => {
    if (Math.abs(masterDeltaDb) > 0.01) return true;
    return activeCarriers.some((c) => Math.abs(carrierDeltasDb[c.id] ?? 0) > 0.01);
  }, [masterDeltaDb, carrierDeltasDb, activeCarriers]);

  const worstHit = useMemo(() => {
    const activeHits = result.hits.filter(
      (h) => isConductedActiveHit(h)
    );
    return [...activeHits].sort((a, b) => b.desenseDb - a.desenseDb)[0] ?? null;
  }, [result.hits]);

  const worstChannelTotal = useMemo(() => {
    if (!worstHit) return null;
    return (result.victimAggregates ?? []).find((v) => v.victimId === worstHit.victimId) ?? null;
  }, [worstHit, result.victimAggregates]);

  // The rating applies to the system types used on this site only; other types keep their values
  const siteSystemTypes = useMemo(
    () => Array.from(new Set(activeCarriers.map((c) => c.systemType))),
    [activeCarriers]
  );
  const siteRatings = siteSystemTypes.map((t) => settings.im3RefDbcBySystem[t]);
  const isMixed = siteRatings.some((v) => Math.abs(v - siteRatings[0]) > 0.01);
  const currentIm3Ref = siteRatings[0] ?? settings.im3RefDbcBySystem.OUTDOOR_PASSIVE_ANTENNA;
  const isPresetMatch =
    !isMixed && PIM_RATING_PRESETS.some((p) => Math.abs(p.value - currentIm3Ref) < 0.01);

  return (
    <section className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Sliders className="w-4 h-4 text-cyan-500 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Master Carrier Power Sensitivity &amp; PIM Mitigation Simulator
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tune Tx power back-off in real time to evaluate non-linear PIM reduction and uplink desense recovery
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Site PIM Rating:
          </label>
          <select
            value={isMixed ? 'MIXED' : isPresetMatch ? String(currentIm3Ref) : 'CUSTOM'}
            title={`Applies to the system types on this site: ${siteSystemTypes.join(', ') || 'none'}. Other system types keep their Settings values.`}
            onChange={(e) => {
              if (e.target.value === 'CUSTOM' || e.target.value === 'MIXED') return;
              onChangeIm3RefDbc(parseFloat(e.target.value));
            }}
            aria-label="System PIM Rating preset"
            className="bg-slate-50 dark:bg-[#090F1D] border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-900 dark:text-slate-100"
          >
            {PIM_RATING_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
            {isMixed && (
              <option value="MIXED">Mixed ({siteRatings.join(' / ')} dBc, set per type in Settings)</option>
            )}
            {!isMixed && !isPresetMatch && (
              <option value="CUSTOM">Custom ({currentIm3Ref} dBc @ 2x43 dBm)</option>
            )}
          </select>

          {hasOffsets && (
            <>
              <button
                type="button"
                onClick={onResetDeltas}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset 0 dB
              </button>
              <button
                type="button"
                onClick={onApplyDeltasToSite}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-medium cursor-pointer"
              >
                <Check className="w-3 h-3" /> Apply to Site
              </button>
            </>
          )}
        </div>
      </div>

      <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Sliders */}
        <div className="lg:col-span-7 space-y-3">
          {/* Master Offset Slider */}
          <div className="p-3 rounded-md bg-slate-50 dark:bg-[#090F1C] border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="font-semibold text-cyan-700 dark:text-cyan-400">
                All Carriers Master Power Offset
              </span>
              <span className="font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {masterDeltaDb > 0 ? `+${masterDeltaDb.toFixed(1)}` : masterDeltaDb.toFixed(1)} dB
              </span>
            </div>
            <input
              type="range"
              min={-12}
              max={6}
              step={0.5}
              value={masterDeltaDb}
              onChange={(e) => onChangeMasterDelta(parseFloat(e.target.value))}
              className="w-full accent-cyan-500 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>-12 dB</span>
              <span>-6 dB</span>
              <span>-3 dB</span>
              <span>0 dB (Nominal)</span>
              <span>+3 dB</span>
              <span>+6 dB</span>
            </div>
          </div>

          {/* Per-Carrier Power Tuning Sliders */}
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {activeCarriers.map((c) => {
              const delta = carrierDeltasDb[c.id] ?? 0;
              const effDbm = c.txPowerDbm + delta + masterDeltaDb;
              const effW = dbmToWatts(effDbm);
              return (
                <div
                  key={c.id}
                  className="grid grid-cols-12 items-center gap-2 text-xs font-mono px-2.5 py-1.5 rounded border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0A101E]"
                >
                  <div className="col-span-4 truncate text-slate-700 dark:text-slate-200">
                    <span className="font-semibold text-cyan-700 dark:text-cyan-400">{c.id}</span>{' '}
                    <span>{c.bandId}</span>{' '}
                    <span className="text-slate-400">({c.dlCentre} MHz)</span>
                  </div>
                  <div className="col-span-4 flex items-center">
                    <input
                      type="range"
                      min={-15}
                      max={6}
                      step={0.5}
                      value={delta}
                      onChange={(e) => onChangeCarrierDelta(c.id, parseFloat(e.target.value))}
                      className="w-full accent-blue-500 cursor-pointer"
                    />
                  </div>
                  <div className="col-span-4 text-right tabular-nums">
                    <span
                      className={
                        delta !== 0 || masterDeltaDb !== 0
                          ? 'text-cyan-700 dark:text-cyan-400 font-semibold'
                          : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)} dB
                    </span>
                    <span className="text-slate-400 mx-1">·</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {effDbm.toFixed(1)} dBm
                    </span>
                    <span className="text-[10px] text-slate-400 ml-1">({formatW(effW)})</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Non-Linear Scaling Law & Live Target Feedback */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-3 p-3.5 rounded-md bg-slate-50/90 dark:bg-[#090F1C] border border-slate-200 dark:border-slate-800 text-xs">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                Non-Linear Power Scaling Law
              </span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                Slope s = {settings.powerSlopeFactor}
              </span>
            </div>

            <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                For 3rd-order intermodulation (<span className="font-mono font-semibold">2*f_a - f_b</span>), PIM power scales at{' '}
                <span className="font-mono font-semibold">2*s</span> with carrier <span className="font-mono">a</span> and{' '}
                <span className="font-mono font-semibold">1*s</span> with carrier <span className="font-mono">b</span>.
              </p>
              <ul className="space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                <li>• -3 dB on carrier a reduces IM3 by {(6 * settings.powerSlopeFactor).toFixed(1)} dB (2:1 slope)</li>
                <li>• -3 dB on carrier b reduces IM3 by {(3 * settings.powerSlopeFactor).toFixed(1)} dB (1:1 slope)</li>
                <li>• -3 dB on all carriers reduces IM3 by {(9 * settings.powerSlopeFactor).toFixed(1)} dB (3:1 combined)</li>
                <li>• -3 dB reduces k-th harmonic by {(3 * 2 * settings.powerSlopeFactor).toFixed(1)} dB (2nd) to {(3 * 3 * settings.powerSlopeFactor).toFixed(1)} dB (3rd)</li>
              </ul>
            </div>
          </div>

          <div
            className={`p-2.5 rounded border font-mono text-[11px] ${
              worstHit
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {worstHit ? (
              <div className="space-y-0.5">
                <div className="font-semibold">
                  Dominant Product: {worstHit.product.formula} (Ord {worstHit.product.order}) -&gt; {worstHit.victimName.split(' (')[0]}
                </div>
                <div className="tabular-nums">
                  This product: {worstHit.pimInVictimDbm.toFixed(1)} dBm · Desense: +{worstHit.desenseDb.toFixed(2)} dB · Overlap: {worstHit.pctOfVictim.toFixed(0)}%
                </div>
                {worstChannelTotal && (
                  <div className="tabular-nums">
                    Channel total ({worstChannelTotal.hitCount} products): {worstChannelTotal.totalInterferenceDbm.toFixed(1)} dBm · Desense: +{worstChannelTotal.aggregateDesenseDb.toFixed(2)} dB
                  </div>
                )}
              </div>
            ) : (
              <div>
                All uplink receiver channels are clear. Adjust sliders to verify power headroom.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
