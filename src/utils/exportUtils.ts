import { Hit, PrbImpact, SiteConfig } from '../data/types';

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildHitsCsvString(hits: Hit[]): string {
  const headers = [
    'ID',
    'Severity',
    'Order',
    'Type',
    'Formula',
    'Product Centre (MHz)',
    'Product Low (MHz)',
    'Product High (MHz)',
    'Span (MHz)',
    'Victim',
    'Victim Low (MHz)',
    'Victim High (MHz)',
    'Overlap (MHz)',
    '% of Victim',
    '% of Product',
    'Affected PRBs',
    'PRB Count',
    '% of NRB',
    'Partial Edge PRBs',
    'Coupling Path',
    'Isolation (dB)',
    'P_gen (dBm)',
    'P_in (dBm)',
    'Noise Floor (dBm)',
    'Desense (dB)',
    'In-Overlap Desense (dB)',
    'Generation Path Group',
    'Structural Risks',
    '3GPP Limit P_in (dBm)',
    'GSM ARFCNs Hit',
    'External Scenario',
    'Notes',
  ];

  const rows = hits.map((h) => [
    h.id,
    h.severity,
    h.product.order,
    h.product.type,
    h.product.formula,
    h.product.centre.toFixed(3),
    h.product.low.toFixed(3),
    h.product.high.toFixed(3),
    h.product.span.toFixed(3),
    h.victimName,
    h.victimLow.toFixed(3),
    h.victimHigh.toFixed(3),
    h.overlapMHz.toFixed(3),
    h.pctOfVictim.toFixed(2),
    h.pctOfProduct.toFixed(2),
    h.prb
      ? h.prb.guardBandOnly
        ? 'Guard band only'
        : `${h.prb.firstPrb}-${h.prb.lastPrb}`
      : 'N/A',
    h.prb ? h.prb.count : '',
    h.prb ? h.prb.pctOfPrbs.toFixed(2) : '',
    h.prb ? h.prb.partialEdgePrbs.join(';') : '',
    h.couplingPath,
    h.isolationDb.toFixed(1),
    h.pimAtGenDbm.toFixed(2),
    Number.isFinite(h.pimInVictimDbm) ? h.pimInVictimDbm.toFixed(2) : '-Inf',
    h.noiseFloorDbm.toFixed(2),
    h.desenseDb.toFixed(3),
    h.peakDesenseDb.toFixed(3),
    h.generationGroup ?? '',
    (h.structuralRisks ?? []).join(';'),
    h.pimInVictimCompliantDbm !== undefined ? h.pimInVictimCompliantDbm.toFixed(2) : '',
    (h.gsmChannelsHit ?? []).join(';'),
    h.isExternalScenario ? 'Yes' : 'No',
    h.notes.join(' | '),
  ]);

  return [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n');
}

export function exportHitsToCsv(hits: Hit[], siteName: string): void {
  const csv = buildHitsCsvString(hits);
  const safeName = (siteName || 'pim_site').replace(/[^a-zA-Z0-9_-]/g, '_');
  downloadTextFile(`${safeName}_pim_hits.csv`, csv, 'text/csv;charset=utf-8');
}

export async function copyHitsCsvToClipboard(hits: Hit[]): Promise<boolean> {
  const csv = buildHitsCsvString(hits);
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(csv);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = csv;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function exportPerPrbToCsv(prbImpacts: PrbImpact[], siteName: string): void {
  const headers = [
    'Victim',
    'Tech',
    'SCS (kHz)',
    'PRB Index',
    'Low (MHz)',
    'High (MHz)',
    'Interference (dBm/PRB)',
    'Noise Floor (dBm/PRB)',
    'IoT (dB)',
    'Contributing Products',
  ];

  const rows: (string | number)[][] = [];
  for (const impact of prbImpacts) {
    for (let k = 0; k < impact.nrb; k++) {
      const low = impact.gridLowMHz + k * impact.prbWidthMHz;
      const high = low + impact.prbWidthMHz;
      const intDbm = impact.perPrbInterferenceDbm[k];
      rows.push([
        impact.victimName,
        impact.tech,
        impact.scsKHz,
        k,
        low.toFixed(4),
        high.toFixed(4),
        Number.isFinite(intDbm) ? intDbm.toFixed(2) : 'Clean',
        impact.perPrbNoiseFloorDbm.toFixed(2),
        impact.perPrbIoTDb[k].toFixed(3),
        impact.perPrbProducts[k].join(' ; '),
      ]);
    }
  }

  const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n');
  const safeName = (siteName || 'pim_site').replace(/[^a-zA-Z0-9_-]/g, '_');
  downloadTextFile(`${safeName}_per_prb_interference.csv`, csv, 'text/csv;charset=utf-8');
}

export function exportSiteJson(site: SiteConfig): void {
  const safeName = (site.name || 'pim_site').replace(/[^a-zA-Z0-9_-]/g, '_');
  downloadTextFile(`${safeName}_config.json`, JSON.stringify(site, null, 2), 'application/json');
}

export function exportSvgElement(svgEl: SVGSVGElement | null, filenameBase: string, format: 'svg' | 'png'): void {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const rect = svgEl.getBoundingClientRect();
  const width = Math.max(rect.width, 900);
  const height = Math.max(rect.height, 400);
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(clone);

  if (format === 'svg') {
    downloadTextFile(`${filenameBase}.svg`, svgStr, 'image/svg+xml;charset=utf-8');
    return;
  }

  // PNG export via canvas
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const isDark = document.documentElement.classList.contains('dark');
      ctx.fillStyle = isDark ? '#0b1120' : '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) {
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `${filenameBase}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(pngUrl);
        }
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
