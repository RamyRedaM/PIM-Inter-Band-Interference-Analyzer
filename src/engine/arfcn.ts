import { BandDef } from '../data/types';

/**
 * NR-ARFCN <-> Frequency (MHz) per 3GPP TS 38.104 Table 5.4.2.1-1
 * F_REF = F_REF-Offs + deltaF_Global * (N_REF - N_REF-Offs)
 */
export function nrArfcnToMHz(nRef: number): number | null {
  if (!Number.isFinite(nRef) || nRef < 0 || nRef > 3279165) return null;
  if (nRef <= 599999) {
    return roundFreq(0 + 0.005 * (nRef - 0));
  }
  if (nRef <= 2016666) {
    return roundFreq(3000 + 0.015 * (nRef - 600000));
  }
  return roundFreq(24250.08 + 0.06 * (nRef - 2016667));
}

export function mhzToNrArfcn(freqMHz: number): number | null {
  if (!Number.isFinite(freqMHz) || freqMHz < 0 || freqMHz > 100000) return null;
  if (freqMHz < 3000) {
    return Math.round(freqMHz / 0.005);
  }
  if (freqMHz < 24250.08) {
    return 600000 + Math.round((freqMHz - 3000) / 0.015);
  }
  return 2016667 + Math.round((freqMHz - 24250.08) / 0.06);
}

/**
 * EARFCN <-> Frequency (MHz) per 3GPP TS 36.101 Table 5.7.3-1
 * F_DL = F_DL_low + 0.1 * (N_DL - N_Offs-DL)
 */
export function earfcnDlToMHz(earfcn: number, band: BandDef): number | null {
  if (!band.earfcn || !Number.isFinite(earfcn)) return null;
  const freq = band.earfcn.dlLow + 0.1 * (earfcn - band.earfcn.nOffsDl);
  return roundFreq(freq);
}

export function mhzToEarfcnDl(freqMHz: number, band: BandDef): number | null {
  if (!band.earfcn || !Number.isFinite(freqMHz)) return null;
  return Math.round(band.earfcn.nOffsDl + (freqMHz - band.earfcn.dlLow) / 0.1);
}

export function earfcnUlToMHz(earfcn: number, band: BandDef): number | null {
  if (!band.earfcn || band.earfcn.ulLow === undefined || band.earfcn.nOffsUl === undefined) {
    return null;
  }
  const freq = band.earfcn.ulLow + 0.1 * (earfcn - band.earfcn.nOffsUl);
  return roundFreq(freq);
}

function roundFreq(val: number): number {
  return Math.round(val * 1e6) / 1e6;
}
