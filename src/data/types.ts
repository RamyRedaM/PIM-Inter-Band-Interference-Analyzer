export type Duplex = 'FDD' | 'TDD' | 'SDL' | 'SUL';
export type Tech = 'GSM' | 'UMTS' | 'LTE' | 'NR';

export interface EarfcnParams {
  dlLow: number;
  nOffsDl: number;
  ulLow?: number;
  nOffsUl?: number;
}

export interface BandDef {
  id: string;            // 'B3', 'n78', 'n3', 'TD-E'
  name: string;          // '1800 (DCS / GSM / LTE)'
  tech: Tech[];
  duplex: Duplex;
  fr?: 'FR1' | 'FR2';    // For NR bands
  ulLow?: number;        // MHz
  ulHigh?: number;       // MHz
  dlLow: number;         // MHz (for TDD, dl = ul = band; for SUL, dlLow/dlHigh mirror ulLow/ulHigh for range)
  dlHigh: number;        // MHz
  duplexSpacing?: number;// MHz, DL - UL (signed; negative for reverse duplex like B13, B20, B71)
  supportedBandwidths?: number[]; // MHz per 3GPP TS 25.101 / 36.101 / 38.101
  earfcn?: EarfcnParams; // TS 36.101 Table 5.7.3-1
  region?: string;       // Global, EMEA, NAR, APAC, etc.
  isCustom?: boolean;
}

export type SystemType =
  | 'INDOOR_PASSIVE_DAS'
  | 'INDOOR_ACTIVE_DAS'
  | 'OUTDOOR_PASSIVE_ANTENNA'
  | 'OUTDOOR_MMIMO_AAU'
  | 'SMALL_CELL'
  | 'SHARED_TOWER_OTHER_OPERATOR'
  | 'CUSTOM';

export type CouplingPath =
  | 'SHARED_PATH'
  | 'SAME_ANTENNA_DIFF_PORT'
  | 'SAME_SECTOR_SEPARATE_ANTENNA'
  | 'VERTICAL_SEPARATION'
  | 'DIFFERENT_SECTOR'
  | 'OTHER_OPERATOR'
  | 'EXTERNAL_PIM';

export type PathRelationType =
  | 'AUTO'
  | 'SHARED_PATH'
  | 'SAME_ANTENNA_DIFF_PORT'
  | 'SAME_SECTOR_SEPARATE_ANTENNA'
  | 'VERTICAL_SEPARATION'
  | 'DIFFERENT_SECTOR';

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NEAR_MISS' | 'INFO';

export type StructuralRisk = 'SHARED_PATH_LOW_ORDER' | 'LOW_ORDER_HARMONIC';

export interface Carrier {
  id: string;             // 'C1'
  label: string;          // 'L1800 C1'
  bandId: string;         // 'B3'
  tech: Tech;
  dlCentre: number;       // MHz (TDD: channel centre; SUL: UL centre)
  bandwidth: number;      // MHz
  ulCentre?: number;      // auto = dlCentre - duplexSpacing, user may override
  ulBandwidth?: number;   // default = bandwidth
  txPowerDbm: number;     // per carrier, at the PIM generation point
  systemType: SystemType;
  pathGroup: string;      // carriers with same pathGroup share feeder/combiner/antenna port
  sector: string;         // 'S1', 'S2', 'S3', 'S4', 'Omni'
  noiseFigureDb?: number; // victim receiver NF, default by system type
  enabled: boolean;
  isVictim: boolean;      // default true for UL / TDD channel
  isAggressor: boolean;   // default true for DL / TDD channel
  tddDlRatio?: number;    // e.g. 0.75 for DDDSU-like frames
  scsKHz?: 15 | 30 | 60 | 120;
  nrbOverride?: number;
  prbStartOffsetMHz?: number;
  prachFrequencyOffset?: number; // optional LTE prach-FrequencyOffset or NR msg1-FrequencyStart (PRB index)
  prachPrbCount?: number;        // PRACH width in PUSCH PRBs (LTE 6; NR default 12, depends on format / SCS)
  bwpStartPrb?: number;          // NR only: initial UL BWP start (CRB index on the carrier grid); msg1-FrequencyStart is relative to it
  pucchEdgePrbs?: number;        // NR configurable edge PRBs (default 4)
  gsmChannels?: number[];        // optional GSM ARFCN list (TS 45.005); hits report which 200 kHz UL channels are affected
}

export interface CustomVictim {
  id: string;
  name: string;
  low: number;
  high: number;
  noiseFloorDbm?: number;
  nfDb?: number;          // victim receiver NF (default settings.customVictimNfDb)
  isolationDb?: number;   // isolation from site transmitters (default settings.customVictimIsolationDb)
  enabled: boolean;
  isBuiltIn?: boolean;
}

export interface ProductTerm {
  carrierId: string;
  carrierLabel: string;
  coeff: number;
}

export interface Product {
  id: string;
  type: 'HARMONIC' | 'IM2TONE' | 'IM3TONE' | 'INTRA_CARRIER';
  order: number;
  terms: ProductTerm[];
  formula: string;
  centre: number;
  low: number;
  high: number;
  span: number; // MHz
  evenOrder: boolean;
}

export interface HitPrbSummary {
  firstPrb: number;
  lastPrb: number;
  count: number;
  pctOfPrbs: number;
  partialEdgePrbs: number[];
  guardBandOnly?: boolean;
}

export interface Hit {
  id: string;
  product: Product;
  victimId: string;
  victimCarrierId?: string;
  victimName: string;
  victimLow: number;
  victimHigh: number;
  overlapMHz: number;
  gapMHz: number;
  pctOfVictim: number;
  pctOfProduct: number;
  couplingPath: CouplingPath;
  isolationDb: number;
  pimAtGenDbm: number;
  pimAtGenCompliantDbm?: number; // 3GPP co-location limit at the active unit's antenna connector, scaled to the overlap BW
  pimInVictimDbm: number;
  pimInVictimCompliantDbm?: number; // highest level a 3GPP-compliant active unit may put into the victim (limit - isolation)
  noiseFloorDbm: number;
  desenseDb: number;               // desense averaged over the whole victim channel
  peakDesenseDb: number;           // desense inside the overlapped part only (equals PRB IoT for fully covered PRBs)
  desenseCompliantDb?: number;
  generationGroup?: string;        // path group where the product is assumed to form (worst case)
  structuralRisks: StructuralRisk[]; // badges independent of power (shared path low order, low-order harmonic)
  isTddSyncSuppressed?: boolean;
  gsmChannelsHit?: number[];       // GSM victims with an ARFCN list: ARFCNs whose 200 kHz UL channel overlaps the product   // TDD aggressor into synchronised TDD victim: not active in victim UL slots
  prb?: HitPrbSummary;
  severity: Severity;
  isExternalScenario?: boolean;
  isSelfTdd?: boolean;
  notes: string[];
  mitigations: string[];
}

export interface PrbImpact {
  victimId: string;
  victimCarrierId: string;
  victimName: string;
  tech: Tech;
  duplex: Duplex;
  victimCentreMHz: number;
  victimBwMHz: number;
  scsKHz: number;
  prbWidthMHz: number;
  nrb: number;
  gridLowMHz: number;
  gridHighMHz: number;
  firstPrb: number | null;
  lastPrb: number | null;
  affectedRanges: string; // e.g. '0-47, 120-135'
  affectedPrbCount: number;
  pctOfPrbs: number;
  partialEdgePrbs: number[];
  perPrbInterferenceDbm: number[]; // length nrb, -Infinity where clean
  perPrbNoiseFloorDbm: number;
  perPrbIoTDb: number[];           // length nrb, 0 where clean
  perPrbProducts: string[][];      // product formulas hitting each PRB
  worstPrb: number | null;
  worstIoTDb: number;
  meanIoTAffectedDb: number;
  pucchFlag: boolean;
  prachFlag: boolean;
  guardBandOnlyHits: number;
  mitigationHint: string;
}

export interface AnalysisSettings {
  maxOrder: number;                 // 2..15, default 7
  includeEvenOrders: boolean;       // default true
  includeThreeTone: boolean;        // default true
  maxThreeToneOrder: number;        // default 5
  includeHarmonics: boolean;        // default true
  includeIntraCarrier: boolean;     // default true
  nearMissGuardMHz: number;         // default 5
  checkFullBand: boolean;           // default false
  includeExternalPimScenario: boolean; // default true for outdoor antennas/AAU
  includeThreeToneSum: boolean;     // include all-positive 3-tone sums (f1+f2+f3), default true
  tddSynchronized: boolean;         // TDD networks on site frame-synchronised (default false = conservative)
  customVictimNfDb: number;         // default NF for custom / optional victims (default 5)
  customVictimIsolationDb: number;  // default isolation to custom / optional victims (default 40)
  colocAssumedCouplingDb: number;   // coupling loss assumed by the 3GPP co-location limit (default 30)

  // Editable PIM power planning constants (Section 5.5)
  im3RefDbcBySystem: Record<SystemType, number>;
  externalPimRefDbc: number;        // default -140
  oddOrderDropDb: number;           // default 10
  evenOrderOffsetDb: number;        // default -10
  powerSlopeFactor: number;         // default 0.85
  harmonic2RefDbc: number;          // default -140
  harmonicOrderDropDb: number;      // default 10
  activeColocLimitDbmPer100kHz: number; // default -96

  // Editable isolation defaults (Section 5.4)
  isolationDb: {
    SHARED_PATH: number;
    SAME_ANTENNA_DIFF_PORT: number;
    SAME_SECTOR_SEPARATE_ANTENNA: number;
    VERTICAL_SEPARATION: number;
    DIFFERENT_SECTOR: number;
    OTHER_OPERATOR: number;
  };

  // Editable default NF by system type (Section 5.6)
  defaultNfBySystem: Record<SystemType, number>;

  // Editable severity thresholds (Section 5.7)
  severityThresholds: {
    criticalDesenseDb: number;      // default 3
    highDesenseDb: number;          // default 1
    mediumDesenseDb: number;        // default 0.1
  };
}

export interface VictimWindow {
  id: string;
  carrierId?: string;
  name: string;
  low: number;
  high: number;
  centre: number;
  bw: number;
  noiseFloorDbm: number;
  nfDb: number;
  pathGroup?: string;
  sector?: string;
  systemType?: SystemType;
  tech?: Tech;
  duplex?: Duplex;
  isFullBand?: boolean;
  isCustom?: boolean;
  isolationDb?: number; // custom victims: isolation from site transmitters
  carrier?: Carrier;
}

export interface AnalysisSummary {
  totalProducts: number;
  productsCapped: boolean;
  totalHits: number;
  nearMissCount: number;
  countsBySeverity: Record<Severity, number>;
  worstDesenseDb: number;
  worstDesenseVictim: string;
  worstHitId: string | null;
  worstSingleHitDesenseDb: number;
  computeTimeMs: number;
}

export interface VictimAggregate {
  victimId: string;
  victimName: string;
  hitCount: number;
  totalInterferenceDbm: number;  // power sum of all conducted products in the channel
  aggregateDesenseDb: number;    // desense from the power sum
  externalAggregateDesenseDb: number; // same for the external / near-field scenario
  worstDesenseDb: number;        // max of the two
  noiseFloorDbm: number;
  severity: Severity;
}

export interface AnalysisResult {
  products: Product[];
  hits: Hit[];
  victims: VictimWindow[];
  prbImpacts: PrbImpact[];
  summary: AnalysisSummary;
  topRisks: {
    hitId: string;
    severity: Severity;
    text: string;
    desenseDb: number;
  }[];
  usedReferenceIds: string[];
  victimAggregates: VictimAggregate[];
  warnings: string[];
}

export interface CustomReference {
  id: string;
  category: string;
  title: string;
  publisher: string;
  docNumber: string;
  url?: string;
  usedFor: string;
}

export interface SiteConfig {
  id: string;
  name: string;
  location: string;
  notes: string;
  updatedAt: string;
  carriers: Carrier[];
  customVictims: CustomVictim[];
  customBands: BandDef[];
  pathRelations: Record<string, PathRelationType>; // key = sorted pair "A::B"
  settings: AnalysisSettings;
  customReferences: CustomReference[];
}

export interface ReferenceItem {
  id: string;
  category: '3GPP Specifications' | 'ITU-R Recommendations & Reports' | 'IEC & Regional Standards' | 'Vendor White Papers & Application Notes' | 'Academic & Industry Research' | 'Custom Site References';
  docNumber: string;
  title: string;
  publisher: string;
  url?: string;
  usedFor: string;
}

export interface OptimizerPoint {
  centreMHz: number;
  worstDesenseDb: number;
  criticalHighCount: number;
  totalHits: number;
}

export interface CleanWindow {
  lowMHz: number;
  highMHz: number;
  recommendedCentreMHz: number;
  widthMHz: number;
  worstDesenseDb: number;
}

export interface OptimizerResult {
  carrierId: string;
  carrierLabel: string;
  bandId: string;
  minCentreMHz: number;
  maxCentreMHz: number;
  stepMHz: number;
  points: OptimizerPoint[];
  cleanWindows: CleanWindow[];
}
