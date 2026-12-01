import React from 'react';
import { Severity } from '../data/types';

export const SEVERITY_META: Record<
  Severity,
  { symbol: string; label: string; textClass: string; hex: string }
> = {
  CRITICAL: {
    symbol: '✖',
    label: 'CRITICAL',
    textClass: 'text-rose-600 dark:text-rose-400',
    hex: '#ef4444',
  },
  HIGH: {
    symbol: '▲',
    label: 'HIGH',
    textClass: 'text-orange-600 dark:text-orange-400',
    hex: '#f97316',
  },
  MEDIUM: {
    symbol: '◆',
    label: 'MEDIUM',
    textClass: 'text-amber-600 dark:text-amber-400',
    hex: '#eab308',
  },
  LOW: {
    symbol: '●',
    label: 'LOW',
    textClass: 'text-sky-600 dark:text-sky-400',
    hex: '#38bdf8',
  },
  NEAR_MISS: {
    symbol: '○',
    label: 'NEAR MISS',
    textClass: 'text-slate-500 dark:text-slate-400',
    hex: '#94a3b8',
  },
  INFO: {
    symbol: 'i',
    label: 'INFO',
    textClass: 'text-slate-500 dark:text-slate-400',
    hex: '#64748b',
  },
};

export const SeverityLabel: React.FC<{ severity: Severity; className?: string }> = ({
  severity,
  className = '',
}) => {
  const meta = SEVERITY_META[severity];
  return (
    <span
      className={`inline-flex items-center gap-1 font-mono text-xs font-semibold tracking-tight whitespace-nowrap ${meta.textClass} ${className}`}
    >
      <span aria-hidden="true">{meta.symbol}</span>
      <span>{meta.label}</span>
    </span>
  );
};
