import React from 'react';
import { RotateCcw } from 'lucide-react';
import { AnalysisSettings, CustomReference, SystemType } from '../data/types';
import { DEFAULT_SETTINGS } from '../engine/pimEngine';
import { RefChip } from './RefChip';

interface SettingsPanelProps {
  settings: AnalysisSettings;
  customReferences: CustomReference[];
  onChange: (settings: AnalysisSettings) => void;
  onNavigateToReferences: (refId?: string) => void;
}

const SYSTEM_LABELS: Record<SystemType, string> = {
  INDOOR_PASSIVE_DAS: 'Indoor Passive DAS',
  INDOOR_ACTIVE_DAS: 'Indoor Active DAS',
  OUTDOOR_PASSIVE_ANTENNA: 'Outdoor Passive Antenna',
  OUTDOOR_MMIMO_AAU: 'Outdoor mMIMO AAU',
  SMALL_CELL: 'Small Cell',
  SHARED_TOWER_OTHER_OPERATOR: 'Shared Tower (Other Op)',
  CUSTOM: 'Custom',
};

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  customReferences,
  onChange,
  onNavigateToReferences,
}) => {
  const update = (patch: Partial<AnalysisSettings>) => onChange({ ...settings, ...patch });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Engineering Planning Model &amp; Calibration Constants
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Frequency overlap results are exact. Power, isolation, and desense values are planning estimates governed by the editable constants below.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_SETTINGS })}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:border-cyan-500 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset to 3GPP / IEC Defaults</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* PIM Generation Reference Levels (Section 5.5) */}
        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              PIM Power Model (IEC 62037 2 x 43 dBm Reference)
            </h3>
            <RefChip
              topic="pimRefLevels"
              customReferences={customReferences}
              onNavigateToReferences={onNavigateToReferences}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {(Object.keys(SYSTEM_LABELS) as SystemType[]).map((sys) => (
              <div key={sys}>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  IM3 Ref: {SYSTEM_LABELS[sys]} (dBc)
                </label>
                <input
                  type="number"
                  step="1"
                  value={settings.im3RefDbcBySystem[sys]}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isFinite(v)) return;
                    update({
                      im3RefDbcBySystem: { ...settings.im3RefDbcBySystem, [sys]: v },
                    });
                  }}
                  className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
                />
              </div>
            ))}

            <div>
              <label className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                <span>External / Rusty Bolt PIM Ref (dBc)</span>
                <RefChip
                  topic="externalPim"
                  customReferences={customReferences}
                  onNavigateToReferences={onNavigateToReferences}
                />
              </label>
              <input
                type="number"
                step="1"
                value={settings.externalPimRefDbc}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) update({ externalPimRefDbc: v });
                }}
                className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Odd-Order Step Drop IM3-&gt;IM5-&gt;IM7 (dB)
              </label>
              <input
                type="number"
                step="1"
                value={settings.oddOrderDropDb}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) update({ oddOrderDropDb: v });
                }}
                className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Even-Order Offset vs Next Odd (dB)
              </label>
              <input
                type="number"
                step="1"
                value={settings.evenOrderOffsetDb}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) update({ evenOrderOffsetDb: v });
                }}
                className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Power Slope Factor s (0.75-1.0)
              </label>
              <input
                type="number"
                step="0.05"
                min="0.5"
                max="1.2"
                value={settings.powerSlopeFactor}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) update({ powerSlopeFactor: v });
                }}
                className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                <span>2nd Harmonic Ref @ 43 dBm (dBc)</span>
                <RefChip
                  topic="harmonics"
                  customReferences={customReferences}
                  onNavigateToReferences={onNavigateToReferences}
                />
              </label>
              <input
                type="number"
                step="1"
                value={settings.harmonic2RefDbc}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) update({ harmonic2RefDbc: v });
                }}
                className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Harmonic drop per order above 2nd (dB)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={settings.harmonicOrderDropDb}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) update({ harmonicOrderDropDb: v });
                }}
                className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                <span>Active Co-location Cap (dBm/100kHz)</span>
                <RefChip
                  topic="colocationCap"
                  customReferences={customReferences}
                  onNavigateToReferences={onNavigateToReferences}
                />
              </label>
              <input
                type="number"
                step="1"
                value={settings.activeColocLimitDbmPer100kHz}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) update({ activeColocLimitDbmPer100kHz: v });
                }}
                className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Coupling assumed by co-location limit (dB)
              </label>
              <input
                type="number"
                step="1"
                value={settings.colocAssumedCouplingDb}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) update({ colocAssumedCouplingDb: v });
                }}
                className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Custom victim default NF (dB)
              </label>
              <input
                type="number"
                step="0.5"
                value={settings.customVictimNfDb}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) update({ customVictimNfDb: v });
                }}
                className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Custom victim default isolation (dB)
              </label>
              <input
                type="number"
                step="1"
                value={settings.customVictimIsolationDb}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) update({ customVictimIsolationDb: v });
                }}
                className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>
        </div>

        {/* Isolation, Noise Figure & Severity Thresholds */}
        <div className="space-y-6">
          {/* Coupling Path Isolation Defaults */}
          <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Coupling Path Isolation Defaults (dB)
              </h3>
              <RefChip
                refIds={['RITU-04', 'RV-03']}
                customReferences={customReferences}
                onNavigateToReferences={onNavigateToReferences}
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              {(
                [
                  ['SHARED_PATH', 'Shared Path'],
                  ['SAME_ANTENNA_DIFF_PORT', 'Same Ant, Diff Port'],
                  ['SAME_SECTOR_SEPARATE_ANTENNA', 'Same Sector, Sep Ant'],
                  ['VERTICAL_SEPARATION', 'Vertical Separation'],
                  ['DIFFERENT_SECTOR', 'Different Sector'],
                  ['OTHER_OPERATOR', 'Other Operator'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    {label} (dB)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={settings.isolationDb[key]}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isFinite(v)) return;
                      update({ isolationDb: { ...settings.isolationDb, [key]: v } });
                    }}
                    className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Default Noise Figures */}
          <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Default Receiver Noise Figure (dB) &amp; Severity Rules
              </h3>
              <RefChip
                topic="noiseFloorDesense"
                customReferences={customReferences}
                onNavigateToReferences={onNavigateToReferences}
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              {(
                [
                  'OUTDOOR_PASSIVE_ANTENNA',
                  'OUTDOOR_MMIMO_AAU',
                  'INDOOR_PASSIVE_DAS',
                  'INDOOR_ACTIVE_DAS',
                  'SMALL_CELL',
                ] as SystemType[]
              ).map((sys) => (
                <div key={sys}>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    NF: {SYSTEM_LABELS[sys]} (dB)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={settings.defaultNfBySystem[sys]}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isFinite(v)) return;
                      update({
                        defaultNfBySystem: { ...settings.defaultNfBySystem, [sys]: v },
                      });
                    }}
                    className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <label className="block text-[11px] text-rose-600 dark:text-rose-400 mb-1">
                  CRITICAL Desense &ge; (dB)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={settings.severityThresholds.criticalDesenseDb}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v))
                      update({
                        severityThresholds: { ...settings.severityThresholds, criticalDesenseDb: v },
                      });
                  }}
                  className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] text-orange-600 dark:text-orange-400 mb-1">
                  HIGH Desense &ge; (dB)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={settings.severityThresholds.highDesenseDb}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v))
                      update({
                        severityThresholds: { ...settings.severityThresholds, highDesenseDb: v },
                      });
                  }}
                  className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] text-amber-600 dark:text-amber-400 mb-1">
                  MEDIUM Desense &ge; (dB)
                </label>
                <input
                  type="number"
                  step="0.05"
                  value={settings.severityThresholds.mediumDesenseDb}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v))
                      update({
                        severityThresholds: { ...settings.severityThresholds, mediumDesenseDb: v },
                      });
                  }}
                  className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2 py-1.5"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
