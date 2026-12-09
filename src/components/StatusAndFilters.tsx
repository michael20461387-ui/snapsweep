import { Loader2 } from 'lucide-react';
import {
  FILTER_TABS,
  photoMatchesFilter,
  type FilterTab,
  type PhotoItem,
  type ScanProgress,
} from '../types';
import { formatSizeMB } from '../utils/imageAnalysis';

interface StatusAndFiltersProps {
  photos: PhotoItem[];
  activeFilter: FilterTab;
  onSelectFilter: (tab: FilterTab) => void;
  scanProgress: ScanProgress;
  showFilterTabs?: boolean;
}

export function StatusAndFilters({
  photos,
  activeFilter,
  onSelectFilter,
  scanProgress,
  showFilterTabs = true,
}: StatusAndFiltersProps) {
  const totalCount = photos.length;
  const sortedCount = photos.filter((p) => p.status !== 'unsorted').length;
  const progressPct = totalCount > 0 ? Math.round((sortedCount / totalCount) * 100) : 0;

  const freedBytes = photos
    .filter((p) => p.status === 'delete')
    .reduce((sum, p) => sum + p.sizeBytes, 0);

  const tabStats = FILTER_TABS.map((tab) => {
    const matching = photos.filter((p) => photoMatchesFilter(p, tab.id));
    const unsortedMatching = matching.filter((p) => p.status === 'unsorted').length;
    return {
      ...tab,
      total: matching.length,
      unsorted: unsortedMatching,
    };
  });

  const scanPct =
    scanProgress.total > 0
      ? Math.round((scanProgress.completed / scanProgress.total) * 100)
      : 0;

  return (
    <section className="mx-auto w-full max-w-4xl px-4 pt-3">
      {/* Live Progress & Space Saved Strip */}
      <div className="darkroom-surface rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-zinc-400">進度</span>
            <span
              id="progress-counter"
              className="font-mono text-sm font-semibold tabular-nums text-white"
            >
              {sortedCount}/{totalCount}
            </span>
            <span className="text-zinc-500 tabular-nums">({progressPct}%)</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-zinc-400">預計釋放空間</span>
            <span
              id="freed-space-counter"
              className="font-mono text-sm font-semibold tabular-nums text-rose-400"
            >
              {formatSizeMB(freedBytes, 1)} MB
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className="h-full rounded-full bg-[#F59E0B] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Non-blocking Async Chunk Scan Progress */}
        {scanProgress.isScanning && (
          <div
            id="scan-progress-banner"
            className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
          >
            <div className="flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F59E0B]" />
              <span>
                智能分析中（每 5 張分塊掃描，唔會窒機）
              </span>
            </div>
            <span className="font-mono font-semibold tabular-nums">
              {scanProgress.completed}/{scanProgress.total} ({scanPct}%)
            </span>
          </div>
        )}
      </div>

      {/* Top Filter Tabs */}
      {showFilterTabs && (
        <div
          role="tablist"
          aria-label="智能相片篩選分頁"
          className="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto pb-1"
        >
          {tabStats.map((tab) => {
            const isActive = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`filter-tab-${tab.id}`}
                aria-selected={isActive}
                onClick={() => onSelectFilter(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-amber-200'
                    : 'border-white/[0.08] bg-[#111318] text-zinc-300 hover:border-white/20 hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                    isActive
                      ? 'bg-[#F59E0B]/25 text-amber-100'
                      : 'bg-white/[0.06] text-zinc-400'
                  }`}
                >
                  {tab.unsorted}/{tab.total}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
