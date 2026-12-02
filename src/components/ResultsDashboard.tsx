import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Columns,
  Copy,
  Download,
  FileSpreadsheet,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AnalysisResult,
  CustomReference,
  Hit,
  Severity,
} from '../data/types';
import { formatCouplingLabel, isActiveHit } from '../engine/pimEngine';
import { StructuralRisk } from '../data/types';

const STRUCTURAL_LABEL: Record<StructuralRisk, { text: string; title: string }> = {
  SHARED_PATH_LOW_ORDER: {
    text: 'Shared path, low order',
    title: 'Order 5 or lower product formed in the victim\'s own RF path. Power estimate may be low, but a single degraded connector can raise it sharply: PIM test this path.',
  },
  LOW_ORDER_HARMONIC: {
    text: 'Low-order harmonic',
    title: '2nd or 3rd harmonic lands in this receiver. Verify aggressor filtering and spurious compliance.',
  },
};

function StructuralBadges({ risks }: { risks: StructuralRisk[] }) {
  if (!risks || risks.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {risks.map((r) => (
        <span
          key={r}
          title={STRUCTURAL_LABEL[r].title}
          className="text-[9px] font-medium px-1.5 py-0.5 rounded border border-violet-400/60 text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/40 whitespace-nowrap"
        >
          {STRUCTURAL_LABEL[r].text}
        </span>
      ))}
    </div>
  );
}
import { copyHitsCsvToClipboard, exportHitsToCsv, exportPerPrbToCsv } from '../utils/exportUtils';
import { RefChip } from './RefChip';
import { SeverityLabel } from './SeverityLabel';

interface ResultsDashboardProps {
  siteName: string;
  result: AnalysisResult;
  selectedHitId: string | null;
  matrixFilter: { aggressorKey: string; victimId: string } | null;
  aiAvailable: boolean;
  customReferences: CustomReference[];
  onClearMatrixFilter: () => void;
  onSelectHit: (hit: Hit) => void;
  onSelectVictim: (victimId: string) => void;
  onOpenOptimizer: () => void;
  onNavigateToReferences: (refId?: string) => void;
}

type SortKey = 'severity' | 'order' | 'centre' | 'overlapMHz' | 'desenseDb' | 'pimInVictimDbm';

const SEV_RANK: Record<Severity, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
  NEAR_MISS: 4,
  INFO: 5,
};

export const ResultsDashboard: React.FC<ResultsDashboardProps> = ({
  siteName,
  result,
  selectedHitId,
  matrixFilter,
  aiAvailable,
  customReferences,
  onClearMatrixFilter,
  onSelectHit,
  onSelectVictim,
  onOpenOptimizer,
  onNavigateToReferences,
}) => {
  const [activeTab, setActiveTab] = useState<'HITS' | 'PRB'>('HITS');
  const [search, setSearch] = useState('');
  const [sevFilter, setSevFilter] = useState<Severity | 'ALL'>('ALL');
  const [orderFilter, setOrderFilter] = useState<string>('ALL');
  const [victimFilter, setVictimFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [hideNearMiss, setHideNearMiss] = useState(true);
  const [hideExternal, setHideExternal] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('severity');
  const [sortAsc, setSortAsc] = useState(true);
  const [showColumnChooser, setShowColumnChooser] = useState(false);

  const [visibleCols, setVisibleCols] = useState<Record<string, boolean>>({
    range: true,
    victimRange: false,
    pcts: true,
    prb: true,
    coupling: true,
    power: true,
    notes: true,
  });

  // Optional AI explanation state (Section 6.7)
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiText, setAiText] = useState<string | null>(null);
  const [copiedCsv, setCopiedCsv] = useState(false);

  const handleCopyCsv = async () => {
    const ok = await copyHitsCsvToClipboard(filteredHits);
    if (ok) {
      setCopiedCsv(true);
      setTimeout(() => setCopiedCsv(false), 2000);
    }
  };

  const handleExplainAi = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const topHits = result.hits
        .filter((h) => isActiveHit(h))
        .slice(0, 20)
        .map((h) => ({
          id: h.id,
          severity: h.severity,
          order: h.product.order,
          type: h.product.type,
          formula: h.product.formula,
          productRangeMHz: `${h.product.low.toFixed(2)}-${h.product.high.toFixed(2)}`,
          victim: h.victimName,
          overlapMHz: Number(h.overlapMHz.toFixed(2)),
          pctOfVictim: Number(h.pctOfVictim.toFixed(1)),
          prbRange: h.prb && !h.prb.guardBandOnly ? `${h.prb.firstPrb}-${h.prb.lastPrb} (${h.prb.count} PRB)` : 'N/A',
          couplingPath: h.couplingPath,
          isolationDb: h.isolationDb,
          pimAtGenDbm: Number(h.pimAtGenDbm.toFixed(1)),
          pimInVictimDbm: Number.isFinite(h.pimInVictimDbm) ? Number(h.pimInVictimDbm.toFixed(1)) : null,
          desenseDb: Number(h.desenseDb.toFixed(2)),
          isExternalScenario: Boolean(h.isExternalScenario),
        }));

      const resp = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteName,
          summary: result.summary,
          topHits,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to get explanation.');
      }
      setAiText(data.explanation);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI explanation service.');
    } finally {
      setAiLoading(false);
    }
  };

  const uniqueOrders = useMemo(() => {
    const s = new Set<number>();
    result.hits.forEach((h) => s.add(h.product.order));
    return Array.from(s).sort((a, b) => a - b);
  }, [result.hits]);

  const filteredHits = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = result.hits.filter((h) => {
      if (hideNearMiss && (h.severity === 'NEAR_MISS' || h.severity === 'INFO')) return false;
      if (hideExternal && h.isExternalScenario) return false;
      if (sevFilter !== 'ALL' && h.severity !== sevFilter) return false;
      if (orderFilter !== 'ALL' && String(h.product.order) !== orderFilter) return false;
      if (victimFilter !== 'ALL' && h.victimId !== victimFilter) return false;
      if (typeFilter !== 'ALL' && h.product.type !== typeFilter) return false;
      if (matrixFilter) {
        const comboKey = h.product.terms
          .map((t) => t.carrierId)
          .sort()
          .join('+');
        if (comboKey !== matrixFilter.aggressorKey || h.victimId !== matrixFilter.victimId) {
          return false;
        }
      }
      if (q) {
        return (
          h.id.toLowerCase().includes(q) ||
          h.product.formula.toLowerCase().includes(q) ||
          h.victimName.toLowerCase().includes(q) ||
          h.couplingPath.toLowerCase().includes(q) ||
          h.notes.some((n) => n.toLowerCase().includes(q))
        );
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'severity':
          cmp = SEV_RANK[a.severity] - SEV_RANK[b.severity];
          if (cmp === 0) cmp = b.desenseDb - a.desenseDb;
          break;
        case 'order':
          cmp = a.product.order - b.product.order;
          break;
        case 'centre':
          cmp = a.product.centre - b.product.centre;
          break;
        case 'overlapMHz':
          cmp = b.overlapMHz - a.overlapMHz;
          break;
        case 'desenseDb':
          cmp = b.desenseDb - a.desenseDb;
          break;
        case 'pimInVictimDbm':
          cmp = (b.pimInVictimDbm || -999) - (a.pimInVictimDbm || -999);
          break;
      }
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [
    result.hits,
    hideNearMiss,
    hideExternal,
    sevFilter,
    orderFilter,
    victimFilter,
    typeFilter,
    matrixFilter,
    search,
    sortKey,
    sortAsc,
  ]);

  const selectedHit = result.hits.find((h) => h.id === selectedHitId) ?? null;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 6.1 Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Products Generated</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {result.summary.totalProducts.toLocaleString()}
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              {result.summary.computeTimeMs} ms
            </span>
          </div>
          {result.summary.productsCapped && (
            <div className="text-[10px] text-amber-500 mt-0.5">Capped at 200k products</div>
          )}
        </div>

        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Active Victim Hits</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {result.summary.totalHits}
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              +{result.summary.nearMissCount} near
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
          <div className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">✖ CRITICAL</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400">
            {result.summary.countsBySeverity.CRITICAL}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
          <div className="text-[11px] text-orange-600 dark:text-orange-400 font-medium">▲ HIGH</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-orange-600 dark:text-orange-400">
            {result.summary.countsBySeverity.HIGH}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
          <div className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">◆ MEDIUM / ● LOW</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {result.summary.countsBySeverity.MEDIUM}
            <span className="text-sm text-slate-400 mx-1">/</span>
            <span className="text-sky-600 dark:text-sky-400">{result.summary.countsBySeverity.LOW}</span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
          <div
            className="text-[11px] text-slate-500 dark:text-slate-400"
            title="Power sum of all products in the worst receive channel"
          >
            Worst UL Desense (all products)
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-mono font-semibold tabular-nums text-cyan-700 dark:text-cyan-400">
              {result.summary.worstDesenseDb.toFixed(2)}
            </span>
            <span className="text-xs font-mono text-slate-400">dB</span>
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {result.summary.worstDesenseVictim}
          </div>
        </div>
      </div>

      {/* Analysis warnings */}
      {result.warnings && result.warnings.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-700/60 rounded-lg p-3 text-[11px] text-amber-800 dark:text-amber-200 space-y-1">
          {result.warnings.map((w, i) => (
            <div key={i}>⚠ {w}</div>
          ))}
        </div>
      )}

      {/* Per-victim totals (all products in one receive channel add up) */}
      {result.victimAggregates && result.victimAggregates.length > 0 && (
        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
            Total interference per receive channel
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="text-left text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-1.5 pr-2">Victim</th>
                  <th className="py-1.5 px-2">Severity</th>
                  <th className="py-1.5 px-2 text-right">Products</th>
                  <th className="py-1.5 px-2 text-right">Total P_in (dBm)</th>
                  <th className="py-1.5 px-2 text-right">Noise floor (dBm)</th>
                  <th className="py-1.5 px-2 text-right">Desense, conducted (dB)</th>
                  <th className="py-1.5 pl-2 text-right">Desense, external (dB)</th>
                </tr>
              </thead>
              <tbody>
                {result.victimAggregates.map((va) => (
                  <tr key={va.victimId} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1.5 pr-2 text-slate-700 dark:text-slate-200">{va.victimName}</td>
                    <td className="py-1.5 px-2">
                      <SeverityLabel severity={va.severity} />
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums">{va.hitCount}</td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                      {Number.isFinite(va.totalInterferenceDbm) ? va.totalInterferenceDbm.toFixed(1) : '-Inf'}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums">{va.noiseFloorDbm.toFixed(1)}</td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums font-semibold">
                      {va.aggregateDesenseDb.toFixed(2)}
                    </td>
                    <td className="py-1.5 pl-2 text-right font-mono tabular-nums">
                      {va.externalAggregateDesenseDb.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Top 10 Risks + Optional AI Explanation */}
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Top Interference Risks (Plain-Language Summary)
            </h3>
            <RefChip
              topic="mitigations"
              customReferences={customReferences}
              onNavigateToReferences={onNavigateToReferences}
              label="Mitigation Ref"
            />
          </div>

          {aiAvailable && (
            <button
              type="button"
              disabled={aiLoading || result.topRisks.length === 0}
              onClick={handleExplainAi}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 rounded-md cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{aiLoading ? 'Analyzing...' : 'Explain results with AI'}</span>
            </button>
          )}
        </div>

        {result.topRisks.length === 0 ? (
          <p className="text-xs text-emerald-600 dark:text-emerald-400 py-2">
            No passive intermodulation or harmonic products land inside any active victim channel up to order{' '}
            {result.hits.length === 0 ? 'configured' : 'selected'}.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {result.topRisks.map((risk, idx) => {
              const hitObj = result.hits.find((h) => h.id === risk.hitId);
              return (
                <div
                  key={risk.hitId}
                  onClick={() => hitObj && onSelectHit(hitObj)}
                  className={`py-2 px-2 flex items-start justify-between gap-3 text-xs rounded transition-colors cursor-pointer ${
                    selectedHitId === risk.hitId
                      ? 'bg-cyan-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="font-mono text-slate-400 w-5 shrink-0">{idx + 1}.</span>
                    <SeverityLabel severity={risk.severity} className="shrink-0 mt-0.5" />
                    <span className="text-slate-700 dark:text-slate-200 leading-relaxed">
                      {risk.text}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                    {risk.desenseDb.toFixed(2)} dB
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* AI Engineering Explanation Output */}
        {aiError && (
          <div className="p-3 rounded bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
            {aiError}
          </div>
        )}
        {aiText && (
          <div className="p-4 rounded-md bg-slate-50 dark:bg-[#0A101E] border border-cyan-500/30 text-xs text-slate-800 dark:text-slate-200 space-y-2">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <span className="font-semibold text-cyan-700 dark:text-cyan-400">
                Senior RF Engineer AI Summary
              </span>
              <button
                type="button"
                onClick={() => setAiText(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="whitespace-pre-wrap leading-relaxed font-sans">{aiText}</div>
          </div>
        )}
      </div>

      {/* Selected Hit Mitigation & Engineering Notes Panel */}
      {selectedHit && (
        <div className="bg-white dark:bg-[#0D1424] border border-cyan-500/40 rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            <div className="flex items-center gap-3 flex-wrap">
              <SeverityLabel severity={selectedHit.severity} />
              <StructuralBadges risks={selectedHit.structuralRisks} />
              <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {selectedHit.id}: {selectedHit.product.formula} -&gt; {selectedHit.victimName}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => onSelectVictim(selectedHit.victimId)}
                className="px-2.5 py-1 rounded border border-cyan-500/40 text-cyan-700 dark:text-cyan-400 hover:bg-cyan-500/10 cursor-pointer"
              >
                Inspect Victim PRBs
              </button>
              <button
                type="button"
                onClick={onOpenOptimizer}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-cyan-500 cursor-pointer"
              >
                Open Optimizer
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                Recommended Mitigations (Rule-Based)
              </div>
              <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                {selectedHit.mitigations.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                RF Diagnostics &amp; Notes
              </div>
              <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                <div>
                  Coupling: {formatCouplingLabel(selectedHit.couplingPath)} ({selectedHit.isolationDb} dB isolation)
                  {selectedHit.generationGroup ? ` | Formed in path group: ${selectedHit.generationGroup}` : ''}
                </div>
                <div>
                  Desense: channel {selectedHit.desenseDb.toFixed(2)} dB | inside overlap{' '}
                  {selectedHit.peakDesenseDb.toFixed(2)} dB
                </div>
                {selectedHit.gsmChannelsHit && selectedHit.gsmChannelsHit.length > 0 && (
                  <div>GSM ARFCNs hit: {selectedHit.gsmChannelsHit.join(', ')}</div>
                )}
                <div>
                  P_gen: {selectedHit.pimAtGenDbm.toFixed(2)} dBm | P_in:{' '}
                  {Number.isFinite(selectedHit.pimInVictimDbm)
                    ? `${selectedHit.pimInVictimDbm.toFixed(2)} dBm`
                    : 'N/A'}{' '}
                  | Noise Floor: {selectedHit.noiseFloorDbm.toFixed(2)} dBm
                </div>
                {selectedHit.desenseCompliantDb !== undefined && (
                  <div className="text-cyan-700 dark:text-cyan-400">
                    3GPP co-location limit (worst a compliant unit may emit): P_in{' '}
                    {selectedHit.pimInVictimCompliantDbm?.toFixed(2)} dBm, Desense{' '}
                    {selectedHit.desenseCompliantDb.toFixed(2)} dB
                  </div>
                )}
              </div>
              {selectedHit.notes.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  {selectedHit.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Results Table Tabs (Section 6.2) */}
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('HITS')}
              className={`px-3 py-1.5 rounded font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'HITS'
                  ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-400 font-semibold shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Hits &amp; Products ({filteredHits.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('PRB')}
              className={`px-3 py-1.5 rounded font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'PRB'
                  ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-400 font-semibold shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              PRB Impact per Victim ({result.prbImpacts.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => exportHitsToCsv(filteredHits, siteName)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Hits CSV</span>
            </button>
            <button
              type="button"
              onClick={handleCopyCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 cursor-pointer whitespace-nowrap"
              title="Copy Hits CSV directly to clipboard for Excel"
            >
              {copiedCsv ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedCsv ? 'Copied CSV' : 'Copy CSV'}</span>
            </button>
            <button
              type="button"
              onClick={() => exportPerPrbToCsv(result.prbImpacts, siteName)}
              disabled={result.prbImpacts.length === 0}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded hover:border-cyan-500 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Per-PRB CSV</span>
            </button>
          </div>
        </div>

        {activeTab === 'HITS' ? (
          <>
            {/* Filter Toolbar */}
            <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-[#0A101E] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search formula, victim, notes..."
                  className="w-full pl-8 pr-2.5 py-1 bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded text-xs focus:outline-none focus:border-cyan-500"
                />
              </div>

              <select
                value={sevFilter}
                onChange={(e) => setSevFilter(e.target.value as Severity | 'ALL')}
                className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs"
              >
                <option value="ALL">All Severities</option>
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
                <option value="NEAR_MISS">NEAR MISS</option>
                <option value="INFO">INFO</option>
              </select>

              <select
                value={orderFilter}
                onChange={(e) => setOrderFilter(e.target.value)}
                className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs font-mono"
              >
                <option value="ALL">All Orders</option>
                {uniqueOrders.map((o) => (
                  <option key={o} value={String(o)}>
                    Order {o}
                  </option>
                ))}
              </select>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs"
              >
                <option value="ALL">All Types</option>
                <option value="HARMONIC">Harmonic</option>
                <option value="IM2TONE">2-Tone IM</option>
                <option value="IM3TONE">3-Tone IM</option>
                <option value="INTRA_CARRIER">Intra-Carrier</option>
              </select>

              <select
                value={victimFilter}
                onChange={(e) => setVictimFilter(e.target.value)}
                className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs"
              >
                <option value="ALL">All Victims</option>
                {result.victims.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer ml-1">
                <input
                  type="checkbox"
                  checked={hideNearMiss}
                  onChange={(e) => setHideNearMiss(e.target.checked)}
                  className="accent-cyan-500"
                />
                <span>Hide near-misses</span>
              </label>

              <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideExternal}
                  onChange={(e) => setHideExternal(e.target.checked)}
                  className="accent-cyan-500"
                />
                <span>Hide external PIM</span>
              </label>

              <div className="relative ml-auto">
                <button
                  type="button"
                  onClick={() => setShowColumnChooser((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-[#0D1424] cursor-pointer"
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span>Columns</span>
                </button>
                {showColumnChooser && (
                  <div className="absolute right-0 top-full mt-1 z-30 w-44 p-2.5 rounded bg-white dark:bg-[#0E1626] border border-slate-300 dark:border-slate-700 shadow-lg space-y-1.5 text-[11px]">
                    {[
                      ['range', 'Product Low/High/Span'],
                      ['victimRange', 'Victim Range MHz'],
                      ['pcts', '% Victim / % Product'],
                      ['prb', 'Affected PRBs'],
                      ['coupling', 'Coupling & Isolation'],
                      ['power', 'P_gen / P_in / NF'],
                      ['notes', 'Notes'],
                    ].map(([k, label]) => (
                      <label key={k} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={visibleCols[k]}
                          onChange={(e) =>
                            setVisibleCols((prev) => ({ ...prev, [k]: e.target.checked }))
                          }
                          className="accent-cyan-500"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {matrixFilter && (
              <div className="px-4 py-2 bg-cyan-500/10 border-b border-cyan-500/30 flex items-center justify-between text-xs">
                <span className="font-mono text-cyan-800 dark:text-cyan-300">
                  Matrix filter active: Aggressors [{matrixFilter.aggressorKey}] on Victim{' '}
                  {result.victims.find((v) => v.id === matrixFilter.victimId)?.name ??
                    matrixFilter.victimId}
                </span>
                <button
                  type="button"
                  onClick={onClearMatrixFilter}
                  className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline cursor-pointer"
                >
                  Clear filter
                </button>
              </div>
            )}

            {/* Hits Table */}
            <div className="overflow-x-auto max-h-[540px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#0A101E] border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2 px-3">ID</th>
                    <th className="py-2 px-2 cursor-pointer" onClick={() => toggleSort('severity')}>
                      Severity {sortKey === 'severity' && (sortAsc ? <ArrowUp className="inline w-3 h-3" /> : <ArrowDown className="inline w-3 h-3" />)}
                    </th>
                    <th className="py-2 px-2 cursor-pointer" onClick={() => toggleSort('order')}>
                      Ord / Type
                    </th>
                    <th className="py-2 px-2">Formula</th>
                    <th className="py-2 px-2 cursor-pointer" onClick={() => toggleSort('centre')}>
                      Centre (MHz)
                    </th>
                    {visibleCols.range && <th className="py-2 px-2">Range / Span (MHz)</th>}
                    <th className="py-2 px-2">Victim</th>
                    {visibleCols.victimRange && <th className="py-2 px-2">Victim MHz</th>}
                    <th className="py-2 px-2 cursor-pointer" onClick={() => toggleSort('overlapMHz')}>
                      Overlap (MHz)
                    </th>
                    {visibleCols.pcts && <th className="py-2 px-2">% Vic / % Prod</th>}
                    {visibleCols.prb && <th className="py-2 px-2">Affected PRBs</th>}
                    {visibleCols.coupling && <th className="py-2 px-2">Coupling / Iso</th>}
                    {visibleCols.power && <th className="py-2 px-2">P_gen / P_in / NF (dBm)</th>}
                    <th className="py-2 px-2 cursor-pointer" onClick={() => toggleSort('desenseDb')}>
                      Desense (dB)
                    </th>
                    {visibleCols.notes && <th className="py-2 px-2">Notes</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredHits.slice(0, 300).map((h) => (
                    <tr
                      key={h.id}
                      onClick={() => onSelectHit(h)}
                      className={`cursor-pointer transition-colors ${
                        selectedHitId === h.id
                          ? 'bg-cyan-500/10'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                      }`}
                    >
                      <td className="py-2 px-3 font-mono text-slate-400 whitespace-nowrap">
                        {h.id}
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <SeverityLabel severity={h.severity} />
                        <StructuralBadges risks={h.structuralRisks} />
                      </td>
                      <td className="py-2 px-2 font-mono whitespace-nowrap">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {h.product.order}
                        </span>{' '}
                        <span className="text-[10px] text-slate-400">{h.product.type}</span>
                      </td>
                      <td className="py-2 px-2 font-mono text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        {h.product.formula}
                      </td>
                      <td className="py-2 px-2 font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {h.product.centre.toFixed(2)}
                      </td>
                      {visibleCols.range && (
                        <td className="py-2 px-2 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {h.product.low.toFixed(1)}-{h.product.high.toFixed(1)}{' '}
                          <span className="text-slate-400">({h.product.span.toFixed(1)})</span>
                        </td>
                      )}
                      <td className="py-2 px-2 text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap">
                        {h.victimName}
                      </td>
                      {visibleCols.victimRange && (
                        <td className="py-2 px-2 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {h.victimLow.toFixed(1)}-{h.victimHigh.toFixed(1)}
                        </td>
                      )}
                      <td className="py-2 px-2 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {h.overlapMHz > 0
                          ? h.overlapMHz.toFixed(2)
                          : `gap ${h.gapMHz.toFixed(2)}`}
                      </td>
                      {visibleCols.pcts && (
                        <td className="py-2 px-2 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {h.pctOfVictim.toFixed(1)}% / {h.pctOfProduct.toFixed(1)}%
                        </td>
                      )}
                      {visibleCols.prb && (
                        <td className="py-2 px-2 font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {h.prb ? (
                            h.prb.guardBandOnly ? (
                              <span className="text-slate-400">Guard band only</span>
                            ) : (
                              <div>
                                <span>
                                  {h.prb.firstPrb}-{h.prb.lastPrb} ({h.prb.count},{' '}
                                  {h.prb.pctOfPrbs.toFixed(1)}%)
                                </span>
                                {h.prb.partialEdgePrbs.length > 0 && (
                                  <div className="text-[10px] text-slate-400">
                                    partial: {h.prb.partialEdgePrbs.join(', ')}
                                  </div>
                                )}
                              </div>
                            )
                          ) : (
                            <span className="text-slate-400">N/A</span>
                          )}
                        </td>
                      )}
                      {visibleCols.coupling && (
                        <td className="py-2 px-2 whitespace-nowrap">
                          <div className="text-slate-700 dark:text-slate-200">
                            {formatCouplingLabel(h.couplingPath)}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">
                            Iso {h.isolationDb} dB
                          </div>
                        </td>
                      )}
                      {visibleCols.power && (
                        <td className="py-2 px-2 font-mono tabular-nums text-[11px] whitespace-nowrap">
                          <div>
                            {h.pimAtGenDbm.toFixed(1)} /{' '}
                            {Number.isFinite(h.pimInVictimDbm)
                              ? h.pimInVictimDbm.toFixed(1)
                              : '-Inf'}{' '}
                            / {h.noiseFloorDbm.toFixed(1)}
                          </div>
                          {h.desenseCompliantDb !== undefined && (
                            <div className="text-[10px] text-cyan-600 dark:text-cyan-400">
                              3GPP limit: {h.pimInVictimCompliantDbm?.toFixed(1)} dBm
                            </div>
                          )}
                        </td>
                      )}
                      <td className="py-2 px-2 font-mono tabular-nums font-semibold whitespace-nowrap">
                        <span
                          className={
                            h.desenseDb >= 3
                              ? 'text-rose-600 dark:text-rose-400'
                              : h.desenseDb >= 1
                                ? 'text-orange-600 dark:text-orange-400'
                                : 'text-slate-700 dark:text-slate-200'
                          }
                        >
                          {h.desenseDb.toFixed(2)} dB
                        </span>
                        {h.peakDesenseDb - h.desenseDb > 0.05 && (
                          <div
                            className="text-[10px] font-normal text-slate-500 dark:text-slate-400"
                            title="Desense inside the overlapped part of the channel"
                          >
                            in-overlap {h.peakDesenseDb.toFixed(2)} dB
                          </div>
                        )}
                        {h.desenseCompliantDb !== undefined && (
                          <div className="text-[10px] font-normal text-cyan-600 dark:text-cyan-400">
                            3GPP limit {h.desenseCompliantDb.toFixed(2)} dB
                          </div>
                        )}
                      </td>
                      {visibleCols.notes && (
                        <td className="py-2 px-2 text-[11px] text-slate-500 dark:text-slate-400 max-w-xs truncate">
                          {h.notes[0] ?? ''}
                        </td>
                      )}
                    </tr>
                  ))}
                  {filteredHits.length === 0 && (
                    <tr>
                      <td colSpan={15} className="py-8 text-center text-slate-400">
                        No hits match the current filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          /* Tab 2: PRB Impact per Victim */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 dark:bg-[#0A101E] border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-3">Victim Channel</th>
                  <th className="py-2.5 px-2">SCS / NRB</th>
                  <th className="py-2.5 px-2">Grid Range (MHz)</th>
                  <th className="py-2.5 px-2">Affected PRB Ranges</th>
                  <th className="py-2.5 px-2">Affected Count / %</th>
                  <th className="py-2.5 px-2">Worst PRB / IoT</th>
                  <th className="py-2.5 px-2">Mean IoT</th>
                  <th className="py-2.5 px-2">Control Channel Flags</th>
                  <th className="py-2.5 px-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {result.prbImpacts.map((p) => (
                  <tr
                    key={p.victimId}
                    className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors"
                  >
                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                      <div>{p.victimName}</div>
                      <div className="font-mono text-[10px] text-slate-400">
                        {p.tech} · {p.victimCentreMHz.toFixed(2)} MHz / {p.victimBwMHz} MHz
                      </div>
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {p.scsKHz} kHz / {p.nrb}
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {p.gridLowMHz.toFixed(2)} - {p.gridHighMHz.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-slate-900 dark:text-slate-100">
                      {p.affectedRanges}
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {p.affectedPrbCount}
                      </span>{' '}
                      <span className="text-slate-500">({p.pctOfPrbs.toFixed(1)}%)</span>
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">
                      {p.worstPrb !== null ? (
                        <span className="text-rose-600 dark:text-rose-400 font-semibold">
                          PRB #{p.worstPrb} ({p.worstIoTDb.toFixed(2)} dB)
                        </span>
                      ) : (
                        <span className="text-slate-400">Clean</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {p.meanIoTAffectedDb.toFixed(2)} dB
                    </td>
                    <td className="py-2.5 px-2 text-[11px] font-mono">
                      <div className="space-y-0.5">
                        {p.pucchFlag && (
                          <div className="text-rose-600 dark:text-rose-400 font-semibold">
                            ▲ PUCCH edge at risk
                          </div>
                        )}
                        {p.prachFlag && (
                          <div className="text-orange-600 dark:text-orange-400 font-semibold">
                            ▲ PRACH region hit
                          </div>
                        )}
                        {!p.pucchFlag && !p.prachFlag && (
                          <span className="text-slate-400">None</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectVictim(p.victimId)}
                        className="px-2.5 py-1 text-xs font-medium text-cyan-700 dark:text-cyan-400 border border-cyan-500/40 rounded hover:bg-cyan-500/10 cursor-pointer whitespace-nowrap"
                      >
                        View PRB Grid
                      </button>
                    </td>
                  </tr>
                ))}
                {result.prbImpacts.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      No LTE or 5G NR victim channels with active PRB grids.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
