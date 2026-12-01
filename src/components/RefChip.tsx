import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Info, X } from 'lucide-react';
import { BUILT_IN_REFERENCES, REF_MAPPING } from '../data/references';
import { CustomReference, ReferenceItem } from '../data/types';

interface RefChipProps {
  topic?: keyof typeof REF_MAPPING;
  refIds?: string[];
  customReferences?: CustomReference[];
  onNavigateToReferences?: (refId?: string) => void;
  label?: string;
}

export const RefChip: React.FC<RefChipProps> = ({
  topic,
  refIds,
  customReferences = [],
  onNavigateToReferences,
  label = 'Ref',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const ids = refIds ?? (topic ? REF_MAPPING[topic] ?? [] : []);
  const allRefs: ReferenceItem[] = [
    ...BUILT_IN_REFERENCES,
    ...customReferences.map((cr) => ({
      ...cr,
      category: 'Custom Site References' as const,
    })),
  ];

  const matched = ids
    .map((id) => allRefs.find((r) => r.id === id))
    .filter((r): r is ReferenceItem => Boolean(r));

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  if (matched.length === 0) return null;

  return (
    <div ref={containerRef} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        title={`View standards references (${ids.join(', ')})`}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-mono text-cyan-700 dark:text-cyan-400 hover:bg-cyan-500/10 rounded border border-cyan-600/30 dark:border-cyan-500/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Info className="w-3 h-3 shrink-0" />
        <span>{label}</span>
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute left-0 top-full mt-1.5 z-50 w-80 sm:w-96 p-3 rounded-lg bg-white dark:bg-[#0E1626] border border-slate-300 dark:border-slate-700 shadow-xl text-left"
        >
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Engineering References ({matched.length})
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Close reference popover"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {matched.map((ref) => (
              <div
                key={ref.id}
                className="text-xs pb-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800/80"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-400">
                    {ref.id} / {ref.docNumber}
                  </span>
                  {ref.url && (
                    <a
                      href={ref.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-[11px] text-slate-500 hover:text-cyan-500"
                    >
                      Link <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
                <p className="text-slate-800 dark:text-slate-200 mt-0.5 leading-snug">{ref.title}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Used for: {ref.usedFor}
                </p>
              </div>
            ))}
          </div>
          {onNavigateToReferences && (
            <div className="pt-2 mt-1 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigateToReferences(matched[0]?.id);
                }}
                className="text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
              >
                Open full References directory
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
