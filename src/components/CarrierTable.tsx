import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Copy,
  HelpCircle,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  BandDef,
  Carrier,
  CustomReference,
  CustomVictim,
  Duplex,
  PathRelationType,
  SystemType,
  Tech,
} from '../data/types';
import { findBandById, getAllBands } from '../data/bands';
import { getDefaultScs, getStandardBandwidthsForTech, lookupNrb } from '../data/nrb';
import {
  DEFAULT_SETTINGS,
  getCarrierUlCentre,
  makePathPairKey,
  roundToHzMHz,
} from '../engine/pimEngine';
import { earfcnDlToMHz, mhzToEarfcnDl, mhzToNrArfcn, nrArfcnToMHz } from '../engine/arfcn';
import { RefChip } from './RefChip';

interface CarrierTableProps {
  carriers: Carrier[];
  customVictims: CustomVictim[];
  customBands: BandDef[];
  pathRelations: Record<string, PathRelationType>;
  defaultNfBySystem: Record<SystemType, number>;
  customReferences: CustomReference[];
  effectivePowerByCarrierId?: Record<string, number>;
  victimImpactByCarrierId?: Record<string, { overlapPct: number; desenseDb: number }>;
  onChangeCarriers: (carriers: Carrier[]) => void;
  onChangeCustomVictims: (victims: CustomVictim[]) => void;
  onAddCustomBand: (band: BandDef) => void;
  onChangePathRelation: (pairKey: string, rel: PathRelationType) => void;
  onNavigateToReferences: (refId?: string) => void;
}

const SYSTEM_TYPE_LABELS: Record<SystemType, string> = {
  INDOOR_PASSIVE_DAS: 'Indoor Passive DAS',
  INDOOR_ACTIVE_DAS: 'Indoor Active DAS',
  OUTDOOR_PASSIVE_ANTENNA: 'Outdoor Passive Antenna',
  OUTDOOR_MMIMO_AAU: 'Outdoor mMIMO AAU',
  SMALL_CELL: 'Small Cell / Street',
  SHARED_TOWER_OTHER_OPERATOR: 'Shared Tower (Other Op)',
  CUSTOM: 'Custom System',
};

const SECTORS = ['S1', 'S2', 'S3', 'S4', 'Omni'];

const PATH_REL_OPTIONS: { value: PathRelationType; label: string }[] = [
  { value: 'AUTO', label: 'Auto (by sector)' },
  { value: 'SHARED_PATH', label: 'Shared path (0 dB)' },
  { value: 'SAME_ANTENNA_DIFF_PORT', label: 'Same ant, diff port (25 dB)' },
  { value: 'SAME_SECTOR_SEPARATE_ANTENNA', label: 'Side-by-side (40 dB)' },
  { value: 'VERTICAL_SEPARATION', label: 'Vertical sep (50 dB)' },
  { value: 'DIFFERENT_SECTOR', label: 'Diff sector (55 dB)' },
];

const GROUP_COLORS = [
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#14b8a6',
];

function getGroupColor(group: string, allGroups: string[]): string {
  const idx = Math.max(0, allGroups.indexOf(group));
  return GROUP_COLORS[idx % GROUP_COLORS.length];
}

export const CarrierTable: React.FC<CarrierTableProps> = ({
  carriers,
  customVictims,
  customBands,
  pathRelations,
  defaultNfBySystem,
  customReferences,
  effectivePowerByCarrierId,
  victimImpactByCarrierId,
  onChangeCarriers,
  onChangeCustomVictims,
  onAddCustomBand,
  onChangePathRelation,
  onNavigateToReferences,
}) => {
  const allBands = useMemo(() => getAllBands(customBands), [customBands]);

  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [freqInputMode, setFreqInputMode] = useState<'MHZ' | 'ARFCN'>('MHZ');
  const [showPowerHelp, setShowPowerHelp] = useState(false);
  const [bandPickerCarrierId, setBandPickerCarrierId] = useState<string | null>(null);
  const [bandSearch, setBandSearch] = useState('');
  const [bandTechFilter, setBandTechFilter] = useState<Tech | 'ALL'>('ALL');
  const [bandDuplexFilter, setBandDuplexFilter] = useState<Duplex | 'ALL'>('ALL');

  // Custom victim form state
  const [newVictimName, setNewVictimName] = useState('');
  const [newVictimLow, setNewVictimLow] = useState('');
  const [newVictimHigh, setNewVictimHigh] = useState('');
  const [newVictimNf, setNewVictimNf] = useState('');

  // Custom band modal state
  const [showCustomBandModal, setShowCustomBandModal] = useState(false);
  const [cbId, setCbId] = useState('');
  const [cbName, setCbName] = useState('');
  const [cbDuplex, setCbDuplex] = useState<Duplex>('FDD');
  const [cbTech, setCbTech] = useState<Tech>('NR');
  const [cbDlLow, setCbDlLow] = useState('');
  const [cbDlHigh, setCbDlHigh] = useState('');
  const [cbUlLow, setCbUlLow] = useState('');
  const [cbUlHigh, setCbUlHigh] = useState('');

  const uniqueGroups = useMemo(() => {
    const s = new Set<string>();
    carriers.forEach((c) => {
      if (c.pathGroup.trim()) s.add(c.pathGroup.trim());
    });
    return Array.from(s);
  }, [carriers]);

  const validateCarrier = (c: Carrier): string[] => {
    const errs: string[] = [];
    const band = findBandById(c.bandId, customBands);
    if (!band) {
      errs.push(`Unknown band ${c.bandId}`);
      return errs;
    }
    const dlLowEdge = c.dlCentre - c.bandwidth / 2;
    const dlHighEdge = c.dlCentre + c.bandwidth / 2;
    if (c.bandwidth <= 0) {
      errs.push('Bandwidth must be positive.');
    }
    if (c.bandwidth > band.dlHigh - band.dlLow + 0.001) {
      errs.push(`Bandwidth (${c.bandwidth} MHz) exceeds ${band.id} band width.`);
    }
    if (dlLowEdge < band.dlLow - 0.01 || dlHighEdge > band.dlHigh + 0.01) {
      errs.push(
        `DL/Channel [${dlLowEdge.toFixed(1)}-${dlHighEdge.toFixed(1)} MHz] falls outside ${band.id} (${band.dlLow}-${band.dlHigh} MHz).`
      );
    }
    if (band.duplex === 'FDD' && band.ulLow !== undefined && band.ulHigh !== undefined) {
      const ulC = getCarrierUlCentre(c, band);
      const ulBw = c.ulBandwidth ?? c.bandwidth;
      if (ulC !== undefined) {
        const ulLowEdge = ulC - ulBw / 2;
        const ulHighEdge = ulC + ulBw / 2;
        if (ulLowEdge < band.ulLow - 0.01 || ulHighEdge > band.ulHigh + 0.01) {
          errs.push(
            `UL [${ulLowEdge.toFixed(1)}-${ulHighEdge.toFixed(1)} MHz] falls outside ${band.id} UL (${band.ulLow}-${band.ulHigh} MHz).`
          );
        }
      }
    }
    if (c.txPowerDbm < -10 || c.txPowerDbm > 70) {
      errs.push('Tx power should typically be between 0 and 65 dBm.');
    }
    if (c.tech === 'LTE' || c.tech === 'NR') {
      const scs = c.scsKHz ?? getDefaultScs(c.tech, band.duplex, c.dlCentre);
      const nrbCheck = lookupNrb(c.tech, c.bandwidth, scs, c.dlCentre, c.nrbOverride);
      if (!nrbCheck.valid && nrbCheck.error) {
        errs.push(nrbCheck.error);
      }
    }
    const dupIds = carriers.filter((x) => x.id === c.id);
    if (dupIds.length > 1) {
      errs.push(`Duplicate carrier ID ${c.id}.`);
    }
    return errs;
  };

  const updateCarrier = (id: string, patch: Partial<Carrier>) => {
    onChangeCarriers(
      carriers.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...patch };
        return next;
      })
    );
  };

  const handleBandSelect = (carrierId: string, band: BandDef) => {
    const carrier = carriers.find((c) => c.id === carrierId);
    if (!carrier) return;

    const nextTech: Tech = band.tech.includes(carrier.tech) ? carrier.tech : band.tech[0];
    const defaultBw =
      band.supportedBandwidths && band.supportedBandwidths.length > 0
        ? band.supportedBandwidths.includes(carrier.bandwidth)
          ? carrier.bandwidth
          : band.supportedBandwidths[Math.min(2, band.supportedBandwidths.length - 1)]
        : nextTech === 'UMTS'
          ? 5
          : nextTech === 'GSM'
            ? 0.2
            : 20;

    const midFreq = roundToHzMHz((band.dlLow + band.dlHigh) / 2);
    const ulCentre =
      band.duplex === 'FDD' && band.duplexSpacing !== undefined
        ? roundToHzMHz(midFreq - band.duplexSpacing)
        : undefined;
    const scsKHz =
      nextTech === 'LTE'
        ? 15
        : nextTech === 'NR'
          ? getDefaultScs('NR', band.duplex, midFreq)
          : undefined;

    updateCarrier(carrierId, {
      bandId: band.id,
      tech: nextTech,
      dlCentre: midFreq,
      bandwidth: defaultBw,
      ulCentre,
      ulBandwidth: defaultBw,
      scsKHz,
      isAggressor: band.duplex !== 'SUL',
      isVictim: band.duplex !== 'SDL',
    });
    setBandPickerCarrierId(null);
  };

  const handleAddCarrier = () => {
    let idx = carriers.length + 1;
    while (carriers.some((c) => c.id === `C${idx}`)) idx++;
    const newCarrier: Carrier = {
      id: `C${idx}`,
      label: `L1800 C${idx}`,
      bandId: 'B3',
      tech: 'LTE',
      dlCentre: 1842.5,
      bandwidth: 20,
      ulCentre: 1747.5,
      ulBandwidth: 20,
      txPowerDbm: 46,
      systemType: 'OUTDOOR_PASSIVE_ANTENNA',
      pathGroup: uniqueGroups[0] || 'Group A',
      sector: 'S1',
      noiseFigureDb: defaultNfBySystem.OUTDOOR_PASSIVE_ANTENNA ?? 3,
      enabled: true,
      isVictim: true,
      isAggressor: true,
      scsKHz: 15,
    };
    onChangeCarriers([...carriers, newCarrier]);
  };

  const handleDuplicate = (c: Carrier) => {
    let idx = carriers.length + 1;
    while (carriers.some((x) => x.id === `C${idx}`)) idx++;
    const copy: Carrier = {
      ...c,
      id: `C${idx}`,
      label: `${c.label} Copy`,
    };
    onChangeCarriers([...carriers, copy]);
  };

  const handleDelete = (id: string) => {
    onChangeCarriers(carriers.filter((c) => c.id !== id));
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= carriers.length) return;
    const next = [...carriers];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChangeCarriers(next);
  };

  const handleAddCustomVictim = (e: React.FormEvent) => {
    e.preventDefault();
    const low = parseFloat(newVictimLow);
    const high = parseFloat(newVictimHigh);
    if (!newVictimName.trim() || !Number.isFinite(low) || !Number.isFinite(high) || high <= low) {
      return;
    }
    const nf = newVictimNf.trim() ? parseFloat(newVictimNf) : undefined;
    const next: CustomVictim = {
      id: `cv-${Date.now()}`,
      name: newVictimName.trim(),
      low,
      high,
      noiseFloorDbm: Number.isFinite(nf) ? nf : undefined,
      enabled: true,
    };
    onChangeCustomVictims([...customVictims, next]);
    setNewVictimName('');
    setNewVictimLow('');
    setNewVictimHigh('');
    setNewVictimNf('');
  };

  const handleCreateCustomBand = (e: React.FormEvent) => {
    e.preventDefault();
    const dlLow = parseFloat(cbDlLow);
    const dlHigh = parseFloat(cbDlHigh);
    if (!cbId.trim() || !Number.isFinite(dlLow) || !Number.isFinite(dlHigh) || dlHigh <= dlLow) {
      return;
    }
    const ulLow = cbDuplex === 'FDD' ? parseFloat(cbUlLow) : undefined;
    const ulHigh = cbDuplex === 'FDD' ? parseFloat(cbUlHigh) : undefined;
    const spacing =
      cbDuplex === 'FDD' && ulLow !== undefined && Number.isFinite(ulLow)
        ? roundToHzMHz(dlLow - ulLow)
        : undefined;

    const newBand: BandDef = {
      id: cbId.trim(),
      name: cbName.trim() || `Custom ${cbId.trim()}`,
      tech: [cbTech],
      duplex: cbDuplex,
      dlLow,
      dlHigh,
      ulLow: Number.isFinite(ulLow) ? ulLow : undefined,
      ulHigh: Number.isFinite(ulHigh) ? ulHigh : undefined,
      duplexSpacing: spacing,
      supportedBandwidths: getStandardBandwidthsForTech(cbTech, dlLow >= 24000 ? 'FR2' : 'FR1'),
      isCustom: true,
    };
    onAddCustomBand(newBand);
    setShowCustomBandModal(false);
    setCbId('');
    setCbName('');
    setCbDlLow('');
    setCbDlHigh('');
    setCbUlLow('');
    setCbUlHigh('');
  };

  const filteredPickerBands = useMemo(() => {
    const q = bandSearch.trim().toLowerCase();
    return allBands.filter((b) => {
      if (bandTechFilter !== 'ALL' && !b.tech.includes(bandTechFilter)) return false;
      if (bandDuplexFilter !== 'ALL' && b.duplex !== bandDuplexFilter) return false;
      if (!q) return true;
      return (
        b.id.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        `${b.dlLow}-${b.dlHigh}`.includes(q) ||
        (b.region?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [allBands, bandSearch, bandTechFilter, bandDuplexFilter]);

  const groupPairs = useMemo(() => {
    const pairs: [string, string][] = [];
    for (let i = 0; i < uniqueGroups.length; i++) {
      for (let j = i + 1; j < uniqueGroups.length; j++) {
        pairs.push([uniqueGroups[i], uniqueGroups[j]]);
      }
    }
    return pairs;
  }, [uniqueGroups]);

  return (
    <div className="space-y-6">
      {/* Carrier Grid Header & Controls */}
      <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Site Carriers ({carriers.filter((c) => c.enabled).length} active / {carriers.length} total)
            </h2>
            <RefChip
              topic="bandTable"
              customReferences={customReferences}
              onNavigateToReferences={onNavigateToReferences}
              label="Band Table Ref"
            />
            <RefChip
              topic="arfcn"
              customReferences={customReferences}
              onNavigateToReferences={onNavigateToReferences}
              label="ARFCN Ref"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Frequency vs ARFCN entry toggle */}
            <div className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setFreqInputMode('MHZ')}
                className={`px-2.5 py-1 rounded font-mono transition-colors cursor-pointer ${
                  freqInputMode === 'MHZ'
                    ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-400 font-semibold shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                MHz
              </button>
              <button
                type="button"
                onClick={() => setFreqInputMode('ARFCN')}
                className={`px-2.5 py-1 rounded font-mono transition-colors cursor-pointer ${
                  freqInputMode === 'ARFCN'
                    ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-400 font-semibold shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                ARFCN
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPowerHelp((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>Tx Power Guide</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCustomBandModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-cyan-500/50 rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Custom Band</span>
            </button>

            <button
              type="button"
              onClick={handleAddCarrier}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Carrier</span>
            </button>
          </div>
        </div>

        {/* Section 4.3 Power Help Box */}
        {showPowerHelp && (
          <div className="px-4 py-3 bg-cyan-500/5 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Tx Power Entry Reference (at PIM Generation Point)
              </p>
              <p>
                Enter the power present at the point where PIM is generated. Outdoor RRU + passive antenna: RRU output minus jumper loss (for example 43 to 46 dBm per carrier). Passive DAS: power at the POI / head-end combiner input (for example 30 to 43 dBm). Active DAS: remote unit output per band (for example 20 to 33 dBm). mMIMO AAU: total conducted power per carrier (for example 200 W = 53 dBm), PIM mainly external near-field.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPowerHelp(false)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Band regulation disclaimer */}
        <div className="px-4 py-2 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            Band edges per 3GPP TS 25.101 / TS 25.102 / TS 36.101 / TS 38.101-1 / TS 38.101-2 / TS 38.104 (all 3G UMTS, 4G LTE, and 5G NR FDD/TDD/SDL/SUL bands included). Verify for your regulator&apos;s local allocation.
          </span>
          <span className="font-mono text-slate-600 dark:text-slate-300">
            {allBands.length} bands loaded
          </span>
        </div>

        {/* Desktop Editable Grid */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-[#0A101E]">
                <th className="py-2.5 pl-3 pr-2 w-10">On</th>
                <th className="py-2.5 px-2 min-w-[115px]">Label</th>
                <th className="py-2.5 px-2 min-w-[78px]">Tech</th>
                <th className="py-2.5 px-2 min-w-[130px]">Band (3GPP)</th>
                <th className="py-2.5 px-2 min-w-[110px]">
                  {freqInputMode === 'MHZ' ? 'DL / Ch (MHz)' : 'EARFCN / NR-ARFCN'}
                </th>
                <th className="py-2.5 px-2 min-w-[92px]">BW (MHz)</th>
                <th className="py-2.5 px-2 min-w-[100px]">UL / RX Status</th>
                <th className="py-2.5 px-2 min-w-[78px]">Tx (dBm)</th>
                <th className="py-2.5 px-2 min-w-[76px]">Pwr (W)</th>
                <th className="py-2.5 px-2 min-w-[150px]">System Type</th>
                <th className="py-2.5 px-2 min-w-[105px]">Path Group</th>
                <th className="py-2.5 px-2 min-w-[70px]">Sector</th>
                <th className="py-2.5 px-2 min-w-[70px]">SCS (kHz)</th>
                <th className="py-2.5 px-2 text-center">Agg / Vic</th>
                <th className="py-2.5 pl-2 pr-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {carriers.map((c, idx) => {
                const band = findBandById(c.bandId, customBands);
                const errs = validateCarrier(c);
                const ulAuto = getCarrierUlCentre(c, band);
                const bwOptions =
                  band?.supportedBandwidths ?? getStandardBandwidthsForTech(c.tech, band?.fr);
                const isExpanded = expandedRowId === c.id;
                const groupColor = getGroupColor(c.pathGroup, uniqueGroups);
                const currentArfcn =
                  c.tech === 'NR'
                    ? mhzToNrArfcn(c.dlCentre)
                    : band?.earfcn
                      ? mhzToEarfcnDl(c.dlCentre, band)
                      : null;

                return (
                  <React.Fragment key={c.id}>
                    <tr
                      className={`transition-colors ${
                        !c.enabled
                          ? 'opacity-50 bg-slate-50/40 dark:bg-slate-900/30'
                          : errs.length > 0
                            ? 'bg-rose-500/5'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                      }`}
                    >
                      <td className="py-2 pl-3 pr-2">
                        <input
                          type="checkbox"
                          checked={c.enabled}
                          onChange={(e) => updateCarrier(c.id, { enabled: e.target.checked })}
                          className="accent-cyan-600 rounded cursor-pointer"
                          aria-label={`Enable ${c.label}`}
                        />
                      </td>

                      {/* Label + ID */}
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] text-slate-400 shrink-0">{c.id}</span>
                          <input
                            type="text"
                            value={c.label}
                            onChange={(e) => updateCarrier(c.id, { label: e.target.value })}
                            className="w-full min-w-[85px] bg-transparent border border-slate-200 dark:border-slate-700/80 rounded px-1.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                      </td>

                      {/* Tech */}
                      <td className="py-2 px-2">
                        <select
                          value={c.tech}
                          onChange={(e) => {
                            const nextTech = e.target.value as Tech;
                            const nextScs =
                              nextTech === 'LTE'
                                ? 15
                                : nextTech === 'NR'
                                  ? getDefaultScs('NR', band?.duplex ?? 'FDD', c.dlCentre)
                                  : undefined;
                            updateCarrier(c.id, { tech: nextTech, scsKHz: nextScs });
                          }}
                          className="w-full bg-white dark:bg-[#0A101E] border border-slate-200 dark:border-slate-700/80 rounded px-1.5 py-1 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                        >
                          <option value="LTE">LTE</option>
                          <option value="NR">NR</option>
                          <option value="UMTS">UMTS</option>
                          <option value="GSM">GSM</option>
                        </select>
                      </td>

                      {/* Band Picker trigger */}
                      <td className="py-2 px-2">
                        <button
                          type="button"
                          onClick={() => {
                            setBandPickerCarrierId(c.id);
                            setBandSearch('');
                            setBandTechFilter('ALL');
                            setBandDuplexFilter('ALL');
                          }}
                          className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0A101E] hover:border-cyan-500 text-left transition-colors cursor-pointer"
                        >
                          <span className="truncate font-mono text-slate-900 dark:text-slate-100">
                            {c.bandId}
                            {band && (
                              <span className="text-[10px] text-slate-400 ml-1">
                                {band.duplex}
                              </span>
                            )}
                          </span>
                          <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                        </button>
                      </td>

                      {/* DL Centre or ARFCN */}
                      <td className="py-2 px-2">
                        {freqInputMode === 'MHZ' ? (
                          <input
                            type="number"
                            step="0.1"
                            value={c.dlCentre}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              if (!Number.isFinite(val)) return;
                              const nextUl =
                                band?.duplex === 'FDD' && band.duplexSpacing !== undefined
                                  ? roundToHzMHz(val - band.duplexSpacing)
                                  : undefined;
                              updateCarrier(c.id, { dlCentre: val, ulCentre: nextUl });
                            }}
                            className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700/80 rounded px-1.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                          />
                        ) : (
                          <div>
                            <input
                              type="number"
                              step="1"
                              placeholder={c.tech === 'NR' ? 'NR-ARFCN' : 'EARFCN'}
                              defaultValue={currentArfcn ?? ''}
                              key={`${c.id}-${c.bandId}-${c.dlCentre}`}
                              onBlur={(e) => {
                                const n = parseInt(e.target.value, 10);
                                if (!Number.isFinite(n)) return;
                                const freq =
                                  c.tech === 'NR'
                                    ? nrArfcnToMHz(n)
                                    : band
                                      ? earfcnDlToMHz(n, band)
                                      : null;
                                if (freq !== null) {
                                  const nextUl =
                                    band?.duplex === 'FDD' && band.duplexSpacing !== undefined
                                      ? roundToHzMHz(freq - band.duplexSpacing)
                                      : undefined;
                                  updateCarrier(c.id, { dlCentre: freq, ulCentre: nextUl });
                                }
                              }}
                              className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700/80 rounded px-1.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                            />
                            <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                              {c.dlCentre.toFixed(2)} MHz
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Bandwidth */}
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1">
                          <select
                            value={bwOptions.includes(c.bandwidth) ? String(c.bandwidth) : 'CUSTOM'}
                            onChange={(e) => {
                              if (e.target.value === 'CUSTOM') return;
                              const bw = parseFloat(e.target.value);
                              updateCarrier(c.id, { bandwidth: bw, ulBandwidth: bw });
                            }}
                            className="w-full bg-white dark:bg-[#0A101E] border border-slate-200 dark:border-slate-700/80 rounded px-1.5 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                          >
                            {bwOptions.map((bw) => (
                              <option key={bw} value={bw}>
                                {bw}
                              </option>
                            ))}
                            {!bwOptions.includes(c.bandwidth) && (
                              <option value="CUSTOM">{c.bandwidth} (custom)</option>
                            )}
                          </select>
                        </div>
                      </td>

                      {/* UL Centre + Inline RX Impact Status */}
                      <td className="py-2 px-2">
                        {band?.duplex === 'TDD' ? (
                          <span className="font-mono text-[11px] text-slate-400">TDD same</span>
                        ) : band?.duplex === 'SDL' ? (
                          <span className="font-mono text-[11px] text-slate-400">SDL none</span>
                        ) : (
                          <input
                            type="number"
                            step="0.1"
                            value={ulAuto ?? ''}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              updateCarrier(c.id, {
                                ulCentre: Number.isFinite(val) ? val : undefined,
                              });
                            }}
                            className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700/80 rounded px-1.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                          />
                        )}
                        {c.enabled && c.isVictim && band?.duplex !== 'SDL' && (
                          <div className="mt-1">
                            {victimImpactByCarrierId?.[c.id] ? (
                              <span className="inline-block px-1.5 py-0.2 rounded bg-rose-500/15 border border-rose-500/40 text-rose-600 dark:text-rose-400 font-mono text-[9.5px] font-bold tabular-nums">
                                HIT {victimImpactByCarrierId[c.id].overlapPct.toFixed(0)}% (+
                                {victimImpactByCarrierId[c.id].desenseDb.toFixed(1)}dB)
                              </span>
                            ) : (
                              <span className="inline-block px-1.5 py-0.2 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-400 font-mono text-[9.5px] font-semibold">
                                RX SAFE
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Tx Power (dBm) */}
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.5"
                          value={c.txPowerDbm}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (Number.isFinite(val)) updateCarrier(c.id, { txPowerDbm: val });
                          }}
                          className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700/80 rounded px-1.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                        />
                        {effectivePowerByCarrierId?.[c.id] !== undefined &&
                          Math.abs(effectivePowerByCarrierId[c.id] - c.txPowerDbm) > 0.05 && (
                            <div className="text-[9.5px] font-mono font-semibold text-cyan-600 dark:text-cyan-400 mt-0.5 tabular-nums">
                              Eff: {effectivePowerByCarrierId[c.id].toFixed(1)}
                            </div>
                          )}
                      </td>

                      {/* Synchronized Power (Watts) */}
                      <td className="py-2 px-2">
                        {(() => {
                          const nomWatts = Math.pow(10, c.txPowerDbm / 10) / 1000;
                          const effDbm = effectivePowerByCarrierId?.[c.id];
                          const effWatts =
                            effDbm !== undefined ? Math.pow(10, effDbm / 10) / 1000 : null;
                          return (
                            <>
                              <input
                                type="number"
                                step="0.5"
                                min="0.01"
                                value={Number(nomWatts.toFixed(1))}
                                onChange={(e) => {
                                  const w = parseFloat(e.target.value);
                                  if (Number.isFinite(w) && w > 0) {
                                    const dbm = Math.round(10 * Math.log10(w * 1000) * 10) / 10;
                                    updateCarrier(c.id, { txPowerDbm: dbm });
                                  }
                                }}
                                aria-label={`Power in Watts for ${c.label}`}
                                className="w-full font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700/80 rounded px-1.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                              />
                              {effWatts !== null &&
                                effDbm !== undefined &&
                                Math.abs(effDbm - c.txPowerDbm) > 0.05 && (
                                  <div className="text-[9.5px] font-mono font-semibold text-cyan-600 dark:text-cyan-400 mt-0.5 tabular-nums">
                                    Eff: {effWatts >= 1 ? `${effWatts.toFixed(1)}W` : `${(effWatts * 1000).toFixed(0)}mW`}
                                  </div>
                                )}
                            </>
                          );
                        })()}
                      </td>

                      {/* System Type */}
                      <td className="py-2 px-2">
                        <select
                          value={c.systemType}
                          onChange={(e) => {
                            const st = e.target.value as SystemType;
                            updateCarrier(c.id, {
                              systemType: st,
                              noiseFigureDb: defaultNfBySystem[st] ?? DEFAULT_SETTINGS.defaultNfBySystem[st],
                            });
                          }}
                          className="w-full bg-white dark:bg-[#0A101E] border border-slate-200 dark:border-slate-700/80 rounded px-1.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                        >
                          {(Object.keys(SYSTEM_TYPE_LABELS) as SystemType[]).map((st) => (
                            <option key={st} value={st}>
                              {SYSTEM_TYPE_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Path Group */}
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-5 rounded-xs shrink-0"
                            style={{ backgroundColor: groupColor }}
                            title={`Path group: ${c.pathGroup}`}
                          />
                          <input
                            type="text"
                            value={c.pathGroup}
                            onChange={(e) => updateCarrier(c.id, { pathGroup: e.target.value })}
                            className="w-full min-w-[72px] bg-transparent border border-slate-200 dark:border-slate-700/80 rounded px-1.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                      </td>

                      {/* Sector */}
                      <td className="py-2 px-2">
                        <select
                          value={c.sector}
                          onChange={(e) => updateCarrier(c.id, { sector: e.target.value })}
                          className="w-full bg-white dark:bg-[#0A101E] border border-slate-200 dark:border-slate-700/80 rounded px-1.5 py-1 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                        >
                          {SECTORS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* SCS */}
                      <td className="py-2 px-2">
                        {c.tech === 'LTE' ? (
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">15 kHz</span>
                        ) : c.tech === 'NR' ? (
                          <select
                            value={c.scsKHz ?? getDefaultScs('NR', band?.duplex ?? 'TDD', c.dlCentre)}
                            onChange={(e) =>
                              updateCarrier(c.id, {
                                scsKHz: parseInt(e.target.value, 10) as 15 | 30 | 60 | 120,
                              })
                            }
                            className="w-full bg-white dark:bg-[#0A101E] border border-slate-200 dark:border-slate-700/80 rounded px-1.5 py-1 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                          >
                            {band?.fr === 'FR2' || c.dlCentre >= 24000 ? (
                              <>
                                <option value={60}>60</option>
                                <option value={120}>120</option>
                              </>
                            ) : (
                              <>
                                <option value={15}>15</option>
                                <option value={30}>30</option>
                                <option value={60}>60</option>
                              </>
                            )}
                          </select>
                        ) : (
                          <span className="font-mono text-[11px] text-slate-400">N/A</span>
                        )}
                      </td>

                      {/* Aggressor / Victim toggles */}
                      <td className="py-2 px-2 text-center">
                        <div className="inline-flex items-center gap-2">
                          <label className="inline-flex items-center gap-1 cursor-pointer" title="Aggressor (DL/TDD Tx)">
                            <input
                              type="checkbox"
                              checked={c.isAggressor}
                              disabled={band?.duplex === 'SUL'}
                              onChange={(e) => updateCarrier(c.id, { isAggressor: e.target.checked })}
                              className="accent-blue-500 cursor-pointer"
                            />
                            <span className="font-mono text-[10px] text-slate-500">Tx</span>
                          </label>
                          <label className="inline-flex items-center gap-1 cursor-pointer" title="Victim (UL/TDD Rx)">
                            <input
                              type="checkbox"
                              checked={c.isVictim}
                              disabled={band?.duplex === 'SDL'}
                              onChange={(e) => updateCarrier(c.id, { isVictim: e.target.checked })}
                              className="accent-emerald-500 cursor-pointer"
                            />
                            <span className="font-mono text-[10px] text-slate-500">Rx</span>
                          </label>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setExpandedRowId(isExpanded ? null : c.id)}
                            title="Advanced carrier parameters (NF, custom BW, PRB offset, PRACH/PUCCH)"
                            className={`p-1 rounded transition-colors cursor-pointer ${
                              isExpanded
                                ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400'
                                : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                            }`}
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMove(idx, -1)}
                            disabled={idx === 0}
                            title="Move up"
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMove(idx, 1)}
                            disabled={idx === carriers.length - 1}
                            title="Move down"
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(c)}
                            title="Duplicate carrier"
                            className="p-1 text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(c.id)}
                            title="Delete carrier"
                            className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Validation Errors Row */}
                    {errs.length > 0 && (
                      <tr className="bg-rose-500/5">
                        <td colSpan={15} className="px-4 py-1.5">
                          <div className="flex items-center gap-2 text-[11px] text-rose-600 dark:text-rose-400">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{errs.join(' ')}</span>
                          </div>
                        </td>
                      </tr>
                    )}

                    {/* Advanced Carrier Settings Drawer */}
                    {isExpanded && (
                      <tr className="bg-slate-50/90 dark:bg-[#090F1D]">
                        <td colSpan={15} className="px-4 py-3 border-t border-slate-200/70 dark:border-slate-800/70">
                          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
                            <div>
                              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                Victim NF (dB)
                              </label>
                              <input
                                type="number"
                                step="0.5"
                                value={c.noiseFigureDb ?? defaultNfBySystem[c.systemType] ?? 3}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value);
                                  if (Number.isFinite(val)) updateCarrier(c.id, { noiseFigureDb: val });
                                }}
                                className="w-full font-mono tabular-nums bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                Custom BW (MHz)
                              </label>
                              <input
                                type="number"
                                step="0.1"
                                value={c.bandwidth}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value);
                                  if (Number.isFinite(val) && val > 0) {
                                    updateCarrier(c.id, { bandwidth: val, ulBandwidth: val });
                                  }
                                }}
                                className="w-full font-mono tabular-nums bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                NRB Override (optional)
                              </label>
                              <input
                                type="number"
                                placeholder="Auto 3GPP"
                                value={c.nrbOverride ?? ''}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10);
                                  updateCarrier(c.id, {
                                    nrbOverride: Number.isFinite(val) && val > 0 ? val : undefined,
                                  });
                                }}
                                className="w-full font-mono tabular-nums bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                PRB Start Offset (MHz)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                placeholder="Centred"
                                value={c.prbStartOffsetMHz ?? ''}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value);
                                  updateCarrier(c.id, {
                                    prbStartOffsetMHz: Number.isFinite(val) ? val : undefined,
                                  });
                                }}
                                className="w-full font-mono tabular-nums bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                PRACH Offset (PRB #)
                              </label>
                              <input
                                type="number"
                                placeholder="Optional"
                                value={c.prachFrequencyOffset ?? ''}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10);
                                  updateCarrier(c.id, {
                                    prachFrequencyOffset: Number.isFinite(val) ? val : undefined,
                                  });
                                }}
                                className="w-full font-mono tabular-nums bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                PRACH Width (PRB)
                              </label>
                              <input
                                type="number"
                                min="1"
                                max="24"
                                value={c.prachPrbCount ?? (c.tech === 'LTE' ? 6 : 12)}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10);
                                  updateCarrier(c.id, { prachPrbCount: Number.isFinite(val) ? val : undefined });
                                }}
                                className="w-full font-mono tabular-nums bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1"
                              />
                            </div>

                            {c.tech === 'GSM' && (
                              <div className="col-span-2">
                                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                  GSM ARFCN list (comma separated)
                                </label>
                                <input
                                  type="text"
                                  key={`gsm-${c.id}-${(c.gsmChannels ?? []).join(',')}`}
                                  defaultValue={(c.gsmChannels ?? []).join(', ')}
                                  placeholder="e.g. 975, 1000, 10, 60"
                                  title="UL channels are derived per TS 45.005 for the carrier's band. Hits list which ARFCNs are affected."
                                  onBlur={(e) => {
                                    const list = e.target.value
                                      .split(/[\s,;]+/)
                                      .map((t) => parseInt(t, 10))
                                      .filter((n) => Number.isInteger(n) && n >= 0);
                                    updateCarrier(c.id, {
                                      gsmChannels: list.length ? Array.from(new Set(list)) : undefined,
                                    });
                                  }}
                                  className="w-full font-mono tabular-nums bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1"
                                />
                              </div>
                            )}

                            {c.tech === 'NR' && (
                              <div>
                                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                  UL BWP Start (PRB)
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="0"
                                  value={c.bwpStartPrb ?? ''}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value, 10);
                                    updateCarrier(c.id, { bwpStartPrb: Number.isFinite(val) ? val : undefined });
                                  }}
                                  className="w-full font-mono tabular-nums bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1"
                                />
                              </div>
                            )}

                            {band?.duplex === 'TDD' ? (
                              <div>
                                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                  TDD DL Ratio (0-1)
                                </label>
                                <input
                                  type="number"
                                  step="0.05"
                                  min="0.1"
                                  max="0.95"
                                  value={c.tddDlRatio ?? 0.75}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value);
                                    if (Number.isFinite(val)) updateCarrier(c.id, { tddDlRatio: val });
                                  }}
                                  className="w-full font-mono tabular-nums bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1"
                                />
                              </div>
                            ) : (
                              <div>
                                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                  PUCCH Edge PRBs
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  max="20"
                                  value={c.pucchEdgePrbs ?? (c.tech === 'LTE' ? 2 : 4)}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value, 10);
                                    if (Number.isFinite(val)) updateCarrier(c.id, { pucchEdgePrbs: val });
                                  }}
                                  className="w-full font-mono tabular-nums bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1"
                                />
                              </div>
                            )}
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>
                              {band
                                ? `Band ${band.id} (${band.name}): DL ${band.dlLow}-${band.dlHigh} MHz${
                                    band.ulLow !== undefined ? ` / UL ${band.ulLow}-${band.ulHigh} MHz` : ''
                                  } / Duplex ${band.duplex}${
                                    band.duplexSpacing !== undefined ? ` (${band.duplexSpacing} MHz)` : ''
                                  }`
                                : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => setExpandedRowId(null)}
                              className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                            >
                              <ChevronUp className="w-3 h-3" /> Close
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom 2-column strip: Optional / Custom Victims + Path Relations Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Optional & Custom Victims */}
        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Optional &amp; Custom Victim Bands
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {customVictims.filter((v) => v.enabled).length} active
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {customVictims.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A101E]"
              >
                <label className="flex items-center gap-2 cursor-pointer min-w-0">
                  <input
                    type="checkbox"
                    checked={v.enabled}
                    onChange={(e) =>
                      onChangeCustomVictims(
                        customVictims.map((item) =>
                          item.id === v.id ? { ...item, enabled: e.target.checked } : item
                        )
                      )
                    }
                    className="accent-emerald-500 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {v.name}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {v.low}-{v.high} MHz
                    </div>
                  </div>
                </label>
                <div className="flex items-center gap-1 shrink-0 text-[10px] text-slate-500 dark:text-slate-400">
                  <span title="Receiver noise figure (blank = settings default)">NF</span>
                  <input
                    type="number"
                    step="0.5"
                    placeholder="def"
                    value={v.nfDb ?? ''}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      onChangeCustomVictims(
                        customVictims.map((item) =>
                          item.id === v.id ? { ...item, nfDb: Number.isFinite(val) ? val : undefined } : item
                        )
                      );
                    }}
                    className="w-12 font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-1 py-0.5"
                  />
                  <span title="Isolation from site transmitters (blank = settings default)">Iso</span>
                  <input
                    type="number"
                    step="1"
                    placeholder="def"
                    value={v.isolationDb ?? ''}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      onChangeCustomVictims(
                        customVictims.map((item) =>
                          item.id === v.id
                            ? { ...item, isolationDb: Number.isFinite(val) ? val : undefined }
                            : item
                        )
                      );
                    }}
                    className="w-12 font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-1 py-0.5"
                  />
                </div>
                {!v.isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => onChangeCustomVictims(customVictims.filter((x) => x.id !== v.id))}
                    className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                    title="Remove custom victim"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleAddCustomVictim} className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
              Add custom victim band (microwave IF, public safety, telemetry, etc.)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <input
                type="text"
                placeholder="Name"
                value={newVictimName}
                onChange={(e) => setNewVictimName(e.target.value)}
                className="col-span-2 bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2 py-1.5 text-xs focus:outline-none focus:border-cyan-500"
              />
              <input
                type="number"
                step="0.1"
                placeholder="Low MHz"
                value={newVictimLow}
                onChange={(e) => setNewVictimLow(e.target.value)}
                className="font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2 py-1.5 text-xs focus:outline-none focus:border-cyan-500"
              />
              <input
                type="number"
                step="0.1"
                placeholder="High MHz"
                value={newVictimHigh}
                onChange={(e) => setNewVictimHigh(e.target.value)}
                className="font-mono tabular-nums bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2 py-1.5 text-xs focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-cyan-600 text-white rounded hover:bg-slate-800 dark:hover:bg-cyan-500 cursor-pointer whitespace-nowrap"
              >
                Add Victim
              </button>
            </div>
          </form>
        </div>

        {/* Path Relations Matrix (Section 5.4) */}
        <div className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              RF Path Group Relations Matrix
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Overrides automatic isolation
            </span>
          </div>

          {groupPairs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              All carriers currently share a single RF path group ({uniqueGroups[0] || 'None'}). Assign distinct path group names to model multi-port or separate-antenna isolation.
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {groupPairs.map(([gA, gB]) => {
                const key = makePathPairKey(gA, gB);
                const val = pathRelations[key] ?? 'AUTO';
                return (
                  <div
                    key={key}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A101E]"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: getGroupColor(gA, uniqueGroups) }}
                      />
                      <span>{gA}</span>
                      <span className="text-slate-400">&harr;</span>
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: getGroupColor(gB, uniqueGroups) }}
                      />
                      <span>{gB}</span>
                    </div>
                    <select
                      value={val}
                      onChange={(e) => onChangePathRelation(key, e.target.value as PathRelationType)}
                      className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                    >
                      {PATH_REL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Searchable 3G/4G/5G Band Picker Modal */}
      {bandPickerCarrierId && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0D1424] border border-slate-300 dark:border-slate-700 rounded-lg w-full max-w-3xl max-h-[82vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Select 3GPP Frequency Band (3G UMTS / 4G LTE / 5G NR)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Includes FDD, TDD, SDL, and SUL bands with channel bandwidths per 3GPP TS 25.101, 36.101, and 38.101.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBandPickerCarrierId(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={bandSearch}
                  onChange={(e) => setBandSearch(e.target.value)}
                  placeholder="Search band ID (B3, n78, TD-E), name, or MHz..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-[#090F1D] border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex items-center gap-1 text-xs">
                {(['ALL', 'UMTS', 'LTE', 'NR', 'GSM'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setBandTechFilter(t)}
                    className={`px-2 py-1 rounded font-mono cursor-pointer transition-colors ${
                      bandTechFilter === t
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 text-xs">
                {(['ALL', 'FDD', 'TDD', 'SDL', 'SUL'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setBandDuplexFilter(d)}
                    className={`px-2 py-1 rounded font-mono cursor-pointer transition-colors ${
                      bandDuplexFilter === d
                        ? 'bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-50 dark:bg-[#0A101E] border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Band</th>
                    <th className="py-2 px-2">Name</th>
                    <th className="py-2 px-2">Mode</th>
                    <th className="py-2 px-2">UL (MHz)</th>
                    <th className="py-2 px-2">DL / TDD (MHz)</th>
                    <th className="py-2 px-2">Bandwidths (MHz)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredPickerBands.map((b) => (
                    <tr
                      key={b.id}
                      onClick={() => handleBandSelect(bandPickerCarrierId, b)}
                      className="hover:bg-cyan-500/10 cursor-pointer transition-colors"
                    >
                      <td className="py-2 px-3 font-mono font-semibold text-cyan-700 dark:text-cyan-400 whitespace-nowrap">
                        {b.id}
                      </td>
                      <td className="py-2 px-2 text-slate-800 dark:text-slate-200">
                        <div>{b.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {b.tech.join(' / ')} {b.region ? `· ${b.region}` : ''}
                        </div>
                      </td>
                      <td className="py-2 px-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {b.duplex}
                        {b.duplexSpacing !== undefined && b.duplexSpacing < 0 ? ' (rev)' : ''}
                      </td>
                      <td className="py-2 px-2 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {b.ulLow !== undefined && b.ulHigh !== undefined
                          ? `${b.ulLow}-${b.ulHigh}`
                          : b.duplex === 'TDD'
                            ? 'Same'
                            : 'None'}
                      </td>
                      <td className="py-2 px-2 font-mono tabular-nums text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        {b.dlLow}-{b.dlHigh}
                      </td>
                      <td className="py-2 px-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {b.supportedBandwidths ? b.supportedBandwidths.join(', ') : 'Standard'}
                      </td>
                    </tr>
                  ))}
                  {filteredPickerBands.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No matching 3GPP bands. Try clearing filters or add a Custom Band.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Custom Band Modal */}
      {showCustomBandModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCustomBand}
            className="bg-white dark:bg-[#0D1424] border border-slate-300 dark:border-slate-700 rounded-lg w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Add Custom Frequency Band
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomBandModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Band ID</label>
                <input
                  required
                  value={cbId}
                  onChange={(e) => setCbId(e.target.value)}
                  placeholder="e.g. n78-local"
                  className="w-full font-mono bg-transparent border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Common Name</label>
                <input
                  value={cbName}
                  onChange={(e) => setCbName(e.target.value)}
                  placeholder="e.g. Local 3.5 GHz"
                  className="w-full bg-transparent border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Technology</label>
                <select
                  value={cbTech}
                  onChange={(e) => setCbTech(e.target.value as Tech)}
                  className="w-full bg-white dark:bg-[#0A101E] border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5"
                >
                  <option value="NR">5G NR</option>
                  <option value="LTE">4G LTE</option>
                  <option value="UMTS">3G UMTS</option>
                  <option value="GSM">GSM</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Duplex Mode</label>
                <select
                  value={cbDuplex}
                  onChange={(e) => setCbDuplex(e.target.value as Duplex)}
                  className="w-full bg-white dark:bg-[#0A101E] border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5"
                >
                  <option value="FDD">FDD</option>
                  <option value="TDD">TDD</option>
                  <option value="SDL">SDL</option>
                  <option value="SUL">SUL</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">DL / TDD Low (MHz)</label>
                <input
                  required
                  type="number"
                  step="0.1"
                  value={cbDlLow}
                  onChange={(e) => setCbDlLow(e.target.value)}
                  className="w-full font-mono bg-transparent border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">DL / TDD High (MHz)</label>
                <input
                  required
                  type="number"
                  step="0.1"
                  value={cbDlHigh}
                  onChange={(e) => setCbDlHigh(e.target.value)}
                  className="w-full font-mono bg-transparent border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5"
                />
              </div>
              {cbDuplex === 'FDD' && (
                <>
                  <div>
                    <label className="block text-slate-500 mb-1">UL Low (MHz)</label>
                    <input
                      required
                      type="number"
                      step="0.1"
                      value={cbUlLow}
                      onChange={(e) => setCbUlLow(e.target.value)}
                      className="w-full font-mono bg-transparent border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">UL High (MHz)</label>
                    <input
                      required
                      type="number"
                      step="0.1"
                      value={cbUlHigh}
                      onChange={(e) => setCbUlHigh(e.target.value)}
                      className="w-full font-mono bg-transparent border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5"
                    />
                  </div>
                </>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCustomBandModal(false)}
                className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold bg-cyan-600 text-white rounded hover:bg-cyan-500 cursor-pointer"
              >
                Save Band
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
