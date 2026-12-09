import { Aperture, FolderPlus, Layers, ShieldCheck, Trash2 } from 'lucide-react';

export type AppViewMode = 'triage' | 'review';

interface HeaderProps {
  hasPhotos: boolean;
  viewMode: AppViewMode;
  onChangeView: (mode: AppViewMode) => void;
  onOpenFilePicker: () => void;
  onClearAll: () => void;
  deletedCount: number;
  keptCount: number;
}

export function Header({
  hasPhotos,
  viewMode,
  onChangeView,
  onOpenFilePicker,
  onClearAll,
  deletedCount,
  keptCount,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#090A0D]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#171A21] text-[#F59E0B]">
            <Aperture className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-white">
                SnapSweep
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                <ShieldCheck className="h-3 w-3 shrink-0" />
                本機離線 · 零上傳
              </span>
            </div>
            <p className="truncate text-xs text-zinc-400">
              iPhone 相片極速整理與斷捨離
            </p>
          </div>
        </div>

        {hasPhotos && (
          <div className="flex flex-wrap items-center gap-2">
            <nav
              aria-label="檢視模式切換"
              className="flex items-center rounded-xl border border-white/[0.08] bg-[#111318] p-1"
            >
              <button
                type="button"
                id="nav-triage-btn"
                onClick={() => onChangeView('triage')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'triage'
                    ? 'bg-[#F59E0B] text-zinc-950'
                    : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                執相模式
              </button>
              <button
                type="button"
                id="nav-review-btn"
                onClick={() => onChangeView('review')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'review'
                    ? 'bg-[#F59E0B] text-zinc-950'
                    : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                檢視及匯出
                {(deletedCount > 0 || keptCount > 0) && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                      viewMode === 'review'
                        ? 'bg-zinc-950/20 text-zinc-950'
                        : 'bg-white/10 text-zinc-200'
                    }`}
                  >
                    {keptCount + deletedCount}
                  </span>
                )}
              </button>
            </nav>

            <button
              type="button"
              id="header-add-photos-btn"
              onClick={onOpenFilePicker}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.09] bg-[#171A21] px-2.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-[#1E222B]"
              title="加入更多相片"
            >
              <FolderPlus className="h-3.5 w-3.5 text-[#F59E0B]" />
              <span className="hidden sm:inline">加入相片</span>
            </button>

            <button
              type="button"
              id="header-clear-btn"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#111318] px-2.5 py-2 text-xs font-medium text-zinc-400 transition-colors hover:border-rose-500/30 hover:text-rose-300"
              title="清空全部相片並釋放記憶體"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">清空</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
