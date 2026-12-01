import { describe, expect, it } from 'vitest';
import {
  analyzeSite,
  computeDesenseDb,
  computeNoiseFloorDbm,
  computeProductPowerDbm,
  DEFAULT_SETTINGS,
  getCarrierUlCentre,
} from '../pimEngine';
import { earfcnDlToMHz, mhzToEarfcnDl, mhzToNrArfcn, nrArfcnToMHz } from '../arfcn';
import { BUILT_IN_OPTIONAL_VICTIMS, findBandById } from '../../data/bands';
import { Carrier, Product } from '../../data/types';

function makeCarrier(partial: Partial<Carrier> & Pick<Carrier, 'id' | 'label' | 'bandId' | 'tech' | 'dlCentre' | 'bandwidth'>): Carrier {
  return {
    txPowerDbm: 46,
    systemType: 'OUTDOOR_PASSIVE_ANTENNA',
    pathGroup: 'Group A',
    sector: 'S1',
    noiseFigureDb: 3,
    enabled: true,
    isVictim: true,
    isAggressor: true,
    ...partial,
  };
}

describe('PIM & Inter-Band Interference Engine Validation (T1 - T14)', () => {
  it('T1: B3 DL 1842.5/20 2nd harmonic hits n78 3700/100 (overlap 40 MHz, 100% product, 40% victim)', () => {
    const carriers: Carrier[] = [
      makeCarrier({ id: 'C1', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, scsKHz: 15 }),
      makeCarrier({ id: 'C2', label: 'n78', bandId: 'n78', tech: 'NR', dlCentre: 3700, bandwidth: 100, scsKHz: 30, systemType: 'OUTDOOR_MMIMO_AAU', pathGroup: 'Group B' }),
    ];
    const res = analyzeSite(carriers, [], [], {}, { ...DEFAULT_SETTINGS, includeExternalPimScenario: false });
    const hit = res.hits.find(
      (h) => h.product.type === 'HARMONIC' && h.product.order === 2 && h.victimCarrierId === 'C2'
    );
    expect(hit).toBeDefined();
    expect(hit!.product.centre).toBeCloseTo(3685, 2);
    expect(hit!.product.low).toBeCloseTo(3665, 2);
    expect(hit!.product.high).toBeCloseTo(3705, 2);
    expect(hit!.product.span).toBeCloseTo(40, 2);
    expect(hit!.overlapMHz).toBeCloseTo(40, 2);
    expect(hit!.pctOfProduct).toBeCloseTo(100, 1);
    expect(hit!.pctOfVictim).toBeCloseTo(40, 1);
  });

  it('T2: B7 2655/20 + B3 1842.5/20 IM3 2xB7-B3 hits n78 3500/100 (overlap 47.5 MHz, 79.17% product)', () => {
    const carriers: Carrier[] = [
      makeCarrier({ id: 'C1', label: 'L2600', bandId: 'B7', tech: 'LTE', dlCentre: 2655, bandwidth: 20, scsKHz: 15 }),
      makeCarrier({ id: 'C2', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, scsKHz: 15 }),
      makeCarrier({ id: 'C3', label: 'n78', bandId: 'n78', tech: 'NR', dlCentre: 3500, bandwidth: 100, scsKHz: 30, pathGroup: 'Group B' }),
    ];
    const res = analyzeSite(carriers, [], [], {}, { ...DEFAULT_SETTINGS, includeExternalPimScenario: false });
    const hit = res.hits.find(
      (h) =>
        h.product.type === 'IM2TONE' &&
        h.product.order === 3 &&
        h.victimCarrierId === 'C3' &&
        Math.abs(h.product.centre - 3467.5) < 0.01
    );
    expect(hit).toBeDefined();
    expect(hit!.product.low).toBeCloseTo(3437.5, 2);
    expect(hit!.product.high).toBeCloseTo(3497.5, 2);
    expect(hit!.overlapMHz).toBeCloseTo(47.5, 2);
    expect(hit!.pctOfProduct).toBeCloseTo(79.17, 1);
  });

  it('T3: B1 2140/20 + B3 1842.5/20 IM3 2xB1-B3 hits Wi-Fi 2.4 GHz (overlap 60 MHz)', () => {
    const carriers: Carrier[] = [
      makeCarrier({ id: 'C1', label: 'L2100', bandId: 'B1', tech: 'LTE', dlCentre: 2140, bandwidth: 20, scsKHz: 15 }),
      makeCarrier({ id: 'C2', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, scsKHz: 15 }),
    ];
    const wifiVictim = BUILT_IN_OPTIONAL_VICTIMS.map((v) => ({
      ...v,
      enabled: v.id === 'opt-wifi-24',
    }));
    const res = analyzeSite(carriers, wifiVictim, [], {}, { ...DEFAULT_SETTINGS, includeExternalPimScenario: false });
    const hit = res.hits.find(
      (h) =>
        h.product.type === 'IM2TONE' &&
        h.product.order === 3 &&
        h.victimName.includes('Wi-Fi 2.4') &&
        Math.abs(h.product.centre - 2437.5) < 0.01
    );
    expect(hit).toBeDefined();
    expect(hit!.product.low).toBeCloseTo(2407.5, 2);
    expect(hit!.product.high).toBeCloseTo(2467.5, 2);
    expect(hit!.overlapMHz).toBeCloseTo(60, 2);
  });

  it('T4: B20 DL 796/10 & 811/10 IM3 2x811-796 hits UL of 796 (832-842) with 9 MHz overlap', () => {
    const carriers: Carrier[] = [
      makeCarrier({ id: 'C1', label: 'B20-796', bandId: 'B20', tech: 'LTE', dlCentre: 796, bandwidth: 10, scsKHz: 15 }),
      makeCarrier({ id: 'C2', label: 'B20-811', bandId: 'B20', tech: 'LTE', dlCentre: 811, bandwidth: 10, scsKHz: 15 }),
    ];
    const res = analyzeSite(carriers, [], [], {}, { ...DEFAULT_SETTINGS, includeExternalPimScenario: false });
    const hit = res.hits.find(
      (h) =>
        h.product.type === 'IM2TONE' &&
        h.product.order === 3 &&
        h.victimCarrierId === 'C1' &&
        Math.abs(h.product.centre - 826) < 0.01
    );
    expect(hit).toBeDefined();
    expect(hit!.product.low).toBeCloseTo(811, 2);
    expect(hit!.product.high).toBeCloseTo(841, 2);
    expect(hit!.victimLow).toBeCloseTo(832, 2);
    expect(hit!.victimHigh).toBeCloseTo(842, 2);
    expect(hit!.overlapMHz).toBeCloseTo(9, 2);
  });

  it('T5: B3 DL 1820/20 & 1860/20 IM3 2x1820-1860 hits UL of 1860 (20 MHz) and does NOT overlap UL of 1820', () => {
    const carriers: Carrier[] = [
      makeCarrier({ id: 'C1', label: 'B3-1820', bandId: 'B3', tech: 'LTE', dlCentre: 1820, bandwidth: 20, scsKHz: 15 }),
      makeCarrier({ id: 'C2', label: 'B3-1860', bandId: 'B3', tech: 'LTE', dlCentre: 1860, bandwidth: 20, scsKHz: 15 }),
    ];
    const res = analyzeSite(carriers, [], [], {}, { ...DEFAULT_SETTINGS, includeExternalPimScenario: false });
    const hitC2 = res.hits.find(
      (h) =>
        h.product.type === 'IM2TONE' &&
        h.product.order === 3 &&
        h.victimCarrierId === 'C2' &&
        Math.abs(h.product.centre - 1780) < 0.01
    );
    expect(hitC2).toBeDefined();
    expect(hitC2!.product.low).toBeCloseTo(1750, 2);
    expect(hitC2!.product.high).toBeCloseTo(1810, 2);
    expect(hitC2!.overlapMHz).toBeCloseTo(20, 2);

    const hitC1Overlap = res.hits.find(
      (h) =>
        h.product.type === 'IM2TONE' &&
        h.product.order === 3 &&
        h.victimCarrierId === 'C1' &&
        Math.abs(h.product.centre - 1780) < 0.01 &&
        h.overlapMHz > 0
    );
    expect(hitC1Overlap).toBeUndefined();
  });

  it('T6: B8 DL 947.5/10 & B3 DL 1842.5/20 IM2 B3-B8 hits B8 UL (10 MHz) and is flagged even order', () => {
    const carriers: Carrier[] = [
      makeCarrier({ id: 'C1', label: 'B8', bandId: 'B8', tech: 'LTE', dlCentre: 947.5, bandwidth: 10, scsKHz: 15 }),
      makeCarrier({ id: 'C2', label: 'B3', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, scsKHz: 15 }),
    ];
    const res = analyzeSite(carriers, [], [], {}, { ...DEFAULT_SETTINGS, includeExternalPimScenario: false });
    const hit = res.hits.find(
      (h) =>
        h.product.type === 'IM2TONE' &&
        h.product.order === 2 &&
        h.victimCarrierId === 'C1' &&
        Math.abs(h.product.centre - 895) < 0.01
    );
    expect(hit).toBeDefined();
    expect(hit!.product.low).toBeCloseTo(880, 2);
    expect(hit!.product.high).toBeCloseTo(910, 2);
    expect(hit!.overlapMHz).toBeCloseTo(10, 2);
    expect(hit!.product.evenOrder).toBe(true);
  });

  it('T7: Two-tone IM3 power check at P1 = P2 = 43 dBm, IM3ref = -153 dBc gives -110 dBm', () => {
    const c1 = makeCarrier({ id: 'C1', label: 'C1', bandId: 'B3', tech: 'LTE', dlCentre: 1820, bandwidth: 20, txPowerDbm: 43 });
    const c2 = makeCarrier({ id: 'C2', label: 'C2', bandId: 'B3', tech: 'LTE', dlCentre: 1860, bandwidth: 20, txPowerDbm: 43 });
    const prod: Product = {
      id: 'P1',
      type: 'IM2TONE',
      order: 3,
      terms: [
        { carrierId: 'C1', carrierLabel: 'C1', coeff: 2 },
        { carrierId: 'C2', carrierLabel: 'C2', coeff: -1 },
      ],
      formula: '2xC1 - 1xC2',
      centre: 1780,
      low: 1750,
      high: 1810,
      span: 60,
      evenOrder: false,
    };
    const map = new Map([
      ['C1', c1],
      ['C2', c2],
    ]);
    const { pGenDbm } = computeProductPowerDbm(prod, map, DEFAULT_SETTINGS, false);
    expect(pGenDbm).toBeCloseTo(-110, 2);
  });

  it('T8: Desense check when P_in = noise floor yields 3.01 dB', () => {
    expect(computeDesenseDb(-91, -91)).toBeCloseTo(3.01, 2);
  });

  it('T9: Noise floor for BW 100 MHz, NF 3 dB equals -91 dBm', () => {
    expect(computeNoiseFloorDbm(100, 3)).toBeCloseTo(-91, 2);
  });

  it('T10: Reverse duplex B20 DL 806 computes UL centre = 847 MHz', () => {
    const b20 = findBandById('B20');
    const c = makeCarrier({ id: 'C1', label: 'B20', bandId: 'B20', tech: 'LTE', dlCentre: 806, bandwidth: 10 });
    expect(getCarrierUlCentre(c, b20)).toBeCloseTo(847, 2);
  });

  it('T11: PRB mapping on T1 (n78 3700/100 SCS 30 kHz) hits PRB 39 to 150 (112 PRB, 41.03%, partial 39 & 150)', () => {
    const carriers: Carrier[] = [
      makeCarrier({ id: 'C1', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, scsKHz: 15 }),
      makeCarrier({ id: 'C2', label: 'n78', bandId: 'n78', tech: 'NR', dlCentre: 3700, bandwidth: 100, scsKHz: 30, pathGroup: 'Group B' }),
    ];
    const res = analyzeSite(carriers, [], [], {}, { ...DEFAULT_SETTINGS, includeExternalPimScenario: false });
    const hit = res.hits.find(
      (h) => h.product.type === 'HARMONIC' && h.product.order === 2 && h.victimCarrierId === 'C2'
    );
    expect(hit?.prb).toBeDefined();
    expect(hit!.prb!.firstPrb).toBe(39);
    expect(hit!.prb!.lastPrb).toBe(150);
    expect(hit!.prb!.count).toBe(112);
    expect(hit!.prb!.pctOfPrbs).toBeCloseTo(41.03, 2);
    expect(hit!.prb!.partialEdgePrbs).toEqual([39, 150]);

    const prbImpact = res.prbImpacts.find((p) => p.victimCarrierId === 'C2');
    expect(prbImpact?.nrb).toBe(273);
    expect(prbImpact?.gridLowMHz).toBeCloseTo(3650.86, 2);
    expect(prbImpact?.gridHighMHz).toBeCloseTo(3749.14, 2);
  });

  it('T12: PRB mapping on T2 (n78 3500/100 SCS 30 kHz) hits PRB 0 to 129 (130 PRB, 47.62%, partial 129)', () => {
    const carriers: Carrier[] = [
      makeCarrier({ id: 'C1', label: 'L2600', bandId: 'B7', tech: 'LTE', dlCentre: 2655, bandwidth: 20, scsKHz: 15 }),
      makeCarrier({ id: 'C2', label: 'L1800', bandId: 'B3', tech: 'LTE', dlCentre: 1842.5, bandwidth: 20, scsKHz: 15 }),
      makeCarrier({ id: 'C3', label: 'n78', bandId: 'n78', tech: 'NR', dlCentre: 3500, bandwidth: 100, scsKHz: 30, pathGroup: 'Group B' }),
    ];
    const res = analyzeSite(carriers, [], [], {}, { ...DEFAULT_SETTINGS, includeExternalPimScenario: false });
    const hit = res.hits.find(
      (h) =>
        h.product.type === 'IM2TONE' &&
        h.product.order === 3 &&
        h.victimCarrierId === 'C3' &&
        Math.abs(h.product.centre - 3467.5) < 0.01
    );
    expect(hit?.prb).toBeDefined();
    expect(hit!.prb!.firstPrb).toBe(0);
    expect(hit!.prb!.lastPrb).toBe(129);
    expect(hit!.prb!.count).toBe(130);
    expect(hit!.prb!.pctOfPrbs).toBeCloseTo(47.62, 2);
    expect(hit!.prb!.partialEdgePrbs).toEqual([129]);
  });

  it('T13: PRB mapping on T4 (B20 UL 837/10 LTE 50 PRB) hits PRB 0 to 47 (48 PRB, 96%, partial 47, PUCCH flagged)', () => {
    const carriers: Carrier[] = [
      makeCarrier({ id: 'C1', label: 'B20-796', bandId: 'B20', tech: 'LTE', dlCentre: 796, bandwidth: 10, scsKHz: 15 }),
      makeCarrier({ id: 'C2', label: 'B20-811', bandId: 'B20', tech: 'LTE', dlCentre: 811, bandwidth: 10, scsKHz: 15 }),
    ];
    const res = analyzeSite(carriers, [], [], {}, { ...DEFAULT_SETTINGS, includeExternalPimScenario: false });
    const hit = res.hits.find(
      (h) =>
        h.product.type === 'IM2TONE' &&
        h.product.order === 3 &&
        h.victimCarrierId === 'C1' &&
        Math.abs(h.product.centre - 826) < 0.01
    );
    expect(hit?.prb).toBeDefined();
    expect(hit!.prb!.firstPrb).toBe(0);
    expect(hit!.prb!.lastPrb).toBe(47);
    expect(hit!.prb!.count).toBe(48);
    expect(hit!.prb!.pctOfPrbs).toBeCloseTo(96, 1);
    expect(hit!.prb!.partialEdgePrbs).toEqual([47]);

    const prbImpact = res.prbImpacts.find((p) => p.victimCarrierId === 'C1');
    expect(prbImpact?.gridLowMHz).toBeCloseTo(832.5, 2);
    expect(prbImpact?.gridHighMHz).toBeCloseTo(841.5, 2);
    expect(prbImpact?.pucchFlag).toBe(true);
  });

  it('T14: Per-PRB noise floor for 180 kHz (0.18 MHz), NF 3 dB equals -118.45 dBm', () => {
    expect(computeNoiseFloorDbm(0.18, 3)).toBeCloseTo(-118.45, 2);
  });

  it('EARFCN and NR-ARFCN conversions match 3GPP TS 36.101 and TS 38.104', () => {
    const b3 = findBandById('B3')!;
    expect(earfcnDlToMHz(1575, b3)).toBeCloseTo(1842.5, 2);
    expect(mhzToEarfcnDl(1842.5, b3)).toBe(1575);

    const b20 = findBandById('B20')!;
    expect(earfcnDlToMHz(6300, b20)).toBeCloseTo(806, 2);

    // NR-ARFCN for n78 3500 MHz -> 600000 + (3500 - 3000)/0.015 = 633333.33 -> 633333 (3499.995 MHz)
    expect(mhzToNrArfcn(3700)).toBe(646667);
    expect(nrArfcnToMHz(646667)).toBeCloseTo(3700.005, 3);
    expect(nrArfcnToMHz(368500)).toBeCloseTo(1842.5, 3);
  });
});
