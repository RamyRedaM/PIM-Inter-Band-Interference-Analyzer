import React, { useMemo } from 'react';
import { isConductedActiveHit } from '../engine/pimEngine';
import { Activity, AlertTriangle, CheckCircle2, Radio, Zap } from 'lucide-react';
import { AnalysisResult, Carrier } from '../data/types';

interface KpiSummaryStripProps {
  nominalCarriers: Carrier[];
  effectiveCarriers: Carrier[];
  result: AnalysisResult;
  hasPowerOffset: boolean;
}

function dbmToWatts(dbm: number): number {
  return Math.pow(10, dbm / 10) / 1000;
}

function wattsToDbm(watts: number): number {
  if (watts <= 0) return -100;
  return 10 * Math.log10(watts * 1000);
}

function formatWatts(w: number): string {
  if (w >= 100) return `${w.toFixed(0)} W`;
  if (w >= 10) return `${w.toFixed(1)} W`;
  if (w >= 1) return `${w.toFixed(2)} W`;
  return `${(w * 1000).toFixed(0)} mW`;
}

export const KpiSummaryStrip: React.FC<KpiSummaryStripProps> = ({
  nominalCarriers,
  effectiveCarriers,
  result,
  hasPowerOffset,
}) => {
  const stats = useMemo(() => {
    const activeNom = nominalCarriers.filter((c) => c.enabled);
    const activeEff = effectiveCarriers.filter((c) => c.enabled);

    const nomWatts = activeNom.reduce((acc, c) => acc + dbmToWatts(c.txPowerDbm), 0);
    const effWatts = activeEff.reduce((acc, c) => acc + dbmToWatts(c.txPowerDbm), 0);
    const nomDbm = wattsToDbm(nomWatts);
    const effDbm = wattsToDbm(effWatts);

    let im3Count = 0;
    let im5Count = 0;
    let im7PlusCount = 0;
    let harmCount = 0;
    for (const p of result.products) {
      if (p.type === 'HARMONIC') {
        harmCount++;
      } else if (p.order === 3) {
        im3Count++;
      } else if (p.order === 5) {
        im5Count++;
      } else if (p.order >= 7) {
        im7PlusCount++;
      }
    }

    const activeHits = result.hits.filter(
      (h) => isConductedActiveHit(h)
    );
    const uniqueVictimIds = new Set(activeHits.map((h) => h.victimId));
    const worstHit = [...activeHits].sort((a, b) => b.desenseDb - a.desenseDb)[0] ?? null;
    // Worst receive channel with all conducted products power-summed (matches the dashboard totals)
    const worstChannel =
      [...(result.victimAggregates ?? [])]
        .filter((v) => Number.isFinite(v.totalInterferenceDbm))
        .sort((a, b) => b.aggregateDesenseDb - a.aggregateDesenseDb)[0] ?? null;

    return {
      activeCount: activeEff.length,
      nomWatts,
      effWatts,
      nomDbm,
      effDbm,
      totalProducts: result.products.length,
      im3Count,
      im5Count,
      im7PlusCount,
      harmCount,
      jammedVictimCount: uniqueVictimIds.size,
      worstHit,
      worstChannel,
    };
  }, [nominalCarriers, effectiveCarriers, result]);

  const isJammed = stats.jammedVictimCount > 0;

  return (
    <section
      aria-label="RF Site Executive KPI Summary"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
    >
      {/* 1. Total Transmit Power (dBm & Watts) */}
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 flex flex-col justify-between gap-1">
        <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
          <span>Total Transmit Power</span>
          <Zap className="w-3.5 h-3.5 text-cyan-500" />
        </div>
        <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
          {stats.activeCount > 0 ? `${stats.effDbm.toFixed(1)} dBm` : '-- dBm'}
        </div>
        <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
          {stats.activeCount > 0
            ? hasPowerOffset
              ? `${formatWatts(stats.effWatts)} Eff. (Nom: ${stats.nomDbm.toFixed(1)} dBm / ${formatWatts(stats.nomWatts)})`
              : `${formatWatts(stats.nomWatts)} (${stats.activeCount} Active Carrier${stats.activeCount !== 1 ? 's' : ''})`
            : 'No enabled carriers'}
        </div>
      </div>

      {/* 2. Active PIM & Harmonic Products */}
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 flex flex-col justify-between gap-1">
        <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
          <span>Active PIM &amp; Harmonics</span>
          <Activity className="w-3.5 h-3.5 text-indigo-400" />
        </div>
        <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
          {stats.totalProducts.toLocaleString()} Products
        </div>
        <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
          IM3: {stats.im3Count} | IM5: {stats.im5Count} | IM7+: {stats.im7PlusCount} | Harm: {stats.harmCount}
        </div>
      </div>

      {/* 3. Victim RX Impact Status */}
      <div
        className={`rounded-lg px-4 py-3 border flex flex-col justify-between gap-1 ${
          isJammed
            ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800/70'
            : 'bg-emerald-50/60 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-800/60'
        }`}
      >
        <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-semibold text-slate-600 dark:text-slate-300">
          <span>Victim RX Impact Status</span>
          {isJammed ? (
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          )}
        </div>
        <div
          className={`text-xl font-mono font-bold tabular-nums ${
            isJammed
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {isJammed
            ? `${stats.jammedVictimCount} Jammed RX`
            : '0 Hits (Protected)'}
        </div>
        <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 truncate">
          {stats.worstHit
            ? `${stats.worstHit.victimName.split(' (')[0]}: ${stats.worstHit.pctOfVictim.toFixed(0)}% RX BW (${stats.worstHit.overlapMHz.toFixed(1)} MHz)`
            : 'All uplink channels clear of direct hits'}
        </div>
      </div>

      {/* 4. Worst In-Band PIM & Desensitization */}
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 flex flex-col justify-between gap-1">
        <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
          <span title="Worst receive channel, all conducted products power-summed">Worst In-Band PIM (all products)</span>
          <Radio className="w-3.5 h-3.5 text-amber-500" />
        </div>
        <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
          {stats.worstChannel
            ? `${stats.worstChannel.totalInterferenceDbm.toFixed(1)} dBm`
            : '-- dBm'}
        </div>
        <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
          {stats.worstChannel
            ? `${stats.worstChannel.victimName.split(' (')[0]}: +${stats.worstChannel.aggregateDesenseDb.toFixed(2)} dB noise rise (${stats.worstChannel.hitCount} products)`
            : 'Uplink receiver sensitivity intact'}
        </div>
      </div>
    </section>
  );
};
