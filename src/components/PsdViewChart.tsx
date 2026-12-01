import React, { useMemo } from 'react';
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { AnalysisResult, Carrier, CustomReference } from '../data/types';
import { RefChip } from './RefChip';

interface PsdViewChartProps {
  carriers: Carrier[];
  result: AnalysisResult;
  customReferences: CustomReference[];
  onNavigateToReferences: (refId?: string) => void;
}

export const PsdViewChart: React.FC<PsdViewChartProps> = ({
  carriers,
  result,
  customReferences,
  onNavigateToReferences,
}) => {
  const { aggPoints, hitPoints, thermalPsdDbmPerMHz } = useMemo(() => {
    const agg = carriers
      .filter((c) => c.enabled && c.isAggressor)
      .map((c) => ({
        freq: c.dlCentre,
        psd: Number((c.txPowerDbm - 10 * Math.log10(Math.max(c.bandwidth, 0.001))).toFixed(2)),
        name: `${c.label} (${c.bandId})`,
        span: c.bandwidth,
      }));

    const hits = result.hits
      .filter((h) => h.overlapMHz > 0 && !h.isSelfTdd && !h.isExternalScenario)
      .slice(0, 60)
      .map((h) => ({
        freq: h.product.centre,
        psd: Number(
          (
            h.pimAtGenDbm -
            h.isolationDb -
            10 * Math.log10(Math.max(h.product.span, 0.001))
          ).toFixed(2)
        ),
        name: `${h.product.formula} -> ${h.victimName}`,
        severity: h.severity,
        desense: h.desenseDb.toFixed(2),
      }));

    // Thermal noise PSD per MHz for typical NF = 3.5 dB: -174 + 60 + 3.5 = -110.5 dBm/MHz
    const avgNf =
      result.victims.length > 0
        ? result.victims.reduce((acc, v) => acc + v.nfDb, 0) / result.victims.length
        : 3.5;
    const thermal = Number((-174 + 60 + avgNf).toFixed(2));

    return { aggPoints: agg, hitPoints: hits, thermalPsdDbmPerMHz: thermal };
  }, [carriers, result]);

  return (
    <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Power Spectral Density View (dBm / MHz)
          </h3>
          <RefChip
            topic="noiseFloorDesense"
            customReferences={customReferences}
            onNavigateToReferences={onNavigateToReferences}
          />
        </div>
        <div className="flex items-center gap-4 text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" /> Aggressor Tx PSD
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> Hitting Product PSD at Victim
          </span>
          <span className="text-cyan-600 dark:text-cyan-400">
            Noise Floor: {thermalPsdDbmPerMHz} dBm/MHz
          </span>
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 12, right: 24, bottom: 12, left: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
            <XAxis
              type="number"
              dataKey="freq"
              name="Frequency"
              unit=" MHz"
              domain={['auto', 'auto']}
              tick={{ fontSize: 10, fill: '#94a3b8' }}
            />
            <YAxis
              type="number"
              dataKey="psd"
              name="PSD"
              unit=" dBm/MHz"
              domain={[-150, 55]}
              tick={{ fontSize: 10, fill: '#94a3b8' }}
            />
            <ZAxis range={[55, 55]} />
            <Tooltip
              cursor={{ strokeDasharray: '3 3' }}
              contentStyle={{
                backgroundColor: '#090f1c',
                borderColor: '#334155',
                fontSize: '11px',
                fontFamily: 'IBM Plex Mono, monospace',
                color: '#f1f5f9',
              }}
              formatter={(val: unknown, name: unknown) => [`${val}`, String(name)]}
              labelFormatter={(_, payload) =>
                (payload?.[0]?.payload as { name?: string })?.name ?? ''
              }
            />
            <ReferenceLine
              y={thermalPsdDbmPerMHz}
              stroke="#06b6d4"
              strokeDasharray="5 5"
              label={{
                value: `Victim Thermal Floor (${thermalPsdDbmPerMHz} dBm/MHz)`,
                fill: '#06b6d4',
                fontSize: 10,
                position: 'insideTopRight',
              }}
            />
            <Scatter name="Aggressor Tx PSD" data={aggPoints} fill="#3b82f6" />
            <Scatter name="Product PSD at Victim" data={hitPoints} fill="#ef4444" />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
