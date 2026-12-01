import React from 'react';
import { BUILT_IN_REFERENCES } from '../data/references';
import { AnalysisResult, SiteConfig } from '../data/types';
import { formatCouplingLabel } from '../engine/pimEngine';

interface PrintReportViewProps {
  site: SiteConfig;
  result: AnalysisResult;
}

export const PrintReportView: React.FC<PrintReportViewProps> = ({ site, result }) => {
  const usedRefs = [
    ...BUILT_IN_REFERENCES.filter((r) => result.usedReferenceIds.includes(r.id)),
    ...site.customReferences,
  ];

  const primaryHits = result.hits
    .filter((h) => h.overlapMHz > 0 && !h.isSelfTdd)
    .slice(0, 60);

  return (
    <div className="print-only p-6 text-slate-900 bg-white space-y-6 text-xs">
      {/* Header */}
      <div className="border-b-2 border-slate-900 pb-3 flex items-end justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            PIM &amp; Inter-Band Interference Engineering Report
          </h1>
          <p className="text-slate-600 mt-1">
            Site: <strong>{site.name}</strong> {site.location ? `· Location: ${site.location}` : ''}
          </p>
          {site.notes && <p className="text-slate-500 mt-0.5">{site.notes}</p>}
        </div>
        <div className="text-right font-mono text-[11px] text-slate-600">
          <div>Generated: {new Date().toLocaleString()}</div>
          <div>Max Order: {site.settings.maxOrder} | 3-Tone: {site.settings.includeThreeTone ? 'ON' : 'OFF'}</div>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-6 gap-2 border border-slate-300 rounded p-3">
        <div>
          <div className="text-[10px] text-slate-500">Products</div>
          <div className="font-mono text-base font-bold">{result.summary.totalProducts}</div>
        </div>
        <div>
          <div className="text-[10px] text-slate-500">Active Hits</div>
          <div className="font-mono text-base font-bold">{result.summary.totalHits}</div>
        </div>
        <div>
          <div className="text-[10px] text-rose-700">CRITICAL</div>
          <div className="font-mono text-base font-bold text-rose-700">
            {result.summary.countsBySeverity.CRITICAL}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-orange-700">HIGH</div>
          <div className="font-mono text-base font-bold text-orange-700">
            {result.summary.countsBySeverity.HIGH}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-amber-700">MEDIUM / LOW</div>
          <div className="font-mono text-base font-bold">
            {result.summary.countsBySeverity.MEDIUM} / {result.summary.countsBySeverity.LOW}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-500">Worst Desense (all products)</div>
          <div className="font-mono text-base font-bold">
            {result.summary.worstDesenseDb.toFixed(2)} dB
          </div>
        </div>
      </div>

      {/* Carrier Table */}
      <div className="print-avoid-break">
        <h2 className="text-sm font-bold mb-2">1. Configured Site Carriers</h2>
        <table className="w-full border-collapse border border-slate-300 text-[11px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 p-1.5 text-left">ID / Label</th>
              <th className="border border-slate-300 p-1.5 text-left">Tech / Band</th>
              <th className="border border-slate-300 p-1.5 text-left">DL Centre (MHz)</th>
              <th className="border border-slate-300 p-1.5 text-left">BW (MHz)</th>
              <th className="border border-slate-300 p-1.5 text-left">Tx Power (dBm)</th>
              <th className="border border-slate-300 p-1.5 text-left">System Type</th>
              <th className="border border-slate-300 p-1.5 text-left">Path Group / Sector</th>
            </tr>
          </thead>
          <tbody>
            {site.carriers.filter((c) => c.enabled).map((c) => (
              <tr key={c.id}>
                <td className="border border-slate-300 p-1.5 font-mono">{c.id} ({c.label})</td>
                <td className="border border-slate-300 p-1.5 font-mono">{c.tech} / {c.bandId}</td>
                <td className="border border-slate-300 p-1.5 font-mono">{c.dlCentre.toFixed(2)}</td>
                <td className="border border-slate-300 p-1.5 font-mono">{c.bandwidth}</td>
                <td className="border border-slate-300 p-1.5 font-mono">{c.txPowerDbm}</td>
                <td className="border border-slate-300 p-1.5">{c.systemType}</td>
                <td className="border border-slate-300 p-1.5 font-mono">{c.pathGroup} / {c.sector}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Top Risks */}
      {result.topRisks.length > 0 && (
        <div className="print-avoid-break">
          <h2 className="text-sm font-bold mb-2">2. Top Interference Risks</h2>
          <ol className="list-decimal pl-5 space-y-1">
            {result.topRisks.map((r) => (
              <li key={r.hitId}>{r.text}</li>
            ))}
          </ol>
        </div>
      )}

      {/* PRB Impact Summary */}
      {result.prbImpacts.length > 0 && (
        <div className="print-avoid-break">
          <h2 className="text-sm font-bold mb-2">3. PRB Impact per LTE / NR Victim</h2>
          <table className="w-full border-collapse border border-slate-300 text-[11px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 p-1.5 text-left">Victim</th>
                <th className="border border-slate-300 p-1.5 text-left">SCS / NRB</th>
                <th className="border border-slate-300 p-1.5 text-left">Affected PRBs</th>
                <th className="border border-slate-300 p-1.5 text-left">Count (%)</th>
                <th className="border border-slate-300 p-1.5 text-left">Worst IoT</th>
                <th className="border border-slate-300 p-1.5 text-left">Mitigation</th>
              </tr>
            </thead>
            <tbody>
              {result.prbImpacts.map((p) => (
                <tr key={p.victimId}>
                  <td className="border border-slate-300 p-1.5">{p.victimName}</td>
                  <td className="border border-slate-300 p-1.5 font-mono">{p.scsKHz} kHz / {p.nrb}</td>
                  <td className="border border-slate-300 p-1.5 font-mono">{p.affectedRanges}</td>
                  <td className="border border-slate-300 p-1.5 font-mono">{p.affectedPrbCount} ({p.pctOfPrbs.toFixed(1)}%)</td>
                  <td className="border border-slate-300 p-1.5 font-mono">{p.worstIoTDb.toFixed(2)} dB</td>
                  <td className="border border-slate-300 p-1.5">{p.mitigationHint}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Full Hit Table */}
      <div className="print-break-before">
        <h2 className="text-sm font-bold mb-2">4. Detailed Interference Hits (Top {primaryHits.length})</h2>
        <table className="w-full border-collapse border border-slate-300 text-[10px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 p-1 text-left">Sev</th>
              <th className="border border-slate-300 p-1 text-left">Ord</th>
              <th className="border border-slate-300 p-1 text-left">Formula</th>
              <th className="border border-slate-300 p-1 text-left">Range (MHz)</th>
              <th className="border border-slate-300 p-1 text-left">Victim</th>
              <th className="border border-slate-300 p-1 text-left">Overlap</th>
              <th className="border border-slate-300 p-1 text-left">PRBs</th>
              <th className="border border-slate-300 p-1 text-left">Coupling / Iso</th>
              <th className="border border-slate-300 p-1 text-left">P_in (dBm)</th>
              <th className="border border-slate-300 p-1 text-left">Desense</th>
            </tr>
          </thead>
          <tbody>
            {primaryHits.map((h) => (
              <tr key={h.id}>
                <td className="border border-slate-300 p-1 font-mono font-bold">{h.severity}</td>
                <td className="border border-slate-300 p-1 font-mono">{h.product.order}</td>
                <td className="border border-slate-300 p-1 font-mono">{h.product.formula}</td>
                <td className="border border-slate-300 p-1 font-mono">
                  {h.product.low.toFixed(1)}-{h.product.high.toFixed(1)}
                </td>
                <td className="border border-slate-300 p-1">{h.victimName}</td>
                <td className="border border-slate-300 p-1 font-mono">{h.overlapMHz.toFixed(2)} MHz</td>
                <td className="border border-slate-300 p-1 font-mono">
                  {h.prb && !h.prb.guardBandOnly ? `${h.prb.firstPrb}-${h.prb.lastPrb}` : '-'}
                </td>
                <td className="border border-slate-300 p-1">
                  {formatCouplingLabel(h.couplingPath)} ({h.isolationDb} dB)
                </td>
                <td className="border border-slate-300 p-1 font-mono">
                  {Number.isFinite(h.pimInVictimDbm) ? h.pimInVictimDbm.toFixed(1) : '-'}
                </td>
                <td className="border border-slate-300 p-1 font-mono font-bold">
                  {h.desenseDb.toFixed(2)} dB
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Planning Model Settings Used */}
      <div className="print-avoid-break">
        <h2 className="text-sm font-bold mb-1">5. Planning Constants Used</h2>
        <p className="font-mono text-[10px] text-slate-700">
          Power slope s = {site.settings.powerSlopeFactor} | Odd-order drop = {site.settings.oddOrderDropDb} dB | Even offset = {site.settings.evenOrderOffsetDb} dB | 2nd Harmonic Ref = {site.settings.harmonic2RefDbc} dBc | External PIM Ref = {site.settings.externalPimRefDbc} dBc | Active Co-loc Cap = {site.settings.activeColocLimitDbmPer100kHz} dBm/100kHz
        </p>
      </div>

      {/* References Used (Section 12.0) */}
      <div className="print-avoid-break">
        <h2 className="text-sm font-bold mb-2">6. Standards &amp; Engineering References Used</h2>
        <ul className="space-y-1 text-[10px]">
          {usedRefs.map((ref) => (
            <li key={ref.id} className="font-mono">
              <strong>[{ref.id}]</strong> {ref.docNumber}: {ref.title} ({ref.publisher})
            </li>
          ))}
        </ul>
      </div>

      {/* Disclaimer */}
      <div className="border-t border-slate-300 pt-2 text-[10px] text-slate-600">
        Disclaimer: Frequency overlap results are exact. PIM power and desense values are planning estimates based on editable reference levels and do not replace on-site PIM testing (IEC 62037) or vendor specifications.
      </div>
    </div>
  );
};
