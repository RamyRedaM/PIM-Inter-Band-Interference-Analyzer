import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Cpu, Shuffle } from 'lucide-react';
import { AnalysisSettings, Carrier } from '../data/types';

interface PortAllocationPanelProps {
  carriers: Carrier[];
  effectiveCarriers: Carrier[];
  settings: AnalysisSettings;
  onChangeCarriers: (carriers: Carrier[]) => void;
  onChangeCrossPortIsolation: (isoDb: number) => void;
}

interface HwModulePreset {
  id: string;
  name: string;
  type: string;
  ports: number;
  desc: string;
  autoMap: (list: Carrier[]) => Carrier[];
}

const HW_MODULES: HwModulePreset[] = [
  {
    id: 'DUAL_4T4R',
    name: 'Dual-Band 4T4R RRH (B1+B3 Diplexed)',
    type: 'Dual-Band 4T4R',
    ports: 4,
    desc: 'Ports 1-2: Diplexed B1/B3 Feeder (Pol +45/-45) | Ports 3-4: Aux/High-Band',
    autoMap: (list) =>
      list.map((c, idx) => {
        const isB1B3 = ['B1', 'n1', 'B3', 'n3'].includes(c.bandId);
        const portNum = isB1B3 ? (idx % 2) + 1 : ((idx % 2) + 3);
        return { ...c, pathGroup: `Port ${portNum}` };
      }),
  },
  {
    id: 'TRIBAND_6T6R',
    name: 'Tri-Band 6T6R RRH (B28+B20+B8)',
    type: 'Tri-Band 6T6R',
    ports: 6,
    desc: 'Ports 1-2: 700 MHz | Ports 3-4: 800 MHz | Ports 5-6: 900 MHz',
    autoMap: (list) =>
      list.map((c, idx) => {
        let portNum = (idx % 6) + 1;
        if (c.dlCentre < 790) portNum = (idx % 2) + 1;
        else if (c.dlCentre < 870) portNum = (idx % 2) + 3;
        else if (c.dlCentre < 1000) portNum = (idx % 2) + 5;
        return { ...c, pathGroup: `Port ${portNum}` };
      }),
  },
  {
    id: 'HIGH_POWER_8T8R',
    name: '8T8R High-Power RRH (Ports 1-8)',
    type: '8T8R RRH',
    ports: 8,
    desc: 'Ports 1-4: Pol +45 Subarray | Ports 5-8: Pol -45 Subarray',
    autoMap: (list) =>
      list.map((c, idx) => ({ ...c, pathGroup: `Port ${(idx % 8) + 1}` })),
  },
  {
    id: 'MMIMO_AAU',
    name: '64T64R mMIMO AAU + Passive Low/Mid',
    type: 'mMIMO AAU + Passive',
    ports: 4,
    desc: 'Passive Low/Mid on Port 1-2 | mMIMO n78/n77 isolated on AAU Port',
    autoMap: (list) =>
      list.map((c, idx) => {
        if (c.systemType === 'OUTDOOR_MMIMO_AAU' || c.dlCentre >= 3000) {
          return { ...c, pathGroup: 'AAU-Port' };
        }
        return { ...c, pathGroup: `Port ${(idx % 2) + 1}` };
      }),
  },
  {
    id: 'GENERIC_2T2R',
    name: 'Standard 2T2R RRH (Ports 1 & 2)',
    type: '2T2R RRH',
    ports: 2,
    desc: 'Port 1: Main TX/RX (+45) | Port 2: Diversity TX/RX (-45)',
    autoMap: (list) =>
      list.map((c, idx) => ({ ...c, pathGroup: `Port ${(idx % 2) + 1}` })),
  },
  {
    id: 'SHARED_FEEDER',
    name: 'Single Shared Diplexed Feeder (All Port 1)',
    type: 'Shared Feeder',
    ports: 1,
    desc: 'All carriers diplexed onto Port 1 common feeder (worst-case 0 dB conducted PIM)',
    autoMap: (list) => list.map((c) => ({ ...c, pathGroup: 'Port 1' })),
  },
];

const ISOLATION_PRESETS = [
  { value: 20, label: '20 dB (Poor / Close Port Isolation)' },
  { value: 25, label: '25 dB (Standard Same-Ant Diff Port)' },
  { value: 30, label: '30 dB (Cross-Polar Base Station)' },
  { value: 35, label: '35 dB (High-Isolation Duplexer)' },
  { value: 40, label: '40 dB (Separate Physical Antennas)' },
];

const PORT_BADGE_COLORS = [
  'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40',
  'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/40',
  'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40',
  'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
  'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40',
  'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/40',
  'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/40',
  'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/40',
];

function dbmToWatts(dbm: number): number {
  return Math.pow(10, dbm / 10) / 1000;
}

function formatW(w: number): string {
  if (w >= 10) return `${w.toFixed(1)} W`;
  if (w >= 1) return `${w.toFixed(2)} W`;
  if (w > 0) return `${(w * 1000).toFixed(0)} mW`;
  return '0 W';
}

export const PortAllocationPanel: React.FC<PortAllocationPanelProps> = ({
  carriers,
  effectiveCarriers,
  settings,
  onChangeCarriers,
  onChangeCrossPortIsolation,
}) => {
  const [selectedHwId, setSelectedHwId] = useState<string>('MMIMO_AAU');
  const selectedHw = HW_MODULES.find((h) => h.id === selectedHwId) ?? HW_MODULES[0];

  const effMap = useMemo(
    () => new Map(effectiveCarriers.map((c) => [c.id, c])),
    [effectiveCarriers]
  );

  // Group enabled carriers by pathGroup (RF Port)
  const portSummary = useMemo(() => {
    const active = carriers.filter((c) => c.enabled);
    const groups = new Map<string, Carrier[]>();
    for (const c of active) {
      const key = c.pathGroup.trim() || 'Port 1';
      const arr = groups.get(key) ?? [];
      arr.push(c);
      groups.set(key, arr);
    }

    const entries = Array.from(groups.entries()).map(([portName, list]) => {
      const totalWatts = list.reduce((sum, c) => {
        const eff = effMap.get(c.id) ?? c;
        return sum + dbmToWatts(eff.txPowerDbm);
      }, 0);
      const totalDbm = totalWatts > 0 ? 10 * Math.log10(totalWatts * 1000) : 0;
      return {
        portName,
        carriers: list,
        totalWatts,
        totalDbm,
        isShared: list.length > 1,
      };
    });

    const sharedEntries = entries.filter((e) => e.isShared);
    const sharedCarrierCount = sharedEntries.reduce((s, e) => s + e.carriers.length, 0);

    return { entries, sharedEntries, sharedCarrierCount, activeCount: active.length };
  }, [carriers, effMap]);

  const crossPortIso = settings.isolationDb.SAME_ANTENNA_DIFF_PORT;
  const isoMatchesPreset = ISOLATION_PRESETS.some((p) => p.value === crossPortIso);

  return (
    <section className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      {/* Top Bar: Radio HW Module & Quick Port Mapping */}
      <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-[#0A101E] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
            <Cpu className="w-3.5 h-3.5 text-cyan-500" />
            Radio HW Architecture:
          </span>
          <select
            value={selectedHwId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedHwId(id);
              const hw = HW_MODULES.find((h) => h.id === id);
              if (hw) onChangeCarriers(hw.autoMap(carriers));
            }}
            aria-label="Radio Hardware Module preset"
            className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs font-medium text-slate-900 dark:text-slate-100"
          >
            {HW_MODULES.map((hw) => (
              <option key={hw.id} value={hw.id}>
                {hw.name}
              </option>
            ))}
          </select>
          <span className="hidden xl:inline-block text-[11px] font-mono text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800">
            {selectedHw.desc}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeCarriers(selectedHw.autoMap(carriers))}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-cyan-500/50 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 font-medium hover:bg-cyan-500/20 cursor-pointer"
            title="Auto-map carriers to selected radio hardware architecture"
          >
            <Shuffle className="w-3 h-3" /> Auto-Map HW
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeCarriers(carriers.map((c) => ({ ...c, pathGroup: 'Port 1' })))
            }
            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-rose-400 text-slate-700 dark:text-slate-200 cursor-pointer"
            title="Put all carriers on Port 1 (Shared Feeder, worst-case 0 dB conducted PIM)"
          >
            All Port 1 (Shared)
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeCarriers(
                carriers.map((c, idx) => ({ ...c, pathGroup: `Port ${(idx % 2) + 1}` }))
              )
            }
            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-cyan-500 text-slate-700 dark:text-slate-200 cursor-pointer"
            title="Distribute carriers across Port 1 and Port 2"
          >
            Split P1/P2
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeCarriers(
                carriers.map((c, idx) => ({ ...c, pathGroup: `Port ${(idx % 8) + 1}` }))
              )
            }
            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-slate-700 dark:text-slate-200 cursor-pointer"
            title="Isolate each carrier on its own dedicated RF port"
          >
            1 Port/CH
          </button>
        </div>
      </div>

      {/* Second Bar: Cross-Port Isolation & Sharing Status */}
      <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
            Cross-Port Isolation (Same Ant, Diff Port):
          </span>
          <select
            value={isoMatchesPreset ? String(crossPortIso) : 'CUSTOM'}
            onChange={(e) => {
              if (e.target.value === 'CUSTOM') return;
              onChangeCrossPortIsolation(parseFloat(e.target.value));
            }}
            aria-label="Cross-port isolation attenuation"
            className="bg-slate-50 dark:bg-[#090F1D] border border-slate-200 dark:border-slate-700 rounded px-2 py-0.5 text-[11px] font-mono text-slate-900 dark:text-slate-100"
          >
            {ISOLATION_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
            {!isoMatchesPreset && (
              <option value="CUSTOM">{crossPortIso} dB (Custom in Settings)</option>
            )}
          </select>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-mono font-semibold ${
            portSummary.sharedEntries.length > 0
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
          }`}
        >
          {portSummary.sharedEntries.length > 0 ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Direct Feeder PIM Risk: {portSummary.sharedEntries.map((e) => e.portName).join(', ')}{' '}
                shared by {portSummary.sharedCarrierCount} carriers (0 dB loss)
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                Isolated Architecture: All active carriers on separate RF ports ({crossPortIso} dB cross-port loss)
              </span>
            </>
          )}
        </div>
      </div>

      {/* Port Allocation Cards Grid */}
      <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {portSummary.entries.map((entry, idx) => {
          const badgeClass = PORT_BADGE_COLORS[idx % PORT_BADGE_COLORS.length];
          return (
            <div
              key={entry.portName}
              className={`p-2.5 rounded-md border text-xs flex flex-col gap-2 ${
                entry.isShared
                  ? 'border-rose-500/40 bg-rose-500/5 dark:bg-rose-950/15'
                  : 'border-emerald-500/35 bg-emerald-500/5 dark:bg-emerald-950/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold uppercase ${badgeClass}`}
                >
                  {entry.portName}
                </span>
                <span className="font-mono font-semibold tabular-nums text-[11px] text-slate-800 dark:text-slate-100">
                  {formatW(entry.totalWatts)} ({entry.totalDbm.toFixed(1)} dBm)
                </span>
              </div>

              <div className="text-[10.5px] font-mono font-semibold">
                {entry.isShared ? (
                  <span className="text-rose-600 dark:text-rose-400">
                    Shared ({entry.carriers.length} CHs, 0 dB feeder mixing)
                  </span>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Dedicated (1 CH, {crossPortIso} dB port isolation)
                  </span>
                )}
              </div>

              <div className="space-y-1">
                {entry.carriers.map((c) => {
                  const eff = effMap.get(c.id) ?? c;
                  const w = dbmToWatts(eff.txPowerDbm);
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-1.5 px-2 py-1 rounded bg-white/80 dark:bg-[#090F1C] border border-slate-200/80 dark:border-slate-800 font-mono text-[10px]"
                    >
                      <span className="font-semibold text-cyan-700 dark:text-cyan-400 truncate">
                        {c.id} ({c.bandId} · {c.bandwidth}M)
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {c.dlCentre}M · {formatW(w)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
