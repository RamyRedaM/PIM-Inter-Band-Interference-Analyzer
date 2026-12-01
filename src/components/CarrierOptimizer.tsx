import React, { useState } from 'react';
import { Check, Play, Sliders } from 'lucide-react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  Bar,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Carrier, OptimizerResult } from '../data/types';

interface CarrierOptimizerProps {
  carriers: Carrier[];
  optimizerResult: OptimizerResult | null;
  isRunning: boolean;
  onRunSweep: (carrierId: string, stepMHz: number) => void;
  onApplyCentre: (carrierId: string, newCentreMHz: number) => void;
}

export const CarrierOptimizer: React.FC<CarrierOptimizerProps> = ({
  carriers,
  optimizerResult,
  isRunning,
  onRunSweep,
  onApplyCentre,
}) => {
  const enabledCarriers = carriers.filter((c) => c.enabled);
  const [selectedCarrierId, setSelectedCarrierId] = useState<string>(
    enabledCarriers[0]?.id ?? ''
  );
  const [stepMHz, setStepMHz] = useState<number>(1);

  const effectiveCarrierId = enabledCarriers.some((c) => c.id === selectedCarrierId)
    ? selectedCarrierId
    : enabledCarriers[0]?.id ?? '';

  return (
    <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-500" />
            <span>Carrier Placement Optimizer (What-If Frequency Sweep)</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Sweep any carrier across its valid 3GPP operating band to locate PIM-free frequency windows and minimize worst-case uplink desensitization.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={effectiveCarrierId}
            onChange={(e) => setSelectedCarrierId(e.target.value)}
            className="bg-slate-50 dark:bg-[#0A101E] border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-900 dark:text-slate-100"
          >
            {enabledCarriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id}: {c.label} ({c.bandId} @ {c.dlCentre} MHz)
              </option>
            ))}
          </select>

          <select
            value={stepMHz}
            onChange={(e) => setStepMHz(parseFloat(e.target.value))}
            className="bg-slate-50 dark:bg-[#0A101E] border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-900 dark:text-slate-100"
          >
            <option value={0.1}>Step 0.1 MHz (100 kHz)</option>
            <option value={0.5}>Step 0.5 MHz</option>
            <option value={1}>Step 1.0 MHz</option>
            <option value={2}>Step 2.0 MHz</option>
            <option value={5}>Step 5.0 MHz</option>
          </select>

          <button
            type="button"
            disabled={!effectiveCarrierId || isRunning}
            onClick={() => onRunSweep(effectiveCarrierId, stepMHz)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-semibold text-white bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 rounded cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{isRunning ? 'Sweeping...' : 'Run Frequency Sweep'}</span>
          </button>
        </div>
      </div>

      {!optimizerResult ? (
        <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          Select a carrier and click &quot;Run Frequency Sweep&quot; to evaluate worst-case desense and CRITICAL+HIGH hit counts across the band.
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-600 dark:text-slate-300">
            <span>
              Swept {optimizerResult.carrierLabel} ({optimizerResult.bandId}):{' '}
              {optimizerResult.minCentreMHz.toFixed(1)} to {optimizerResult.maxCentreMHz.toFixed(1)}{' '}
              MHz (step {optimizerResult.stepMHz} MHz, {optimizerResult.points.length} points)
            </span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              {optimizerResult.cleanWindows.length} clean window(s) found (0 CRITICAL/HIGH hits)
            </span>
          </div>

          <div className="h-72 w-full border border-slate-200 dark:border-slate-800 rounded-md p-2 bg-slate-50/40 dark:bg-[#090F1C]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={optimizerResult.points}
                margin={{ top: 10, right: 20, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis
                  dataKey="centreMHz"
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  unit=" MHz"
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 10, fill: '#06b6d4' }}
                  unit=" dB"
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: '#ef4444' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090f1c',
                    borderColor: '#334155',
                    fontSize: '11px',
                    fontFamily: 'IBM Plex Mono, monospace',
                    color: '#f1f5f9',
                  }}
                />
                <Bar
                  yAxisId="right"
                  dataKey="criticalHighCount"
                  name="CRITICAL + HIGH Hits"
                  fill="rgba(239, 68, 68, 0.45)"
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="worstDesenseDb"
                  name="Worst Desense (dB)"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Clean Windows Table */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Clean Frequency Windows (Zero CRITICAL / HIGH Hits)
            </h4>
            {optimizerResult.cleanWindows.length === 0 ? (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                No completely clean window found inside {optimizerResult.bandId} with current RF path sharing. Consider splitting path groups or reducing bandwidth.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {optimizerResult.cleanWindows.map((w, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-md border border-emerald-500/30 bg-emerald-500/5 flex items-center justify-between gap-3"
                  >
                    <div className="text-xs font-mono">
                      <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {w.lowMHz.toFixed(1)} - {w.highMHz.toFixed(1)} MHz
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        Best: {w.recommendedCentreMHz.toFixed(1)} MHz · Desense{' '}
                        {w.worstDesenseDb.toFixed(2)} dB
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onApplyCentre(optimizerResult.carrierId, w.recommendedCentreMHz)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Apply</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
