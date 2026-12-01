import React, { useMemo, useState } from 'react';
import { ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import { BUILT_IN_REFERENCES } from '../data/references';
import { CustomReference, ReferenceItem } from '../data/types';

interface ReferencesPageProps {
  customReferences: CustomReference[];
  highlightRefId?: string | null;
  onChangeCustomReferences: (refs: CustomReference[]) => void;
}

const CATEGORIES: ReferenceItem['category'][] = [
  '3GPP Specifications',
  'ITU-R Recommendations & Reports',
  'IEC & Regional Standards',
  'Vendor White Papers & Application Notes',
  'Academic & Industry Research',
  'Custom Site References',
];

export const ReferencesPage: React.FC<ReferencesPageProps> = ({
  customReferences,
  highlightRefId,
  onChangeCustomReferences,
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  const [docNumber, setDocNumber] = useState('');
  const [title, setTitle] = useState('');
  const [publisher, setPublisher] = useState('');
  const [url, setUrl] = useState('');
  const [usedFor, setUsedFor] = useState('');

  const allRefs: ReferenceItem[] = useMemo(
    () => [
      ...BUILT_IN_REFERENCES,
      ...customReferences.map((cr) => ({
        ...cr,
        category: 'Custom Site References' as const,
      })),
    ],
    [customReferences]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRefs.filter((r) => {
      if (selectedCategory !== 'ALL' && r.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.docNumber.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.publisher.toLowerCase().includes(q) ||
        r.usedFor.toLowerCase().includes(q)
      );
    });
  }, [allRefs, query, selectedCategory]);

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !docNumber.trim()) return;
    const nextIdx = customReferences.length + 1;
    const item: CustomReference = {
      id: `RC-${String(nextIdx).padStart(2, '0')}`,
      category: 'Custom Site References',
      docNumber: docNumber.trim(),
      title: title.trim(),
      publisher: publisher.trim() || 'Operator / Vendor Internal',
      url: url.trim() || undefined,
      usedFor: usedFor.trim() || 'Site-specific equipment datasheet or PIM report',
    };
    onChangeCustomReferences([...customReferences, item]);
    setDocNumber('');
    setTitle('');
    setPublisher('');
    setUrl('');
    setUsedFor('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Standards, ITU-R, IEC, Vendor &amp; Academic References
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Always use the latest release / version of each standard. Clause numbers change between releases.
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ID, TS 38.104, IEC 62037, PRB..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedCategory('ALL')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            selectedCategory === 'ALL'
              ? 'bg-cyan-600 text-white'
              : 'bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-cyan-500/50'
          }`}
        >
          All ({allRefs.length})
        </button>
        {CATEGORIES.map((cat) => {
          const count = allRefs.filter((r) => r.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-cyan-600 text-white'
                  : 'bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-cyan-500/50'
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {/* Grouped Reference Tables */}
      {CATEGORIES.map((cat) => {
        const items = filtered.filter((r) => r.category === cat);
        if (items.length === 0) return null;
        return (
          <div
            key={cat}
            className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#0A101E] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">{cat}</h3>
              <span className="text-[11px] font-mono text-slate-400">{items.length} entries</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <th className="py-2 px-3 w-24">ID</th>
                    <th className="py-2 px-3 w-44">Document</th>
                    <th className="py-2 px-3">Title &amp; Publisher</th>
                    <th className="py-2 px-3">Used For</th>
                    <th className="py-2 px-3 w-20 text-right">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {items.map((r) => (
                    <tr
                      key={r.id}
                      className={
                        highlightRefId === r.id
                          ? 'bg-cyan-500/10'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                      }
                    >
                      <td className="py-2.5 px-3 font-mono font-semibold text-cyan-700 dark:text-cyan-400 whitespace-nowrap">
                        {r.id}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-200">
                        {r.docNumber}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{r.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{r.publisher}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{r.usedFor}</td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {r.url && (
                            <a
                              href={r.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-400 hover:underline"
                            >
                              Open <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {r.category === 'Custom Site References' && (
                            <button
                              type="button"
                              onClick={() =>
                                onChangeCustomReferences(customReferences.filter((c) => c.id !== r.id))
                              }
                              className="text-slate-400 hover:text-rose-500 cursor-pointer"
                              title="Delete custom reference"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}

      {/* Add Custom Site Reference Form */}
      <form
        onSubmit={handleAddCustom}
        className="bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
      >
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Attach Custom Reference to Current Site
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Record operator guidelines, vendor antenna datasheets, or site IEC 62037 PIM sweep test reports. These appear in the exported PDF report.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <input
            required
            placeholder="Doc Number (e.g. ANT-DS-42)"
            value={docNumber}
            onChange={(e) => setDocNumber(e.target.value)}
            className="font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
          />
          <input
            required
            placeholder="Document Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
          />
          <input
            placeholder="Publisher / Vendor"
            value={publisher}
            onChange={(e) => setPublisher(e.target.value)}
            className="bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
          />
          <input
            placeholder="Used For (e.g. Port isolation spec)"
            value={usedFor}
            onChange={(e) => setUsedFor(e.target.value)}
            className="bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
          />
          <div className="flex gap-2">
            <input
              placeholder="URL (optional)"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="flex-1 min-w-0 bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-cyan-600 hover:bg-cyan-500 rounded cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
