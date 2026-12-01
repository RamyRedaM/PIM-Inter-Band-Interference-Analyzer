import { Tech } from './types';

// LTE NRB Table (3GPP TS 36.101 Table 5.6-1, SCS 15 kHz)
export const LTE_NRB_TABLE: Record<number, number> = {
  1.4: 6,
  3: 15,
  5: 25,
  10: 50,
  15: 75,
  20: 100,
};

// NR FR1 NRB Table (3GPP TS 38.101-1 Table 5.3.2-1)
export const NR_FR1_NRB_TABLE: Record<15 | 30 | 60, Record<number, number>> = {
  15: {
    5: 25,
    10: 52,
    15: 79,
    20: 106,
    25: 133,
    30: 160,
    40: 216,
    50: 270,
  },
  30: {
    5: 11,
    10: 24,
    15: 38,
    20: 51,
    25: 65,
    30: 78,
    35: 92,
    40: 106,
    45: 119,
    50: 133,
    60: 162,
    70: 189,
    80: 217,
    90: 245,
    100: 273,
  },
  60: {
    10: 11,
    15: 18,
    20: 24,
    25: 31,
    30: 38,
    35: 44,
    40: 51,
    45: 58,
    50: 65,
    60: 79,
    70: 93,
    80: 107,
    90: 121,
    100: 135,
  },
};

// NR FR2 NRB Table (3GPP TS 38.101-2 Table 5.3.2-1)
export const NR_FR2_NRB_TABLE: Record<60 | 120, Record<number, number>> = {
  60: {
    50: 66,
    100: 132,
    200: 264,
  },
  120: {
    50: 32,
    100: 66,
    200: 132,
    400: 264,
  },
};

export interface NrbLookupResult {
  valid: boolean;
  nrb?: number;
  prbWidthMHz?: number;
  scsKHz?: number;
  error?: string;
}

export function getPrbWidthMHz(scsKHz: number): number {
  return (12 * scsKHz) / 1000;
}

export function getDefaultScs(tech: Tech, duplex: string, centreMHz: number): 15 | 30 | 60 | 120 {
  if (tech === 'LTE') return 15;
  if (centreMHz >= 24000) return 120; // FR2
  return duplex === 'TDD' ? 30 : 15;
}

export function lookupNrb(
  tech: Tech,
  bandwidthMHz: number,
  scsKHz: 15 | 30 | 60 | 120,
  centreMHz: number,
  nrbOverride?: number
): NrbLookupResult {
  if (tech !== 'LTE' && tech !== 'NR') {
    return { valid: false, error: 'PRB grid applies only to LTE and 5G NR carriers.' };
  }

  const effectiveScs = tech === 'LTE' ? 15 : scsKHz;
  const prbWidthMHz = getPrbWidthMHz(effectiveScs);

  if (nrbOverride !== undefined && nrbOverride > 0) {
    return {
      valid: true,
      nrb: Math.floor(nrbOverride),
      prbWidthMHz,
      scsKHz: effectiveScs,
    };
  }

  if (tech === 'LTE') {
    const nrb = LTE_NRB_TABLE[bandwidthMHz];
    if (!nrb) {
      return {
        valid: false,
        error: `Invalid LTE bandwidth ${bandwidthMHz} MHz. Standard LTE bandwidths are 1.4, 3, 5, 10, 15, or 20 MHz.`,
      };
    }
    return { valid: true, nrb, prbWidthMHz, scsKHz: 15 };
  }

  // NR lookup
  const isFr2 = centreMHz >= 24000;
  if (isFr2) {
    if (effectiveScs !== 60 && effectiveScs !== 120) {
      return {
        valid: false,
        error: `Invalid NR FR2 SCS ${effectiveScs} kHz. FR2 supports 60 or 120 kHz.`,
      };
    }
    const table = NR_FR2_NRB_TABLE[effectiveScs];
    const nrb = table?.[bandwidthMHz];
    if (!nrb) {
      return {
        valid: false,
        error: `Invalid NR FR2 combination: ${bandwidthMHz} MHz at SCS ${effectiveScs} kHz.`,
      };
    }
    return { valid: true, nrb, prbWidthMHz, scsKHz: effectiveScs };
  } else {
    if (effectiveScs !== 15 && effectiveScs !== 30 && effectiveScs !== 60) {
      return {
        valid: false,
        error: `Invalid NR FR1 SCS ${effectiveScs} kHz. FR1 supports 15, 30, or 60 kHz.`,
      };
    }
    const table = NR_FR1_NRB_TABLE[effectiveScs];
    const nrb = table?.[bandwidthMHz];
    if (!nrb) {
      return {
        valid: false,
        error: `Invalid NR FR1 combination: ${bandwidthMHz} MHz at SCS ${effectiveScs} kHz.`,
      };
    }
    return { valid: true, nrb, prbWidthMHz, scsKHz: effectiveScs };
  }
}

export function getStandardBandwidthsForTech(tech: Tech, fr?: 'FR1' | 'FR2'): number[] {
  if (tech === 'GSM') return [0.2];
  if (tech === 'UMTS') return [5];
  if (tech === 'LTE') return [1.4, 3, 5, 10, 15, 20];
  if (fr === 'FR2') return [50, 100, 200, 400];
  return [5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100];
}
