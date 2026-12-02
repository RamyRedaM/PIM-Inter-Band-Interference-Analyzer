import React, { useMemo } from 'react';
import { computeDesenseDb, isActiveHit } from '../engine/pimEngine';
import { AnalysisResult, Severity } from '../data/types';
import { SEVERITY_META } from './SeverityLabel';

interface InterferenceMatrixProps {
  result: AnalysisResult;
  onFilterByCell: (aggressorKey: string, victimId: string) => void;
}

const SEV_RANK: Record<Severity, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
  NEAR_MISS: 4,
  INFO: 5,
};

function cellBg(sev: Severity): string {
  switch (sev) {
    case 'CRITICAL':
      return 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-500/50 text-rose-700 dark:text-rose-300';
    case 'HIGH':
      return 'bg-orange-500/20 hover:bg-orange-500/30 border-orange-500/50 text-orange-700 dark:text-orange-300';
    case 'MEDIUM':
      return 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/50 text-amber-700 dark:text-amber-300';
    case 'LOW':
      return 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/40 text-sky-700 dark:text-sky-300';
    default:
      return 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500';
  }
}

export const InterferenceMatrix: React.FC<InterferenceMatrixProps> = ({
  result,
  onFilterByCell,
}) => {
  const { rows, cellMap } = useMemo(() => {
    const mw = (dbm: number) => (Number.isFinite(dbm) ? Math.pow(10, dbm / 10) : 0);
    const comboLabels = new Map<string, string>();
    // Per cell: power-sum the products (conducted and external scenario separately) and show the
    // worse of the two desense values, consistent with the per-channel totals.
    const map = new Map<
      string,
      { count: number; worst: Severity; maxDesense: number; condMw: number; extMw: number; nf: number }
    >();

    for (const h of result.hits) {
      if (!isActiveHit(h)) continue;
      const comboKey = h.product.terms
        .map((t) => t.carrierId)
        .sort()
        .join('+');
      const comboName = h.product.terms
        .map((t) => `${t.carrierId} (${t.carrierLabel})`)
        .join(' + ');
      if (!comboLabels.has(comboKey)) comboLabels.set(comboKey, comboName);

      const cellKey = `${comboKey}::${h.victimId}`;
      const existing = map.get(cellKey);
      if (!existing) {
        map.set(cellKey, {
          count: 1,
          worst: h.severity,
          maxDesense: 0,
          condMw: h.isExternalScenario ? 0 : mw(h.pimInVictimDbm),
          extMw: h.isExternalScenario ? mw(h.pimInVictimDbm) : 0,
          nf: h.noiseFloorDbm,
        });
      } else {
        if (h.isExternalScenario) existing.extMw += mw(h.pimInVictimDbm);
        else existing.condMw += mw(h.pimInVictimDbm);
        existing.count += 1;
        if (SEV_RANK[h.severity] < SEV_RANK[existing.worst]) {
          existing.worst = h.severity;
        }
      }
    }
    for (const cell of map.values()) {
      const d = (m: number) => (m > 0 ? computeDesenseDb(10 * Math.log10(m), cell.nf) : 0);
      cell.maxDesense = Math.max(d(cell.condMw), d(cell.extMw));
    }

    const rowList = Array.from(comboLabels.entries()).map(([key, label]) => ({ key, label }));
    return { rows: rowList, cellMap: map };
  }, [result.hits]);

  return (
    <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Inter-Band Interference Matrix (Aggressor Combinations vs Victims)
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Click any populated cell to inspect those exact hits in the Workbench results table.
          </p>
        </div>
        <span className="text-xs font-mono text-slate-400">
          {rows.length} aggressor groups x {result.victims.length} victims
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No active overlaps detected across the configured carriers and victims.
        </div>
      ) : (
        <div className="overflow-x-auto p-4">
          <table className="w-full text-xs border-separate border-spacing-1">
            <thead>
              <tr>
                <th className="text-left py-2 px-3 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0A101E] rounded">
                  Aggressor Combination
                </th>
                {result.victims.map((v) => (
                  <th
                    key={v.id}
                    className="py-2 px-2.5 text-center font-mono text-[11px] text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#0A101E] rounded min-w-[115px]"
                  >
                    <div>{v.name.split(' (')[0]}</div>
                    <div className="text-[10px] text-slate-400 font-normal">
                      {v.low.toFixed(0)}-{v.high.toFixed(0)} MHz
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <td className="py-2 px-3 font-mono text-slate-800 dark:text-slate-200 bg-slate-50/70 dark:bg-[#0A101E] rounded whitespace-nowrap">
                    {row.label}
                  </td>
                  {result.victims.map((v) => {
                    const cell = cellMap.get(`${row.key}::${v.id}`);
                    if (!cell) {
                      return (
                        <td
                          key={v.id}
                          className="py-2 px-2 text-center font-mono text-[11px] text-slate-400 bg-slate-50/40 dark:bg-slate-900/30 rounded"
                        >
                          Clean
                        </td>
                      );
                    }
                    const meta = SEVERITY_META[cell.worst];
                    return (
                      <td key={v.id} className="p-0">
                        <button
                          type="button"
                          onClick={() => onFilterByCell(row.key, v.id)}
                          className={`w-full py-2 px-2 rounded border text-center transition-colors cursor-pointer font-mono ${cellBg(
                            cell.worst
                          )}`}
                        >
                          <div className="text-[11px] font-semibold">
                            {meta.symbol} {cell.worst} ({cell.count})
                          </div>
                          <div className="text-[10px] opacity-85 tabular-nums">
                            {cell.maxDesense.toFixed(2)} dB
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
