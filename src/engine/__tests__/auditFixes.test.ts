import { describe, expect, it } from 'vitest';
import {
  analyzeSite,
  computeDesenseDb,
  DEFAULT_SETTINGS,
  getChannelRasterMHz,
  getPrachPrbRange,
  sweepCarrierFrequency,
} from '../pimEngine';
import { AnalysisSettings, Carrier, CustomVictim } from '../../data/types';

function mk(
  p: Partial<Carrier> & Pick<Carrier, 'id' | 'label' | 'bandId' | 'tech' | 'dlCentre' | 'bandwidth'>
): Carrier {
  return {
    txPowerDbm: 46,
    systemType: 'OUTDOOR_PASSIVE_ANTENNA',
    pathGroup: 'A',
    sector: 'S1',
    noiseFigureDb: 3,
    enabled: true,
    isVictim: true,
    isAggressor: true,
    ...p,
  };
}

const S: AnalysisSettings = { ...DEFAULT_SETTINGS, includeExternalPimScenario: false };

describe('Audit fix 1: generation-point coupling model', () => {
  const twoB3 = (groupB: string) => [
    mk({ id: 'C1', label: 'B3a', bandId: 'B3', tech: 'LTE', dlCentre: 1820, bandwidth: 20, pathGroup: 'A' }),
    mk({ id: 'C2', label: 'B3b', bandId: 'B3', tech: 'LTE', dlCentre: 1860, bandwidth: 20, pathGroup: groupB }),
  ];
  const find = (res: ReturnType<typeof analyzeSite>) =>
    res.hits.find((h) => h.victimCarrierId === 'C2' && Math.abs(h.product.centre - 1780) < 0.01)!;

  it('same path: 0 dB isolation and full power', () => {
    const h = find(analyzeSite(twoB3('A'), [], [], {}, S));
    expect(h.couplingPath).toBe('SHARED_PATH');
    expect(h.isolationDb).toBe(0);
    // IM3 at 2x43 dBm = -110 dBm, +0.85 x (2x3 + 1x3) dB for 46 dBm carriers
    expect(h.pimAtGenDbm).toBeCloseTo(-110 + 0.85 * 9, 6);
  });

  it('separate paths, same sector: no longer treated as one shared path', () => {
    const h = find(analyzeSite(twoB3('B'), [], [], {}, S));
    const iso = S.isolationDb.SAME_SECTOR_SEPARATE_ANTENNA; // 40 dB
    // Worst point is path B (victim's own path): C1 arrives 40 dB down with coefficient 2
    expect(h.generationGroup).toBe('B');
    expect(h.couplingPath).toBe('SHARED_PATH');
    expect(h.pimAtGenDbm).toBeCloseTo(-110 + 0.85 * (2 * (46 - iso - 43) + 1 * 3), 6);
    expect(h.severity).toBe('LOW');
  });

  it('user path relation SHARED_PATH still means 0 dB between groups', () => {
    const res = analyzeSite(twoB3('B'), [], [], { 'A::B': 'SHARED_PATH' }, S);
    const h = find(res);
    expect(h.pimAtGenDbm).toBeCloseTo(-110 + 0.85 * 9, 6);
  });
});

describe('Audit fix 2: severity from power only, structural badges kept', () => {
  it('very low power on a shared path is LOW with a SHARED_PATH_LOW_ORDER badge', () => {
    const settings: AnalysisSettings = {
      ...S,
      im3RefDbcBySystem: { ...S.im3RefDbcBySystem, INDOOR_ACTIVE_DAS: -160 },
    };
    const res = analyzeSite(
      [
        mk({ id: 'C1', label: 'a', bandId: 'B3', tech: 'LTE', dlCentre: 1820, bandwidth: 20, txPowerDbm: 10, systemType: 'INDOOR_ACTIVE_DAS' }),
        mk({ id: 'C2', label: 'b', bandId: 'B3', tech: 'LTE', dlCentre: 1860, bandwidth: 20, txPowerDbm: 10, systemType: 'INDOOR_ACTIVE_DAS' }),
      ],
      [],
      [],
      {},
      settings
    );
    const h = res.hits.find((x) => x.victimCarrierId === 'C2' && Math.abs(x.product.centre - 1780) < 0.01)!;
    expect(h.desenseDb).toBeLessThan(0.01);
    expect(h.severity).toBe('LOW');
    expect(h.structuralRisks).toContain('SHARED_PATH_LOW_ORDER');
  });

  it('2nd harmonic with no measurable desense is LOW and carries LOW_ORDER_HARMONIC', () => {
    const res = analyzeSite(
      [
        mk({ id: 'C1', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, isVictim: false, sector: 'S1' }),
        mk({ id: 'C2', label: 'n78', bandId: 'n78', tech: 'NR', dlCentre: 3700, bandwidth: 100, scsKHz: 30, pathGroup: 'B', sector: 'S2', systemType: 'OUTDOOR_MMIMO_AAU' }),
      ],
      [],
      [],
      {},
      S
    );
    const h = res.hits.find((x) => x.product.type === 'HARMONIC' && x.product.order === 2)!;
    expect(h.severity).toBe('LOW');
    expect(h.structuralRisks).toContain('LOW_ORDER_HARMONIC');
  });
});

describe('Audit fix 3: per-victim power sum', () => {
  it('aggregate desense is larger than any single product and drives the summary', () => {
    const res = analyzeSite(
      [
        mk({ id: 'C1', label: 'a', bandId: 'B3', tech: 'LTE', dlCentre: 1815, bandwidth: 15 }),
        mk({ id: 'C2', label: 'b', bandId: 'B3', tech: 'LTE', dlCentre: 1850, bandwidth: 20 }),
        mk({ id: 'C3', label: 'c', bandId: 'B3', tech: 'LTE', dlCentre: 1870, bandwidth: 10 }),
      ],
      [],
      [],
      {},
      S
    );
    const hits = res.hits.filter((h) => h.victimCarrierId === 'C2' && h.overlapMHz > 0);
    const sumMw = hits.reduce((s, h) => s + Math.pow(10, h.pimInVictimDbm / 10), 0);
    const expected = computeDesenseDb(10 * Math.log10(sumMw), hits[0].noiseFloorDbm);
    const agg = res.victimAggregates.find((v) => v.victimId === 'v-C2')!;
    expect(agg.hitCount).toBe(hits.length);
    expect(agg.aggregateDesenseDb).toBeCloseTo(expected, 6);
    expect(agg.aggregateDesenseDb).toBeGreaterThan(Math.max(...hits.map((h) => h.desenseDb)));
    expect(res.summary.worstDesenseDb).toBeGreaterThanOrEqual(agg.aggregateDesenseDb - 1e-9);
    expect(res.summary.worstSingleHitDesenseDb).toBeLessThan(res.summary.worstDesenseDb);
  });
});

describe('Audit fix 4: 3GPP co-location limit', () => {
  const carriers = (sameUnit: boolean) => [
    mk({ id: 'C1', label: 'a', bandId: 'B3', tech: 'LTE', dlCentre: 1820, bandwidth: 20, systemType: 'INDOOR_ACTIVE_DAS', pathGroup: 'RU1' }),
    mk({ id: 'C2', label: 'b', bandId: 'B3', tech: 'LTE', dlCentre: 1860, bandwidth: 20, systemType: sameUnit ? 'INDOOR_ACTIVE_DAS' : 'OUTDOOR_PASSIVE_ANTENNA', pathGroup: sameUnit ? 'RU1' : 'P1', isAggressor: true }),
  ];

  it('applies when the product forms inside one active unit: limit at connector minus isolation', () => {
    const res = analyzeSite(carriers(true), [], [], {}, S);
    const h = res.hits.find((x) => x.victimCarrierId === 'C2' && Math.abs(x.product.centre - 1780) < 0.01)!;
    const limit = -96 + 10 * Math.log10(h.overlapMHz * 10);
    expect(h.pimAtGenCompliantDbm).toBeCloseTo(limit, 6);
    expect(h.pimInVictimCompliantDbm).toBeCloseTo(limit - h.isolationDb, 6);
    // shared path (0 dB) is below the 30 dB coupling the limit assumes
    expect(h.notes.some((n) => n.includes('below the 30 dB coupling'))).toBe(true);
  });

  it('does not apply when the product forms in a passive path', () => {
    const res = analyzeSite(carriers(false), [], [], {}, S);
    const h = res.hits.find((x) => x.victimCarrierId === 'C2' && Math.abs(x.product.centre - 1780) < 0.01)!;
    expect(h.pimInVictimCompliantDbm).toBeUndefined();
  });
});

describe('Audit fix 5: TDD synchronisation', () => {
  const carriers = [
    mk({ id: 'C1', label: 'n41', bandId: 'n41', tech: 'NR', dlCentre: 2550, bandwidth: 100, scsKHz: 30 }),
    mk({ id: 'C2', label: 'n78', bandId: 'n78', tech: 'NR', dlCentre: 3500, bandwidth: 100, scsKHz: 30, pathGroup: 'B' }),
    mk({ id: 'C3', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, isVictim: false }),
  ];
  it('products from a TDD carrier into a synchronised TDD victim become INFO and leave the totals', () => {
    const off = analyzeSite(carriers, [], [], {}, S);
    const on = analyzeSite(carriers, [], [], {}, { ...S, tddSynchronized: true });
    const tddIntoN78 = (r: typeof on) =>
      r.hits.filter(
        (h) => h.victimCarrierId === 'C2' && h.overlapMHz > 0 && h.product.terms.some((t) => t.carrierId === 'C1')
      );
    expect(tddIntoN78(off).length).toBeGreaterThan(0);
    expect(tddIntoN78(off).every((h) => !h.isTddSyncSuppressed)).toBe(true);
    expect(tddIntoN78(on).every((h) => h.isTddSyncSuppressed && h.severity === 'INFO')).toBe(true);
    expect(on.summary.totalHits).toBeLessThan(off.summary.totalHits);
  });
});

describe('Audit fix 6: desense inside the overlap', () => {
  it('a narrow product in a wide channel has peak desense above channel desense', () => {
    const res = analyzeSite(
      [
        mk({ id: 'C1', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 5, isVictim: false }),
        mk({ id: 'C2', label: 'n78', bandId: 'n78', tech: 'NR', dlCentre: 3700, bandwidth: 100, scsKHz: 30 }),
      ],
      [],
      [],
      {},
      S
    );
    const h = res.hits.find((x) => x.product.type === 'HARMONIC' && x.product.order === 2)!;
    // 10 MHz product inside a 100 MHz channel: noise floor 10 dB lower inside the overlap
    const nfOverlap = h.noiseFloorDbm + 10 * Math.log10(h.overlapMHz / 100);
    expect(h.peakDesenseDb).toBeCloseTo(computeDesenseDb(h.pimInVictimDbm, nfOverlap), 6);
    expect(h.peakDesenseDb).toBeGreaterThan(h.desenseDb);
  });
});

describe('Audit fix 7: three-tone sums', () => {
  const carriers = [
    mk({ id: 'C1', label: 'L800', bandId: 'B20', tech: 'LTE', dlCentre: 806, bandwidth: 10, isVictim: false }),
    mk({ id: 'C2', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, isVictim: false }),
    mk({ id: 'C3', label: 'L2100', bandId: 'B1', tech: 'LTE', dlCentre: 2140, bandwidth: 20, isVictim: false }),
    mk({ id: 'C4', label: 'n79', bandId: 'n79', tech: 'NR', dlCentre: 4800, bandwidth: 100, scsKHz: 30, pathGroup: 'B', isAggressor: false }),
  ];
  const sumHit = (r: ReturnType<typeof analyzeSite>) =>
    r.hits.find((h) => h.product.type === 'IM3TONE' && Math.abs(h.product.centre - 4788.5) < 0.01);

  it('806 + 1842.5 + 2140 = 4788.5 MHz lands in n79 when sums are on', () => {
    const h = sumHit(analyzeSite(carriers, [], [], {}, S));
    expect(h).toBeDefined();
    expect(h!.product.span).toBeCloseTo(50, 6);
    expect(h!.victimCarrierId).toBe('C4');
  });
  it('is skipped when sums are off', () => {
    expect(sumHit(analyzeSite(carriers, [], [], {}, { ...S, includeThreeToneSum: false }))).toBeUndefined();
  });
});

describe('Audit fix 8: PRACH, custom victims, optimizer, DL-only carriers', () => {
  it('NR PRACH is offset by BWP start and 12 PRBs wide by default; LTE stays 6', () => {
    expect(getPrachPrbRange({ ...mk({ id: 'x', label: 'x', bandId: 'n78', tech: 'NR', dlCentre: 3500, bandwidth: 100 }), prachFrequencyOffset: 10, bwpStartPrb: 20 })).toEqual({ start: 30, end: 41 });
    expect(getPrachPrbRange({ ...mk({ id: 'y', label: 'y', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20 }), prachFrequencyOffset: 4, bwpStartPrb: 20 })).toEqual({ start: 4, end: 9 });
  });

  it('custom victim NF and isolation are used', () => {
    const cv: CustomVictim[] = [{ id: 'g', name: 'GNSS test', low: 3600, high: 3800, enabled: true, nfDb: 2, isolationDb: 20 }];
    const res = analyzeSite(
      [mk({ id: 'C1', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, isVictim: false })],
      cv,
      [],
      {},
      S
    );
    const h = res.hits.find((x) => x.victimName === 'GNSS test' && x.product.order === 2)!;
    expect(h.isolationDb).toBe(20);
    expect(h.noiseFloorDbm).toBeCloseTo(-174 + 10 * Math.log10(200e6) + 2, 6);
  });

  it('optimizer snaps to the channel raster and keeps a manual UL offset', () => {
    expect(getChannelRasterMHz('LTE', 1800)).toBe(0.1);
    expect(getChannelRasterMHz('NR', 3500)).toBe(0.015);
    const carriers = [
      mk({ id: 'C1', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, ulCentre: 1747.5 }),
      mk({ id: 'C2', label: 'L2600', bandId: 'B7', tech: 'LTE', dlCentre: 2655, bandwidth: 20 }),
    ];
    const opt = sweepCarrierFrequency('C1', 0.33, carriers, [], [], {}, S)!;
    for (const p of opt.points) {
      expect(Math.abs(p.centreMHz * 10 - Math.round(p.centreMHz * 10))).toBeLessThan(1e-6);
    }
    expect(Math.abs(opt.stepMHz * 10 - Math.round(opt.stepMHz * 10))).toBeLessThan(1e-6);
  });

  it('B66 carrier in the DL-only part gets no UL victim and a warning', () => {
    const res = analyzeSite(
      [mk({ id: 'C1', label: 'AWS-3 SDL', bandId: 'B66', tech: 'LTE', dlCentre: 2190, bandwidth: 20 })],
      [],
      [],
      {},
      S
    );
    expect(res.victims.find((v) => v.carrierId === 'C1')).toBeUndefined();
    expect(res.warnings.some((w) => w.includes('outside B66 UL'))).toBe(true);
  });

  it('LTE PUCCH edge width is editable', () => {
    const res = analyzeSite(
      [
        mk({ id: 'C1', label: 'a', bandId: 'B20', tech: 'LTE', dlCentre: 796, bandwidth: 10, pucchEdgePrbs: 1 }),
        mk({ id: 'C2', label: 'b', bandId: 'B20', tech: 'LTE', dlCentre: 811, bandwidth: 10 }),
      ],
      [],
      [],
      {},
      S
    );
    expect(res.prbImpacts.find((p) => p.victimCarrierId === 'C1')?.pucchFlag).toBe(true);
  });
});
