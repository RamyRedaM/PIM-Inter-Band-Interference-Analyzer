import {
  AnalysisResult,
  AnalysisSettings,
  BandDef,
  Carrier,
  CleanWindow,
  CouplingPath,
  CustomVictim,
  Hit,
  HitPrbSummary,
  OptimizerPoint,
  OptimizerResult,
  PathRelationType,
  PrbImpact,
  Product,
  ProductTerm,
  Severity,
  SystemType,
  VictimWindow,
} from '../data/types';
import { findBandById } from '../data/bands';
import { getDefaultScs, lookupNrb } from '../data/nrb';

export const MAX_PRODUCTS_CAP = 200_000;

export const DEFAULT_SETTINGS: AnalysisSettings = {
  maxOrder: 7,
  includeEvenOrders: true,
  includeThreeTone: true,
  maxThreeToneOrder: 5,
  includeHarmonics: true,
  includeIntraCarrier: true,
  nearMissGuardMHz: 5,
  checkFullBand: false,
  includeExternalPimScenario: true,

  im3RefDbcBySystem: {
    INDOOR_PASSIVE_DAS: -150,
    INDOOR_ACTIVE_DAS: -150,
    OUTDOOR_PASSIVE_ANTENNA: -153,
    OUTDOOR_MMIMO_AAU: -153,
    SMALL_CELL: -150,
    SHARED_TOWER_OTHER_OPERATOR: -153,
    CUSTOM: -150,
  },
  externalPimRefDbc: -140,
  oddOrderDropDb: 10,
  evenOrderOffsetDb: -10,
  powerSlopeFactor: 0.85,
  harmonic2RefDbc: -140,
  harmonicOrderDropDb: 10,
  activeColocLimitDbmPer100kHz: -96,

  isolationDb: {
    SHARED_PATH: 0,
    SAME_ANTENNA_DIFF_PORT: 25,
    SAME_SECTOR_SEPARATE_ANTENNA: 40,
    VERTICAL_SEPARATION: 50,
    DIFFERENT_SECTOR: 55,
    OTHER_OPERATOR: 50,
  },

  defaultNfBySystem: {
    INDOOR_PASSIVE_DAS: 4,
    INDOOR_ACTIVE_DAS: 5,
    OUTDOOR_PASSIVE_ANTENNA: 3,
    OUTDOOR_MMIMO_AAU: 3.5,
    SMALL_CELL: 7,
    SHARED_TOWER_OTHER_OPERATOR: 3,
    CUSTOM: 3.5,
  },

  severityThresholds: {
    criticalDesenseDb: 3,
    highDesenseDb: 1,
    mediumDesenseDb: 0.1,
  },
};

export function makePathPairKey(groupA: string, groupB: string): string {
  return groupA <= groupB ? `${groupA}::${groupB}` : `${groupB}::${groupA}`;
}

export function roundToHzMHz(freqMHz: number): number {
  return Math.round(freqMHz * 1e6) / 1e6;
}

export function computeNoiseFloorDbm(bandwidthMHz: number, nfDb: number): number {
  const bwHz = Math.max(bandwidthMHz * 1e6, 1);
  return -174 + 10 * Math.log10(bwHz) + nfDb;
}

export function computeDesenseDb(interferenceDbm: number, noiseFloorDbm: number): number {
  if (!Number.isFinite(interferenceDbm)) return 0;
  const diff = interferenceDbm - noiseFloorDbm;
  if (diff < -60) return 0;
  return 10 * Math.log10(1 + Math.pow(10, diff / 10));
}

export function getCarrierUlCentre(carrier: Carrier, band?: BandDef): number | undefined {
  if (band?.duplex === 'TDD') return carrier.dlCentre;
  if (band?.duplex === 'SDL') return undefined;
  if (band?.duplex === 'SUL') return carrier.ulCentre ?? carrier.dlCentre;
  if (carrier.ulCentre !== undefined && Number.isFinite(carrier.ulCentre)) {
    return carrier.ulCentre;
  }
  if (band && band.duplexSpacing !== undefined) {
    return roundToHzMHz(carrier.dlCentre - band.duplexSpacing);
  }
  return undefined;
}

export interface AggressorItem {
  carrier: Carrier;
  band?: BandDef;
  freq: number;
  bw: number;
}

export function buildAggressorsAndVictims(
  carriers: Carrier[],
  customVictims: CustomVictim[],
  customBands: BandDef[],
  settings: AnalysisSettings
): { aggressors: AggressorItem[]; victims: VictimWindow[] } {
  const aggressors: AggressorItem[] = [];
  const victims: VictimWindow[] = [];
  const fullBandAdded = new Set<string>();

  for (const c of carriers) {
    if (!c.enabled) continue;
    const band = findBandById(c.bandId, customBands);
    const duplex = band?.duplex ?? 'FDD';

    // SUL carriers are never aggressors
    if (c.isAggressor && duplex !== 'SUL') {
      aggressors.push({
        carrier: c,
        band,
        freq: c.dlCentre,
        bw: c.bandwidth,
      });
    }

    // SDL carriers are never victims
    if (c.isVictim && duplex !== 'SDL') {
      const nfDb = c.noiseFigureDb ?? settings.defaultNfBySystem[c.systemType] ?? 3;
      if (duplex === 'TDD') {
        const low = roundToHzMHz(c.dlCentre - c.bandwidth / 2);
        const high = roundToHzMHz(c.dlCentre + c.bandwidth / 2);
        victims.push({
          id: `v-${c.id}`,
          carrierId: c.id,
          name: `${c.label} (${c.bandId} TDD)`,
          low,
          high,
          centre: c.dlCentre,
          bw: c.bandwidth,
          nfDb,
          noiseFloorDbm: computeNoiseFloorDbm(c.bandwidth, nfDb),
          pathGroup: c.pathGroup,
          sector: c.sector,
          systemType: c.systemType,
          tech: c.tech,
          duplex: 'TDD',
          carrier: c,
        });
      } else {
        const ulCentre = getCarrierUlCentre(c, band);
        const ulBw = c.ulBandwidth ?? c.bandwidth;
        if (ulCentre !== undefined) {
          const low = roundToHzMHz(ulCentre - ulBw / 2);
          const high = roundToHzMHz(ulCentre + ulBw / 2);
          victims.push({
            id: `v-${c.id}`,
            carrierId: c.id,
            name: `${c.label} (${c.bandId} UL)`,
            low,
            high,
            centre: ulCentre,
            bw: ulBw,
            nfDb,
            noiseFloorDbm: computeNoiseFloorDbm(ulBw, nfDb),
            pathGroup: c.pathGroup,
            sector: c.sector,
            systemType: c.systemType,
            tech: c.tech,
            duplex,
            carrier: c,
          });
        }
      }

      // Optional full-band victim check
      if (settings.checkFullBand && band) {
        const bandKey = `${band.id}-${c.pathGroup}-${c.sector}`;
        if (!fullBandAdded.has(bandKey)) {
          fullBandAdded.add(bandKey);
          const fbLow = duplex === 'TDD' ? band.dlLow : band.ulLow;
          const fbHigh = duplex === 'TDD' ? band.dlHigh : band.ulHigh;
          if (fbLow !== undefined && fbHigh !== undefined && fbHigh > fbLow) {
            const fbBw = roundToHzMHz(fbHigh - fbLow);
            victims.push({
              id: `v-fb-${band.id}-${c.id}`,
              carrierId: c.id,
              name: `${band.id} ${duplex === 'TDD' ? 'TDD' : 'UL'} (full band)`,
              low: fbLow,
              high: fbHigh,
              centre: roundToHzMHz((fbLow + fbHigh) / 2),
              bw: fbBw,
              nfDb,
              noiseFloorDbm: computeNoiseFloorDbm(fbBw, nfDb),
              pathGroup: c.pathGroup,
              sector: c.sector,
              systemType: c.systemType,
              tech: c.tech,
              duplex,
              isFullBand: true,
            });
          }
        }
      }
    }
  }

  for (const cv of customVictims) {
    if (!cv.enabled) continue;
    const bw = Math.max(roundToHzMHz(cv.high - cv.low), 0.001);
    const nfDb = 5;
    victims.push({
      id: `v-custom-${cv.id}`,
      name: cv.name,
      low: cv.low,
      high: cv.high,
      centre: roundToHzMHz((cv.low + cv.high) / 2),
      bw,
      nfDb,
      noiseFloorDbm: cv.noiseFloorDbm ?? computeNoiseFloorDbm(bw, nfDb),
      isCustom: true,
    });
  }

  return { aggressors, victims };
}

function normalizeTerms(terms: ProductTerm[]): ProductTerm[] {
  const nonZero = terms
    .filter((t) => t.coeff !== 0)
    .sort((a, b) => a.carrierId.localeCompare(b.carrierId));
  if (nonZero.length === 0) return nonZero;
  if (nonZero[0].coeff < 0) {
    return nonZero.map((t) => ({ ...t, coeff: -t.coeff }));
  }
  return nonZero;
}

function termsSignature(terms: ProductTerm[], type: Product['type'], order: number): string {
  const base = terms.map((t) => `${t.carrierId}:${t.coeff}`).join(',');
  return `${type}|${order}|${base}`;
}

function formatFormula(terms: ProductTerm[], type: Product['type'], order: number): string {
  if (type === 'HARMONIC' && terms.length === 1) {
    const t = terms[0];
    return `${Math.abs(t.coeff)}x${t.carrierId}(${t.carrierLabel})`;
  }
  if (type === 'INTRA_CARRIER' && terms.length === 1) {
    const t = terms[0];
    return `IM${order} self-spread ${t.carrierId}(${t.carrierLabel})`;
  }
  // Put positive terms first for readability (e.g., 2xC1 - 1xC2)
  const ordered = [...terms].sort((a, b) => {
    if (a.coeff > 0 && b.coeff < 0) return -1;
    if (a.coeff < 0 && b.coeff > 0) return 1;
    return Math.abs(b.coeff) - Math.abs(a.coeff);
  });

  return ordered
    .map((t, idx) => {
      const absC = Math.abs(t.coeff);
      const termStr = `${absC}x${t.carrierId}(${t.carrierLabel})`;
      if (idx === 0) return t.coeff < 0 ? `-${termStr}` : termStr;
      return t.coeff < 0 ? ` - ${termStr}` : ` + ${termStr}`;
    })
    .join('');
}

export function generateProducts(
  aggressors: AggressorItem[],
  settings: AnalysisSettings
): { products: Product[]; capped: boolean } {
  const N = Math.max(2, Math.min(15, Math.floor(settings.maxOrder)));
  const products: Product[] = [];
  const seen = new Set<string>();
  let capped = false;
  let seq = 1;

  const pushProduct = (
    type: Product['type'],
    order: number,
    rawTerms: ProductTerm[],
    centre: number,
    span: number
  ) => {
    if (products.length >= MAX_PRODUCTS_CAP) {
      capped = true;
      return;
    }
    const evenOrder = order % 2 === 0;
    if (evenOrder && !settings.includeEvenOrders && type !== 'HARMONIC') {
      return;
    }
    if (centre <= 0 || centre + span / 2 <= 0) return;
    if (centre - span / 2 < 0) return;

    const terms = normalizeTerms(rawTerms);
    const sig = termsSignature(terms, type, order);
    if (seen.has(sig)) return;
    seen.add(sig);

    const low = roundToHzMHz(centre - span / 2);
    const high = roundToHzMHz(centre + span / 2);

    products.push({
      id: `P${seq++}`,
      type,
      order,
      terms,
      formula: formatFormula(terms, type, order),
      centre: roundToHzMHz(centre),
      low,
      high,
      span: roundToHzMHz(span),
      evenOrder,
    });
  };

  // A) Harmonics (k = 2..N)
  if (settings.includeHarmonics) {
    for (const A of aggressors) {
      for (let k = 2; k <= N; k++) {
        if (k % 2 === 0 && !settings.includeEvenOrders) {
          // Harmonics are controlled by includeHarmonics; keep 2nd harmonic even if even IM off?
          // Wait: spec 4.1 says: include even orders (default ON), include harmonics (default ON, k up to max order).
          // Keep harmonics active whenever includeHarmonics is ON.
        }
        pushProduct(
          'HARMONIC',
          k,
          [{ carrierId: A.carrier.id, carrierLabel: A.carrier.label, coeff: k }],
          k * A.freq,
          k * A.bw
        );
        if (capped) return { products, capped };
      }
    }
  }

  // B) Intra-carrier spectral spread (single wide carrier self-PIM, odd n = 3, 5..N)
  if (settings.includeIntraCarrier) {
    for (const A of aggressors) {
      for (let n = 3; n <= N; n += 2) {
        pushProduct(
          'INTRA_CARRIER',
          n,
          [{ carrierId: A.carrier.id, carrierLabel: A.carrier.label, coeff: n }],
          A.freq,
          n * A.bw
        );
        if (capped) return { products, capped };
      }
    }
  }

  // C) Two-tone IM, all unordered pairs (A, B), A != B
  for (let i = 0; i < aggressors.length; i++) {
    const A = aggressors[i];
    for (let j = i + 1; j < aggressors.length; j++) {
      const B = aggressors[j];
      for (let m = 1; m <= N - 1; m++) {
        for (let n = 1; n <= N - m; n++) {
          const order = m + n;
          if (order % 2 === 0 && !settings.includeEvenOrders) continue;
          const span = m * A.bw + n * B.bw;

          // Sum: m*A + n*B
          const cSum = m * A.freq + n * B.freq;
          pushProduct(
            'IM2TONE',
            order,
            [
              { carrierId: A.carrier.id, carrierLabel: A.carrier.label, coeff: m },
              { carrierId: B.carrier.id, carrierLabel: B.carrier.label, coeff: n },
            ],
            cSum,
            span
          );

          // Difference: |m*A - n*B|
          const diffRaw = m * A.freq - n * B.freq;
          const cDiff = Math.abs(diffRaw);
          const diffTerms: ProductTerm[] =
            diffRaw >= 0
              ? [
                  { carrierId: A.carrier.id, carrierLabel: A.carrier.label, coeff: m },
                  { carrierId: B.carrier.id, carrierLabel: B.carrier.label, coeff: -n },
                ]
              : [
                  { carrierId: B.carrier.id, carrierLabel: B.carrier.label, coeff: n },
                  { carrierId: A.carrier.id, carrierLabel: A.carrier.label, coeff: -m },
                ];
          pushProduct('IM2TONE', order, diffTerms, cDiff, span);
          if (capped) return { products, capped };
        }
      }
    }
  }

  // D) Three-tone IM (if enabled), all unordered triples up to min(N, maxThreeToneOrder)
  if (settings.includeThreeTone && aggressors.length >= 3) {
    const max3 = Math.min(N, Math.max(3, settings.maxThreeToneOrder));
    const signCombos: [number, number, number][] = [
      [1, 1, -1],
      [1, -1, 1],
      [-1, 1, 1],
      [1, -1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
      [1, 1, 1],
    ];

    for (let i = 0; i < aggressors.length; i++) {
      const A = aggressors[i];
      for (let j = i + 1; j < aggressors.length; j++) {
        const B = aggressors[j];
        for (let k = j + 1; k < aggressors.length; k++) {
          const C = aggressors[k];

          for (let order = 3; order <= max3; order++) {
            if (order % 2 === 0 && !settings.includeEvenOrders) continue;
            for (let a = 1; a <= order - 2; a++) {
              for (let b = 1; b <= order - a - 1; b++) {
                const c = order - a - b;
                if (c < 1) continue;
                const span = a * A.bw + b * B.bw + c * C.bw;

                for (const [sa, sb, sc] of signCombos) {
                  // Spec: at least one negative for difference products; skip all-positive unless order <= max3
                  if (sa > 0 && sb > 0 && sc > 0) continue;
                  const raw = sa * a * A.freq + sb * b * B.freq + sc * c * C.freq;
                  const centre = Math.abs(raw);
                  const flip = raw < 0 ? -1 : 1;
                  pushProduct(
                    'IM3TONE',
                    order,
                    [
                      { carrierId: A.carrier.id, carrierLabel: A.carrier.label, coeff: flip * sa * a },
                      { carrierId: B.carrier.id, carrierLabel: B.carrier.label, coeff: flip * sb * b },
                      { carrierId: C.carrier.id, carrierLabel: C.carrier.label, coeff: flip * sc * c },
                    ],
                    centre,
                    span
                  );
                  if (capped) return { products, capped };
                }
              }
            }
          }
        }
      }
    }
  }

  return { products, capped };
}

function isActiveEquipment(systemType: SystemType): boolean {
  return (
    systemType === 'INDOOR_ACTIVE_DAS' ||
    systemType === 'OUTDOOR_MMIMO_AAU' ||
    systemType === 'SMALL_CELL'
  );
}

function isOutdoorAntennaOrAau(systemType: SystemType): boolean {
  return (
    systemType === 'OUTDOOR_PASSIVE_ANTENNA' ||
    systemType === 'OUTDOOR_MMIMO_AAU' ||
    systemType === 'SHARED_TOWER_OTHER_OPERATOR'
  );
}

export function determineCouplingPath(
  termCarriers: Carrier[],
  victim: VictimWindow,
  pathRelations: Record<string, PathRelationType>,
  settings: AnalysisSettings
): { couplingPath: CouplingPath; isolationDb: number } {
  if (victim.isCustom || !victim.pathGroup) {
    // External custom victim (GNSS, Wi-Fi, TETRA): assume separate antenna isolation by default
    return {
      couplingPath: 'SAME_SECTOR_SEPARATE_ANTENNA',
      isolationDb: settings.isolationDb.SAME_SECTOR_SEPARATE_ANTENNA,
    };
  }

  // Check if any term carrier shares pathGroup with victim
  for (const tc of termCarriers) {
    if (tc.pathGroup === victim.pathGroup) {
      return { couplingPath: 'SHARED_PATH', isolationDb: settings.isolationDb.SHARED_PATH };
    }
    const pairKey = makePathPairKey(tc.pathGroup, victim.pathGroup);
    const rel = pathRelations[pairKey];
    if (rel === 'SHARED_PATH') {
      return { couplingPath: 'SHARED_PATH', isolationDb: settings.isolationDb.SHARED_PATH };
    }
  }

  // Evaluate worst-case (lowest isolation) coupling across term carriers
  let bestPath: CouplingPath = 'DIFFERENT_SECTOR';
  let lowestIso = settings.isolationDb.DIFFERENT_SECTOR;

  for (const tc of termCarriers) {
    const pairKey = makePathPairKey(tc.pathGroup, victim.pathGroup);
    const rel = pathRelations[pairKey];
    let path: CouplingPath;
    let iso: number;

    if (rel && rel !== 'AUTO') {
      path = rel;
      iso = settings.isolationDb[rel];
    } else if (
      tc.systemType === 'SHARED_TOWER_OTHER_OPERATOR' ||
      victim.systemType === 'SHARED_TOWER_OTHER_OPERATOR'
    ) {
      path = 'OTHER_OPERATOR';
      iso = settings.isolationDb.OTHER_OPERATOR;
    } else if (tc.sector === victim.sector || tc.sector === 'Omni' || victim.sector === 'Omni') {
      path = 'SAME_SECTOR_SEPARATE_ANTENNA';
      iso = settings.isolationDb.SAME_SECTOR_SEPARATE_ANTENNA;
    } else {
      path = 'DIFFERENT_SECTOR';
      iso = settings.isolationDb.DIFFERENT_SECTOR;
    }

    if (iso < lowestIso) {
      lowestIso = iso;
      bestPath = path;
    }
  }

  return { couplingPath: bestPath, isolationDb: lowestIso };
}

export function computeProductPowerDbm(
  product: Product,
  carrierMap: Map<string, Carrier>,
  settings: AnalysisSettings,
  isExternalScenario = false
): { pGenDbm: number; isActiveSource: boolean } {
  const termCarriers = product.terms
    .map((t) => carrierMap.get(t.carrierId))
    .filter((c): c is Carrier => Boolean(c));

  const isActiveSource =
    !isExternalScenario && termCarriers.some((c) => isActiveEquipment(c.systemType));

  // Worst (highest / least negative) IM3 ref among term carriers
  let im3RefDbc = -153;
  if (isExternalScenario) {
    im3RefDbc = settings.externalPimRefDbc;
  } else if (termCarriers.length > 0) {
    im3RefDbc = Math.max(
      ...termCarriers.map((c) => settings.im3RefDbcBySystem[c.systemType] ?? -150)
    );
  }

  const s = settings.powerSlopeFactor;

  if (product.type === 'HARMONIC') {
    const c = termCarriers[0];
    const p = c ? c.txPowerDbm : 43;
    const k = product.order;
    const h2Ref = isExternalScenario ? settings.externalPimRefDbc : settings.harmonic2RefDbc;
    const pGen = 43 + h2Ref - settings.harmonicOrderDropDb * (k - 2) + s * k * (p - 43);
    return { pGenDbm: pGen, isActiveSource };
  }

  // Reference power at 2 x 43 dBm (Section 5.5)
  const pref3 = 43 + im3RefDbc;
  const prefOdd = (oddOrder: number) =>
    pref3 - settings.oddOrderDropDb * ((oddOrder - 3) / 2);

  let prefOrder: number;
  if (product.order % 2 === 1) {
    prefOrder = prefOdd(product.order);
  } else {
    prefOrder = prefOdd(product.order + 1) + settings.evenOrderOffsetDb;
  }

  let powerDeltaSum = 0;
  if (product.type === 'INTRA_CARRIER') {
    const c = termCarriers[0];
    const p = c ? c.txPowerDbm : 43;
    powerDeltaSum = product.order * (p - 43);
  } else {
    for (const term of product.terms) {
      const c = carrierMap.get(term.carrierId);
      const p = c ? c.txPowerDbm : 43;
      powerDeltaSum += Math.abs(term.coeff) * (p - 43);
    }
  }

  const pGenDbm = prefOrder + s * powerDeltaSum;
  return { pGenDbm, isActiveSource };
}

export function computeHitPrbDetails(
  productLow: number,
  productHigh: number,
  victim: VictimWindow
): HitPrbSummary | undefined {
  if (!victim.carrier || (victim.tech !== 'LTE' && victim.tech !== 'NR') || victim.isFullBand) {
    return undefined;
  }
  const c = victim.carrier;
  const scs = c.scsKHz ?? getDefaultScs(c.tech, victim.duplex ?? 'FDD', victim.centre);
  const lookup = lookupNrb(c.tech, victim.bw, scs, victim.centre, c.nrbOverride);
  if (!lookup.valid || !lookup.nrb || !lookup.prbWidthMHz) return undefined;

  const { nrb, prbWidthMHz } = lookup;
  const txBw = nrb * prbWidthMHz;
  const gridLow =
    c.prbStartOffsetMHz !== undefined
      ? roundToHzMHz(victim.centre - victim.bw / 2 + c.prbStartOffsetMHz)
      : roundToHzMHz(victim.centre - txBw / 2);
  const gridHigh = roundToHzMHz(gridLow + txBw);

  const a = roundToHzMHz(Math.max(productLow, gridLow));
  const b = roundToHzMHz(Math.min(productHigh, gridHigh));

  if (a >= b - 1e-6) {
    return {
      firstPrb: -1,
      lastPrb: -1,
      count: 0,
      pctOfPrbs: 0,
      partialEdgePrbs: [],
      guardBandOnly: true,
    };
  }

  const firstPrb = Math.max(0, Math.floor(roundToHzMHz((a - gridLow) / prbWidthMHz) + 1e-9));
  const lastPrb = Math.min(
    nrb - 1,
    Math.ceil(roundToHzMHz((b - gridLow) / prbWidthMHz) - 1e-9) - 1
  );

  if (lastPrb < firstPrb) {
    return {
      firstPrb: -1,
      lastPrb: -1,
      count: 0,
      pctOfPrbs: 0,
      partialEdgePrbs: [],
      guardBandOnly: true,
    };
  }

  const partialEdgePrbs: number[] = [];
  const checkPartial = (k: number) => {
    const pLow = roundToHzMHz(gridLow + k * prbWidthMHz);
    const pHigh = roundToHzMHz(gridLow + (k + 1) * prbWidthMHz);
    const ov = roundToHzMHz(Math.min(b, pHigh) - Math.max(a, pLow));
    if (ov > 1e-6 && ov < prbWidthMHz - 1e-5) {
      partialEdgePrbs.push(k);
    }
  };

  checkPartial(firstPrb);
  if (lastPrb !== firstPrb) {
    checkPartial(lastPrb);
  }

  const count = lastPrb - firstPrb + 1;
  return {
    firstPrb,
    lastPrb,
    count,
    pctOfPrbs: (count / nrb) * 100,
    partialEdgePrbs,
    guardBandOnly: false,
  };
}

function formatPrbRanges(indices: number[]): string {
  if (indices.length === 0) return 'None';
  const sorted = [...indices].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
  return ranges.join(', ');
}

function classifySeverity(
  overlapMHz: number,
  desenseDb: number,
  couplingPath: CouplingPath,
  product: Product,
  isSelfTdd: boolean,
  settings: AnalysisSettings
): Severity {
  if (isSelfTdd) return 'INFO';
  if (overlapMHz <= 0) return 'NEAR_MISS';

  const { criticalDesenseDb, highDesenseDb, mediumDesenseDb } = settings.severityThresholds;

  if (
    desenseDb >= criticalDesenseDb ||
    (couplingPath === 'SHARED_PATH' && product.order <= 5 && overlapMHz > 0)
  ) {
    return 'CRITICAL';
  }
  if (
    (desenseDb >= highDesenseDb && desenseDb < criticalDesenseDb) ||
    (couplingPath === 'SHARED_PATH' && product.order >= 7 && product.order <= 9)
  ) {
    return 'HIGH';
  }
  if (
    (desenseDb >= mediumDesenseDb && desenseDb < highDesenseDb) ||
    (product.type === 'HARMONIC' && product.order >= 2 && product.order <= 3)
  ) {
    return 'MEDIUM';
  }
  return 'LOW';
}

function buildMitigations(
  hit: {
    couplingPath: CouplingPath;
    product: Product;
    victim: VictimWindow;
    termCarriers: Carrier[];
    isExternalScenario: boolean;
    pctOfVictim: number;
  }
): string[] {
  const m: string[] = [];
  const { couplingPath, product, victim, termCarriers, isExternalScenario, pctOfVictim } = hit;

  if (couplingPath === 'SHARED_PATH') {
    m.push(
      'Split bands onto separate feeders or dedicated antenna ports, use low-PIM (-160 dBc class) combiners and 4.3-10 connectors, verify torque and cleanliness, and run an IEC 62037 sweep test.'
    );
  }
  if (termCarriers.some((c) => c.systemType === 'INDOOR_PASSIVE_DAS')) {
    m.push(
      'Passive DAS path: use high-PIM-rated POI and combiners, separate UL/DL paths where feasible, or offload high-power bands to an active DAS layer.'
    );
  }
  if (product.type === 'HARMONIC' && victim.duplex === 'TDD') {
    m.push(
      'Harmonic into TDD band: fit a low-pass or band-pass filter on the aggressor output, increase vertical antenna isolation, and verify RRU spurious emission compliance (3GPP TS 36.104 / 38.104).'
    );
  }
  if (isExternalScenario) {
    m.push(
      'External / near-field PIM: audit rooftop and tower metalwork (brackets, clamps, fences, loose bolts) within the antenna main beam and near field.'
    );
  }
  if (pctOfVictim > 0 && pctOfVictim < 35) {
    m.push(
      'Partial band-edge overlap: use the Carrier Placement Optimizer to shift the aggressor centre frequency or apply PUSCH PRB avoidance on the affected edge PRBs.'
    );
  }
  if (m.length === 0) {
    m.push(
      'Verify antenna-to-antenna isolation (target >= 40 dB) and evaluate carrier frequency re-planning in the Optimizer tab.'
    );
  }
  return m;
}

export function analyzeSite(
  carriers: Carrier[],
  customVictims: CustomVictim[],
  customBands: BandDef[],
  pathRelations: Record<string, PathRelationType>,
  settings: AnalysisSettings
): AnalysisResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const carrierMap = new Map<string, Carrier>(carriers.map((c) => [c.id, c]));

  const { aggressors, victims } = buildAggressorsAndVictims(
    carriers,
    customVictims,
    customBands,
    settings
  );

  const { products, capped } = generateProducts(aggressors, settings);
  const hits: Hit[] = [];
  let hitSeq = 1;

  for (const product of products) {
    const termCarriers = product.terms
      .map((t) => carrierMap.get(t.carrierId))
      .filter((c): c is Carrier => Boolean(c));

    const hasTddAggressor = termCarriers.some((c) => {
      const b = findBandById(c.bandId, customBands);
      return b?.duplex === 'TDD';
    });

    const hasOutdoorAggressor = termCarriers.some((c) => isOutdoorAntennaOrAau(c.systemType));

    for (const victim of victims) {
      const overlapMHz = roundToHzMHz(
        Math.max(0, Math.min(product.high, victim.high) - Math.max(product.low, victim.low))
      );
      const gapMHz =
        overlapMHz > 0
          ? 0
          : roundToHzMHz(Math.max(victim.low - product.high, product.low - victim.high));

      if (overlapMHz <= 0 && gapMHz > settings.nearMissGuardMHz) {
        continue;
      }

      // Check self-TDD mapping (Section 5.3)
      const isSelfTdd =
        victim.duplex === 'TDD' &&
        victim.carrierId !== undefined &&
        product.terms.every((t) => t.carrierId === victim.carrierId);

      // Evaluate primary conducted / antenna-coupled scenario
      const evalScenario = (isExternal: boolean) => {
        const coupling = isExternal
          ? { couplingPath: 'EXTERNAL_PIM' as CouplingPath, isolationDb: 0 }
          : determineCouplingPath(termCarriers, victim, pathRelations, settings);

        const { pGenDbm, isActiveSource } = computeProductPowerDbm(
          product,
          carrierMap,
          settings,
          isExternal
        );

        const effectiveOverlap = overlapMHz > 0 ? overlapMHz : Math.min(product.span, victim.bw);
        const overlapRatio = Math.max(effectiveOverlap / Math.max(product.span, 1e-6), 1e-9);
        const bwScaleDb = 10 * Math.log10(overlapRatio);
        const pInDbm = overlapMHz > 0 ? pGenDbm - coupling.isolationDb + bwScaleDb : -Infinity;
        const desenseDb = overlapMHz > 0 ? computeDesenseDb(pInDbm, victim.noiseFloorDbm) : 0;

        // 3GPP co-location spurious cap for active equipment (Section 5.5)
        let pimAtGenCompliantDbm: number | undefined;
        let pimInVictimCompliantDbm: number | undefined;
        let desenseCompliantDb: number | undefined;
        if (isActiveSource && overlapMHz > 0) {
          // -96 dBm / 100 kHz scaled to overlap bandwidth (MHz -> 100 kHz units = overlapMHz * 10)
          const capInOverlap =
            settings.activeColocLimitDbmPer100kHz + 10 * Math.log10(Math.max(overlapMHz * 10, 1e-6));
          pimAtGenCompliantDbm = Math.min(pGenDbm, capInOverlap + coupling.isolationDb);
          pimInVictimCompliantDbm = Math.min(pInDbm, capInOverlap);
          desenseCompliantDb = computeDesenseDb(pimInVictimCompliantDbm, victim.noiseFloorDbm);
        }

        const prb =
          overlapMHz > 0 ? computeHitPrbDetails(product.low, product.high, victim) : undefined;

        const severity = classifySeverity(
          overlapMHz,
          desenseDb,
          coupling.couplingPath,
          product,
          isSelfTdd,
          settings
        );

        const notes: string[] = [];
        if (isSelfTdd) {
          notes.push('Self-product on TDD carrier: applies only if UL and DL overlap in time (not normally).');
        }
        if (product.evenOrder) {
          notes.push(
            'Even-order product: typically weaker in passive components, more relevant for active non-linearity and ferromagnetic contacts.'
          );
        }
        if (hasTddAggressor) {
          const tddAg = termCarriers.find(
            (c) => findBandById(c.bandId, customBands)?.duplex === 'TDD'
          );
          const ratioPct = Math.round(((tddAg?.tddDlRatio ?? 0.75) * 100));
          notes.push(`Aggressor is TDD: product present only during its DL slots (DL ratio ${ratioPct}%).`);
        }
        if (hasTddAggressor && victim.duplex === 'TDD' && !isSelfTdd) {
          notes.push(
            'If both TDD networks are frame-synchronised, DL and UL slots align and impact is reduced.'
          );
        }
        if (isExternal) {
          notes.push(
            'Rusty bolt / near-field PIM: inspect site hardware, brackets, fences, roof metalwork.'
          );
        }
        if (prb?.guardBandOnly) {
          notes.push('Guard band only: no PRB affected inside the active transmission bandwidth.');
        }

        const pctOfVictim = (overlapMHz / Math.max(victim.bw, 1e-6)) * 100;
        const pctOfProduct = (overlapMHz / Math.max(product.span, 1e-6)) * 100;

        hits.push({
          id: `H${hitSeq++}`,
          product,
          victimId: victim.id,
          victimCarrierId: victim.carrierId,
          victimName: victim.name,
          victimLow: victim.low,
          victimHigh: victim.high,
          overlapMHz,
          gapMHz,
          pctOfVictim,
          pctOfProduct,
          couplingPath: coupling.couplingPath,
          isolationDb: coupling.isolationDb,
          pimAtGenDbm: pGenDbm,
          pimAtGenCompliantDbm,
          pimInVictimDbm: pInDbm,
          pimInVictimCompliantDbm,
          noiseFloorDbm: victim.noiseFloorDbm,
          desenseDb,
          desenseCompliantDb,
          prb,
          severity,
          isExternalScenario: isExternal,
          isSelfTdd,
          notes,
          mitigations: buildMitigations({
            couplingPath: coupling.couplingPath,
            product,
            victim,
            termCarriers,
            isExternalScenario: isExternal,
            pctOfVictim,
          }),
        });
      };

      evalScenario(false);

      // External PIM ("rusty bolt") extra scenario for outdoor antennas and AAU (Section 5.4)
      if (
        settings.includeExternalPimScenario &&
        overlapMHz > 0 &&
        !isSelfTdd &&
        hasOutdoorAggressor &&
        victim.systemType &&
        isOutdoorAntennaOrAau(victim.systemType) &&
        victim.pathGroup &&
        !termCarriers.every((tc) => tc.pathGroup === victim.pathGroup)
      ) {
        evalScenario(true);
      }
    }
  }

  // Sort hits: severity priority, then desense descending, then order ascending
  const sevRank: Record<Severity, number> = {
    CRITICAL: 0,
    HIGH: 1,
    MEDIUM: 2,
    LOW: 3,
    NEAR_MISS: 4,
    INFO: 5,
  };
  hits.sort((a, b) => {
    const r = sevRank[a.severity] - sevRank[b.severity];
    if (r !== 0) return r;
    if (Math.abs(b.desenseDb - a.desenseDb) > 1e-4) return b.desenseDb - a.desenseDb;
    return a.product.order - b.product.order;
  });

  // Compute aggregated PRB impact per LTE / NR victim channel (Section 5.8)
  const prbImpacts = computeVictimPrbImpacts(victims, hits);

  // Build summary
  const countsBySeverity: Record<Severity, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
    NEAR_MISS: 0,
    INFO: 0,
  };
  let totalHits = 0;
  let nearMissCount = 0;
  let worstDesenseDb = 0;
  let worstDesenseVictim = 'None';
  let worstHitId: string | null = null;

  for (const h of hits) {
    countsBySeverity[h.severity]++;
    if (h.overlapMHz > 0 && !h.isSelfTdd) {
      totalHits++;
      if (h.desenseDb > worstDesenseDb) {
        worstDesenseDb = h.desenseDb;
        worstDesenseVictim = h.victimName;
        worstHitId = h.id;
      }
    } else if (h.severity === 'NEAR_MISS') {
      nearMissCount++;
    }
  }

  // Top 10 risks plain-language explanation (Section 6.1)
  const topRisks = hits
    .filter((h) => h.overlapMHz > 0 && !h.isSelfTdd)
    .slice(0, 10)
    .map((h) => {
      const kind =
        h.product.type === 'HARMONIC'
          ? `${ordinal(h.product.order)} harmonic (${h.product.formula})`
          : `IM${h.product.order} (${h.product.formula})`;
      const prbPart =
        h.prb && !h.prb.guardBandOnly
          ? `, hitting PRB ${h.prb.firstPrb}-${h.prb.lastPrb} (${h.prb.pctOfPrbs.toFixed(1)}%)`
          : '';
      const pathLabel = formatCouplingLabel(h.couplingPath);
      return {
        hitId: h.id,
        severity: h.severity,
        desenseDb: h.desenseDb,
        text: `${kind} (${h.product.low.toFixed(1)}-${h.product.high.toFixed(1)} MHz) overlaps ${h.pctOfVictim.toFixed(1)}% of ${h.victimName}${prbPart}. ${pathLabel} (${h.desenseDb.toFixed(2)} dB desense): ${h.severity}.`,
      };
    });

  // Track references actually used in this analysis for the PDF report
  const usedRefSet = new Set<string>([
    'R3G-01',
    'R3G-07',
    'R3G-09',
    'RITU-01',
    'RITU-05',
    'RIEC-01',
    'RIEC-06',
    'RIEC-07',
    'R3G-18',
    'RITU-07',
    'RV-01',
  ]);
  if (hits.some((h) => h.product.type === 'HARMONIC')) {
    usedRefSet.add('RITU-02');
    usedRefSet.add('RA-05');
    usedRefSet.add('R3G-02');
  }
  if (hits.some((h) => h.isExternalScenario)) {
    usedRefSet.add('RV-05');
    usedRefSet.add('RA-02');
    usedRefSet.add('RA-03');
  }
  if (hits.some((h) => h.pimAtGenCompliantDbm !== undefined)) {
    usedRefSet.add('R3G-02');
    usedRefSet.add('R3G-13');
    usedRefSet.add('R3G-14');
  }
  if (prbImpacts.length > 0) {
    usedRefSet.add('R3G-04');
    usedRefSet.add('R3G-06');
    usedRefSet.add('R3G-11');
    usedRefSet.add('R3G-12');
    usedRefSet.add('R3G-20');
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    products,
    hits,
    victims,
    prbImpacts,
    summary: {
      totalProducts: products.length,
      productsCapped: capped,
      totalHits,
      nearMissCount,
      countsBySeverity,
      worstDesenseDb,
      worstDesenseVictim,
      worstHitId,
      computeTimeMs: Math.round(t1 - t0),
    },
    topRisks,
    usedReferenceIds: Array.from(usedRefSet),
  };
}

function computeVictimPrbImpacts(victims: VictimWindow[], hits: Hit[]): PrbImpact[] {
  const results: PrbImpact[] = [];

  for (const victim of victims) {
    if (!victim.carrier || (victim.tech !== 'LTE' && victim.tech !== 'NR') || victim.isFullBand) {
      continue;
    }
    const c = victim.carrier;
    const scs = c.scsKHz ?? getDefaultScs(c.tech, victim.duplex ?? 'FDD', victim.centre);
    const lookup = lookupNrb(c.tech, victim.bw, scs, victim.centre, c.nrbOverride);
    if (!lookup.valid || !lookup.nrb || !lookup.prbWidthMHz) continue;

    const { nrb, prbWidthMHz } = lookup;
    const txBw = nrb * prbWidthMHz;
    const gridLowMHz =
      c.prbStartOffsetMHz !== undefined
        ? roundToHzMHz(victim.centre - victim.bw / 2 + c.prbStartOffsetMHz)
        : roundToHzMHz(victim.centre - txBw / 2);
    const gridHighMHz = roundToHzMHz(gridLowMHz + txBw);

    const perPrbPowerMw = new Array<number>(nrb).fill(0);
    const perPrbProducts: string[][] = Array.from({ length: nrb }, () => []);
    const partialSet = new Set<number>();
    let guardBandOnlyHits = 0;

    // Exclude external duplicate scenario from linear double-counting unless it's the only hit?
    // Better: sum non-external hits for the conducted path, or take the worst per-PRB across conducted + external.
    // Standard engineering practice: sum all primary (non-external, non-self-TDD) hitting products.
    const victimHits = hits.filter(
      (h) => h.victimId === victim.id && h.overlapMHz > 0 && !h.isSelfTdd && !h.isExternalScenario
    );

    for (const h of victimHits) {
      if (h.prb?.guardBandOnly) {
        guardBandOnlyHits++;
        continue;
      }
      const pLow = h.product.low;
      const pHigh = h.product.high;
      const a = roundToHzMHz(Math.max(pLow, gridLowMHz));
      const b = roundToHzMHz(Math.min(pHigh, gridHighMHz));
      if (a >= b - 1e-6) continue;

      const psdDbmPerMHz =
        h.pimAtGenDbm - h.isolationDb - 10 * Math.log10(Math.max(h.product.span, 1e-6));

      const kStart = Math.max(0, Math.floor(roundToHzMHz((a - gridLowMHz) / prbWidthMHz) + 1e-9));
      const kEnd = Math.min(
        nrb - 1,
        Math.ceil(roundToHzMHz((b - gridLowMHz) / prbWidthMHz) - 1e-9) - 1
      );

      for (let k = kStart; k <= kEnd; k++) {
        const prbLow = roundToHzMHz(gridLowMHz + k * prbWidthMHz);
        const prbHigh = roundToHzMHz(gridLowMHz + (k + 1) * prbWidthMHz);
        const ov = roundToHzMHz(Math.max(0, Math.min(b, prbHigh) - Math.max(a, prbLow)));
        if (ov <= 1e-6) continue;

        const cov = Math.min(1, ov / prbWidthMHz);
        if (cov < 1 - 1e-4) partialSet.add(k);

        const contribDbm = psdDbmPerMHz + 10 * Math.log10(prbWidthMHz * cov);
        perPrbPowerMw[k] += Math.pow(10, contribDbm / 10);
        if (!perPrbProducts[k].includes(h.product.formula)) {
          perPrbProducts[k].push(h.product.formula);
        }
      }
    }

    const perPrbNoiseFloorDbm = computeNoiseFloorDbm(prbWidthMHz, victim.nfDb);
    const perPrbInterferenceDbm: number[] = [];
    const perPrbIoTDb: number[] = [];
    const affectedIndices: number[] = [];
    let worstPrb: number | null = null;
    let worstIoTDb = 0;
    let iotSum = 0;

    for (let k = 0; k < nrb; k++) {
      if (perPrbPowerMw[k] > 0) {
        const intDbm = 10 * Math.log10(perPrbPowerMw[k]);
        const iot = computeDesenseDb(intDbm, perPrbNoiseFloorDbm);
        perPrbInterferenceDbm.push(intDbm);
        perPrbIoTDb.push(iot);
        affectedIndices.push(k);
        iotSum += iot;
        if (worstPrb === null || iot > worstIoTDb) {
          worstIoTDb = iot;
          worstPrb = k;
        }
      } else {
        perPrbInterferenceDbm.push(-Infinity);
        perPrbIoTDb.push(0);
      }
    }

    const edgeWidth = c.tech === 'LTE' ? 2 : (c.pucchEdgePrbs ?? 4);
    const pucchFlag = affectedIndices.some((k) => k < edgeWidth || k >= nrb - edgeWidth);

    let prachFlag = false;
    if (c.prachFrequencyOffset !== undefined && Number.isFinite(c.prachFrequencyOffset)) {
      const pStart = c.prachFrequencyOffset;
      const pEnd = pStart + 5; // 6 PRB PRACH occasion typical
      prachFlag = affectedIndices.some((k) => k >= pStart && k <= pEnd);
    }

    const affectedRanges = formatPrbRanges(affectedIndices);
    const firstPrb = affectedIndices.length > 0 ? affectedIndices[0] : null;
    const lastPrb = affectedIndices.length > 0 ? affectedIndices[affectedIndices.length - 1] : null;
    const affectedPrbCount = affectedIndices.length;
    const pctOfPrbs = (affectedPrbCount / nrb) * 100;
    const meanIoTAffectedDb = affectedPrbCount > 0 ? iotSum / affectedPrbCount : 0;

    const mitigationHint =
      affectedPrbCount > 0
        ? `Consider PUSCH scheduling avoidance / PRB blanking on PRBs ${affectedRanges}, or relocate the aggressor carrier in the Optimizer.`
        : guardBandOnlyHits > 0
          ? 'Interference falls only inside the channel guard band; active PRBs are unaffected.'
          : 'No PRBs affected.';

    results.push({
      victimId: victim.id,
      victimCarrierId: c.id,
      victimName: victim.name,
      tech: c.tech,
      duplex: victim.duplex ?? 'FDD',
      victimCentreMHz: victim.centre,
      victimBwMHz: victim.bw,
      scsKHz: scs,
      prbWidthMHz,
      nrb,
      gridLowMHz,
      gridHighMHz,
      firstPrb,
      lastPrb,
      affectedRanges,
      affectedPrbCount,
      pctOfPrbs,
      partialEdgePrbs: Array.from(partialSet).sort((a, b) => a - b),
      perPrbInterferenceDbm,
      perPrbNoiseFloorDbm,
      perPrbIoTDb,
      perPrbProducts,
      worstPrb,
      worstIoTDb,
      meanIoTAffectedDb,
      pucchFlag,
      prachFlag,
      guardBandOnlyHits,
      mitigationHint,
    });
  }

  return results;
}

/**
 * Carrier Placement Optimizer (Section 6.5)
 * Sweeps a chosen carrier's centre frequency across its valid band range.
 */
export function sweepCarrierFrequency(
  targetCarrierId: string,
  stepMHz: number,
  carriers: Carrier[],
  customVictims: CustomVictim[],
  customBands: BandDef[],
  pathRelations: Record<string, PathRelationType>,
  settings: AnalysisSettings
): OptimizerResult | null {
  const target = carriers.find((c) => c.id === targetCarrierId);
  if (!target) return null;
  const band = findBandById(target.bandId, customBands);
  if (!band) return null;

  const minCentreMHz = roundToHzMHz(band.dlLow + target.bandwidth / 2);
  const maxCentreMHz = roundToHzMHz(band.dlHigh - target.bandwidth / 2);
  if (maxCentreMHz < minCentreMHz) return null;

  const safeStep = Math.max(0.05, stepMHz);
  // Keep sweep responsive (cap at ~250 steps if band is huge like n77 900 MHz with 0.1 MHz step)
  const rawSteps = Math.floor((maxCentreMHz - minCentreMHz) / safeStep) + 1;
  const effectiveStep = rawSteps > 250 ? roundToHzMHz((maxCentreMHz - minCentreMHz) / 250) : safeStep;

  const points: OptimizerPoint[] = [];
  const optSettings: AnalysisSettings = {
    ...settings,
    includeExternalPimScenario: false,
    checkFullBand: false,
  };

  for (let f = minCentreMHz; f <= maxCentreMHz + 1e-6; f = roundToHzMHz(f + effectiveStep)) {
    const clampedF = Math.min(f, maxCentreMHz);
    const modifiedCarriers = carriers.map((c) => {
      if (c.id !== targetCarrierId) return c;
      const ulCentre =
        band.duplex === 'FDD' && band.duplexSpacing !== undefined
          ? roundToHzMHz(clampedF - band.duplexSpacing)
          : undefined;
      return {
        ...c,
        dlCentre: clampedF,
        ulCentre,
      };
    });

    const res = analyzeSite(modifiedCarriers, customVictims, customBands, pathRelations, optSettings);
    points.push({
      centreMHz: clampedF,
      worstDesenseDb: Number(res.summary.worstDesenseDb.toFixed(3)),
      criticalHighCount: res.summary.countsBySeverity.CRITICAL + res.summary.countsBySeverity.HIGH,
      totalHits: res.summary.totalHits,
    });
    if (clampedF >= maxCentreMHz) break;
  }

  // Extract contiguous clean windows (criticalHighCount === 0)
  const cleanWindows: CleanWindow[] = [];
  let winStart: OptimizerPoint | null = null;
  let winPoints: OptimizerPoint[] = [];

  const flushWindow = () => {
    if (!winStart || winPoints.length === 0) return;
    const lowMHz = winPoints[0].centreMHz;
    const highMHz = winPoints[winPoints.length - 1].centreMHz;
    // Choose point inside window with minimum worstDesenseDb (preferring centre of window on tie)
    const midIdx = Math.floor(winPoints.length / 2);
    let bestPt = winPoints[midIdx];
    for (const pt of winPoints) {
      if (pt.worstDesenseDb < bestPt.worstDesenseDb - 1e-4) {
        bestPt = pt;
      }
    }
    cleanWindows.push({
      lowMHz,
      highMHz,
      recommendedCentreMHz: bestPt.centreMHz,
      widthMHz: roundToHzMHz(highMHz - lowMHz),
      worstDesenseDb: bestPt.worstDesenseDb,
    });
    winStart = null;
    winPoints = [];
  };

  for (const pt of points) {
    if (pt.criticalHighCount === 0) {
      if (!winStart) winStart = pt;
      winPoints.push(pt);
    } else {
      flushWindow();
    }
  }
  flushWindow();

  return {
    carrierId: target.id,
    carrierLabel: target.label,
    bandId: target.bandId,
    minCentreMHz,
    maxCentreMHz,
    stepMHz: effectiveStep,
    points,
    cleanWindows,
  };
}

export function formatCouplingLabel(path: CouplingPath): string {
  switch (path) {
    case 'SHARED_PATH':
      return 'Shared RF path';
    case 'SAME_ANTENNA_DIFF_PORT':
      return 'Same antenna, diff port';
    case 'SAME_SECTOR_SEPARATE_ANTENNA':
      return 'Same sector, separate antenna';
    case 'VERTICAL_SEPARATION':
      return 'Vertical separation';
    case 'DIFFERENT_SECTOR':
      return 'Different sector';
    case 'OTHER_OPERATOR':
      return 'Other operator tower';
    case 'EXTERNAL_PIM':
      return 'External / near-field PIM';
  }
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
