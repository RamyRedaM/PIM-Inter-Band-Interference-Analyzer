import { describe, expect, it } from 'vitest';
import {
  analyzeSite,
  DEFAULT_SETTINGS,
  gsmArfcnToUlMHz,
  isActiveHit,
  isConductedActiveHit,
} from '../pimEngine';
import { findBandById } from '../../data/bands';
import { AnalysisResult, AnalysisSettings, Carrier, CustomVictim, Hit } from '../../data/types';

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

describe('Shared hit filters (all screens use these)', () => {
  const base = { overlapMHz: 1, isSelfTdd: false, isTddSyncSuppressed: false, isExternalScenario: false } as Hit;
  it('active: overlapping, not self-TDD, not TDD-sync suppressed', () => {
    expect(isActiveHit(base)).toBe(true);
    expect(isActiveHit({ ...base, overlapMHz: 0 })).toBe(false);
    expect(isActiveHit({ ...base, isSelfTdd: true })).toBe(false);
    expect(isActiveHit({ ...base, isTddSyncSuppressed: true })).toBe(false);
  });
  it('conducted active additionally excludes the external scenario', () => {
    expect(isConductedActiveHit(base)).toBe(true);
    expect(isConductedActiveHit({ ...base, isExternalScenario: true })).toBe(false);
    expect(isActiveHit({ ...base, isExternalScenario: true })).toBe(true);
  });
});

describe('UL channel stored by the carrier table', () => {
  it('a stored UL equal to DL minus spacing is treated as derived (B66 DL-only warning fires)', () => {
    // The carrier table always stores ulCentre = DL - 400 for B66
    const res = analyzeSite(
      [mk({ id: 'C1', label: 'AWS-3 SDL', bandId: 'B66', tech: 'LTE', dlCentre: 2190, bandwidth: 20, ulCentre: 1790 })],
      [],
      [],
      {},
      DEFAULT_SETTINGS
    );
    expect(res.victims.find((v) => v.carrierId === 'C1')).toBeUndefined();
    expect(res.warnings.some((w) => w.includes('treated as DL-only'))).toBe(true);
  });

  it('a manual UL outside the band is kept as a victim with a warning', () => {
    const res = analyzeSite(
      [mk({ id: 'C1', label: 'B3 odd', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, ulCentre: 1700 })],
      [],
      [],
      {},
      DEFAULT_SETTINGS
    );
    expect(res.victims.find((v) => v.carrierId === 'C1')).toBeDefined();
    expect(res.warnings.some((w) => w.includes('manually entered UL channel'))).toBe(true);
  });
});

describe('GSM ARFCN channel marking (TS 45.005)', () => {
  it('maps ARFCN to UL centre per band', () => {
    const b8 = findBandById('B8', []);
    const b3 = findBandById('B3', []);
    const b5 = findBandById('B5', []);
    const b2 = findBandById('B2', []);
    expect(gsmArfcnToUlMHz(1, b8)).toBeCloseTo(890.2, 6);
    expect(gsmArfcnToUlMHz(124, b8)).toBeCloseTo(914.8, 6);
    expect(gsmArfcnToUlMHz(975, b8)).toBeCloseTo(880.2, 6);
    expect(gsmArfcnToUlMHz(512, b3)).toBeCloseTo(1710.2, 6);
    expect(gsmArfcnToUlMHz(885, b3)).toBeCloseTo(1784.8, 6);
    expect(gsmArfcnToUlMHz(128, b5)).toBeCloseTo(824.2, 6);
    expect(gsmArfcnToUlMHz(512, b2)).toBeCloseTo(1850.2, 6);
    expect(gsmArfcnToUlMHz(600, b8)).toBeUndefined();
    expect(gsmArfcnToUlMHz(100, b3)).toBeUndefined();
  });

  it('reports the ARFCNs inside the victim UL channel that a product hits, and flags invalid ones', () => {
    // IM2 B3 - B8 = 895 MHz, 880-910 MHz (T6). GSM 900 victim UL 897.5-907.5 MHz.
    const res = analyzeSite(
      [
        mk({ id: 'C1', label: 'L900', bandId: 'B8', tech: 'LTE', dlCentre: 947.5, bandwidth: 10, isVictim: false }),
        mk({ id: 'C2', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, isVictim: false }),
        mk({
          id: 'C3',
          label: 'GSM900',
          bandId: 'B8',
          tech: 'GSM',
          dlCentre: 947.5,
          bandwidth: 10,
          isAggressor: false,
          gsmChannels: [40, 60, 100, 600],
        }),
      ],
      [],
      [],
      {},
      { ...DEFAULT_SETTINGS, includeExternalPimScenario: false }
    );
    const h = res.hits.find((x) => x.victimCarrierId === 'C3' && Math.abs(x.product.centre - 895) < 0.01)!;
    // ARFCN 40 = 898 MHz and 60 = 902 MHz are inside 897.5-907.5; 100 = 910 MHz is outside the channel
    expect(h.gsmChannelsHit).toEqual([40, 60]);
    expect(res.warnings.some((w) => w.includes('GSM ARFCN 600'))).toBe(true);
  });
});

/**
 * Input sensitivity guard: on a site built to exercise each feature, changing any of these inputs
 * must change the analysis output. Protects against an input silently being dropped later.
 */
describe('Every input reaches the output', () => {
  const carriers: Carrier[] = [
    mk({ id: 'C1', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, scsKHz: 15 }),
    mk({ id: 'C2', label: 'L2600', bandId: 'B7', tech: 'LTE', dlCentre: 2655, bandwidth: 20, scsKHz: 15 }),
    mk({
      id: 'C3',
      label: 'n78',
      bandId: 'n78',
      tech: 'NR',
      dlCentre: 3700,
      bandwidth: 100,
      scsKHz: 30,
      txPowerDbm: 53,
      systemType: 'OUTDOOR_MMIMO_AAU',
      pathGroup: 'B',
      prachFrequencyOffset: 10,
      pucchEdgePrbs: 4,
    }),
    mk({
      id: 'C4',
      label: 'GSM900',
      bandId: 'B8',
      tech: 'GSM',
      dlCentre: 947.5,
      bandwidth: 10,
      gsmChannels: [40, 60],
    }),
    mk({ id: 'C5', label: 'L900', bandId: 'B8', tech: 'LTE', dlCentre: 937.5, bandwidth: 5, isVictim: false }),
  ];
  const customVictims: CustomVictim[] = [
    { id: 'wifi', name: 'Wi-Fi 2.4', low: 2400, high: 2483.5, enabled: true },
    { id: 'mw', name: 'MW IF', low: 3300, high: 3400, enabled: true },
  ];
  const S: AnalysisSettings = DEFAULT_SETTINGS;

  const sig = (r: AnalysisResult) =>
    JSON.stringify([
      r.hits.map((h) => [
        h.id,
        h.severity,
        +h.pimInVictimDbm.toFixed(4),
        +h.noiseFloorDbm.toFixed(4),
        h.couplingPath,
        h.prb?.firstPrb,
        h.prb?.lastPrb,
        h.gsmChannelsHit,
        h.pimInVictimCompliantDbm?.toFixed(3),
        h.notes.length,
      ]),
      r.prbImpacts.map((p) => [p.victimId, p.nrb, p.gridLowMHz, p.pucchFlag, p.prachFlag, p.worstIoTDb.toFixed(4)]),
      r.victims.map((v) => [v.id, v.low, v.high, v.nfDb]),
      r.victimAggregates.map((v) => [v.victimId, v.aggregateDesenseDb.toFixed(4)]),
      r.warnings,
    ]);
  const run = (cs = carriers, cv = customVictims, s = S, rel: Record<string, any> = {}) =>
    sig(analyzeSite(cs, cv, [], rel, s));
  const ref = run();
  const withC = (id: string, patch: Partial<Carrier>) => carriers.map((c) => (c.id === id ? { ...c, ...patch } : c));
  const withV = (id: string, patch: Partial<CustomVictim>) =>
    customVictims.map((v) => (v.id === id ? { ...v, ...patch } : v));

  const cases: [string, () => string][] = [
    ['carrier dlCentre', () => run(withC('C1', { dlCentre: 1840 }))],
    ['carrier bandwidth', () => run(withC('C1', { bandwidth: 15 }))],
    ['carrier ulCentre', () => run(withC('C1', { ulCentre: 1745 }))],
    ['carrier ulBandwidth', () => run(withC('C1', { ulBandwidth: 10 }))],
    ['carrier txPowerDbm', () => run(withC('C1', { txPowerDbm: 40 }))],
    ['carrier systemType', () => run(withC('C1', { systemType: 'INDOOR_PASSIVE_DAS' }))],
    ['carrier pathGroup', () => run(withC('C2', { pathGroup: 'Z' }))],
    ['carrier sector', () => run(withC('C3', { sector: 'S2' }))],
    ['carrier noiseFigureDb', () => run(withC('C3', { noiseFigureDb: 6 }))],
    ['carrier enabled', () => run(withC('C2', { enabled: false }))],
    ['carrier isVictim', () => run(withC('C1', { isVictim: false }))],
    ['carrier isAggressor', () => run(withC('C2', { isAggressor: false }))],
    ['carrier scsKHz', () => run(withC('C3', { scsKHz: 15 }))],
    ['carrier nrbOverride', () => run(withC('C3', { nrbOverride: 200 }))],
    ['carrier prbStartOffsetMHz', () => run(withC('C3', { prbStartOffsetMHz: 2 }))],
    ['carrier gsmChannels', () => run(withC('C4', { gsmChannels: [40] }))],
    ['custom victim range', () => run(carriers, withV('mw', { high: 3450 }))],
    ['custom victim nfDb', () => run(carriers, withV('wifi', { nfDb: 1 }))],
    ['custom victim isolationDb', () => run(carriers, withV('wifi', { isolationDb: 10 }))],
    ['custom victim noiseFloorDbm', () => run(carriers, withV('wifi', { noiseFloorDbm: -100 }))],
    ['custom victim enabled', () => run(carriers, withV('wifi', { enabled: false }))],
    ['path relation', () => run(carriers, customVictims, S, { 'A::B': 'VERTICAL_SEPARATION' })],
    ['settings.maxOrder', () => run(carriers, customVictims, { ...S, maxOrder: 5 })],
    ['settings.includeEvenOrders', () => run(carriers, customVictims, { ...S, includeEvenOrders: false })],
    ['settings.includeThreeTone', () => run(carriers, customVictims, { ...S, includeThreeTone: false })],
    ['settings.maxThreeToneOrder', () => run(carriers, customVictims, { ...S, maxThreeToneOrder: 3 })],
    ['settings.includeHarmonics', () => run(carriers, customVictims, { ...S, includeHarmonics: false })],
    ['settings.includeIntraCarrier', () => run(carriers, customVictims, { ...S, includeIntraCarrier: false })],
    ['settings.nearMissGuardMHz', () => run(carriers, customVictims, { ...S, nearMissGuardMHz: 40 })],
    ['settings.checkFullBand', () => run(carriers, customVictims, { ...S, checkFullBand: true })],
    ['settings.includeExternalPimScenario', () => run(carriers, customVictims, { ...S, includeExternalPimScenario: false })],
    ['settings.customVictimNfDb', () => run(carriers, customVictims, { ...S, customVictimNfDb: 1 })],
    ['settings.customVictimIsolationDb', () => run(carriers, customVictims, { ...S, customVictimIsolationDb: 10 })],
    ['settings.externalPimRefDbc', () => run(carriers, customVictims, { ...S, externalPimRefDbc: -120 })],
    ['settings.oddOrderDropDb', () => run(carriers, customVictims, { ...S, oddOrderDropDb: 5 })],
    ['settings.evenOrderOffsetDb', () => run(carriers, customVictims, { ...S, evenOrderOffsetDb: 0 })],
    ['settings.powerSlopeFactor', () => run(carriers, customVictims, { ...S, powerSlopeFactor: 1 })],
    ['settings.harmonic2RefDbc', () => run(carriers, customVictims, { ...S, harmonic2RefDbc: -120 })],
    ['settings.harmonicOrderDropDb', () => run(carriers, customVictims, { ...S, harmonicOrderDropDb: 3 })],
    ['settings.im3RefDbcBySystem', () => run(carriers, customVictims, { ...S, im3RefDbcBySystem: { ...S.im3RefDbcBySystem, OUTDOOR_PASSIVE_ANTENNA: -120 } })],
    ['settings.isolationDb', () => run(carriers, customVictims, { ...S, isolationDb: { ...S.isolationDb, SAME_SECTOR_SEPARATE_ANTENNA: 10 } })],
    ['settings.defaultNfBySystem', () => run(withC('C3', { noiseFigureDb: undefined }), customVictims, { ...S, defaultNfBySystem: { ...S.defaultNfBySystem, OUTDOOR_MMIMO_AAU: 9 } })],
    ['settings.severityThresholds', () => run(carriers, customVictims, { ...S, severityThresholds: { ...S.severityThresholds, criticalDesenseDb: 50, highDesenseDb: 40, mediumDesenseDb: 30 } })],
  ];

  for (const [name, fn] of cases) {
    it(`changing ${name} changes the result`, () => {
      expect(fn()).not.toBe(ref);
    });
  }
  // PRACH / PUCCH / BWP need a partial hit: the 2nd harmonic of L1800 covers n78 PRBs 39-150 only
  const prbSite: Carrier[] = [
    mk({ id: 'C1', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, isVictim: false }),
    mk({
      id: 'C3',
      label: 'n78',
      bandId: 'n78',
      tech: 'NR',
      dlCentre: 3700,
      bandwidth: 100,
      scsKHz: 30,
      systemType: 'OUTDOOR_MMIMO_AAU',
      pathGroup: 'B',
      isAggressor: false,
      prachFrequencyOffset: 10,
      pucchEdgePrbs: 4,
    }),
  ];
  const flags = (patch: Partial<Carrier>) => {
    const r = analyzeSite(prbSite.map((c) => (c.id === 'C3' ? { ...c, ...patch } : c)), [], [], {}, S);
    const p = r.prbImpacts.find((x) => x.victimCarrierId === 'C3')!;
    return { prach: p.prachFlag, pucch: p.pucchFlag };
  };
  it('PRACH / PUCCH / BWP inputs move the flags', () => {
    expect(flags({})).toEqual({ prach: false, pucch: false });
    expect(flags({ prachFrequencyOffset: 60 }).prach).toBe(true); // PRBs 60-71
    expect(flags({ bwpStartPrb: 50 }).prach).toBe(true); // 10 + 50 = PRB 60
    expect(flags({ prachFrequencyOffset: 20 }).prach).toBe(false); // PRBs 20-31
    expect(flags({ prachFrequencyOffset: 20, prachPrbCount: 24 }).prach).toBe(true); // PRBs 20-43
    expect(flags({ pucchEdgePrbs: 45 }).pucch).toBe(true); // PRBs 0-44 include 39
  });
});
