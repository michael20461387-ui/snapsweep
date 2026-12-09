import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowRight,
  Check,
  FileImage,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  TAG_LABELS,
  type FilterTab,
  type PhotoItem,
  type TriageTag,
} from '../types';
import { formatSizeMB } from '../utils/imageAnalysis';

interface SwipeDeckProps {
  currentPhoto: PhotoItem | null;
  nextPhoto: PhotoItem | null;
  activeFilter: FilterTab;
  totalPhotosCount: number;
  totalUnsortedCount: number;
  categories: string[];
  canUndo: boolean;
  onDeletePhoto: (id: string) => void;
  onKeepPhoto: (id: string, category?: string) => void;
  onUndo: () => void;
  onAddCategory: (name: string) => string | null;
  onMarkDecodeError: (id: string) => void;
  onResetFilterToAll: () => void;
  onGoToReview: () => void;
}

const SWIPE_THRESHOLD_PX = 85;

function getTagBadgeStyle(tag: TriageTag): string {
  switch (tag) {
    case 'similar':
      return 'border-sky-500/35 bg-sky-500/15 text-sky-200';
    case 'blurry':
      return 'border-amber-500/35 bg-amber-500/15 text-amber-200';
    case 'screenshot':
      return 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200';
    case 'large':
      return 'border-rose-500/35 bg-rose-500/15 text-rose-200';
  }
}

interface ExitingGhost {
  id: string;
  objectUrl: string;
  name: string;
  decodeError: boolean;
  direction: 'left' | 'right';
  label: string;
}

export function SwipeDeck({
  currentPhoto,
  nextPhoto,
  activeFilter,
  totalPhotosCount,
  totalUnsortedCount,
  categories,
  canUndo,
  onDeletePhoto,
  onKeepPhoto,
  onUndo,
  onAddCategory,
  onMarkDecodeError,
  onResetFilterToAll,
  onGoToReview,
}: SwipeDeckProps) {
  const [dragState, setDragState] = useState<{
    photoId: string | null;
    x: number;
    y: number;
    dragging: boolean;
  }>({
    photoId: null,
    x: 0,
    y: 0,
    dragging: false,
  });
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [exitingGhost, setExitingGhost] = useState<ExitingGhost | null>(null);

  const dragStartRef = useRef<{
    pointerId: number;
    photoId: string;
    startX: number;
    startY: number;
  } | null>(null);
  const ghostTimerRef = useRef<number | null>(null);

  const dragOffset =
    currentPhoto && dragState.photoId === currentPhoto.id
      ? { x: dragState.x, y: dragState.y }
      : { x: 0, y: 0 };
  const isDragging =
    Boolean(currentPhoto) &&
    dragState.photoId === currentPhoto?.id &&
    dragState.dragging;

  useEffect(() => {
    return () => {
      if (ghostTimerRef.current !== null) {
        window.clearTimeout(ghostTimerRef.current);
      }
    };
  }, []);

  const spawnGhostAndCommit = (
    photo: PhotoItem,
    direction: 'left' | 'right',
    label: string,
    commitFn: () => void
  ) => {
    if (ghostTimerRef.current !== null) {
      window.clearTimeout(ghostTimerRef.current);
    }
    setExitingGhost({
      id: `${photo.id}-${Date.now()}`,
      objectUrl: photo.objectUrl,
      name: photo.name,
      decodeError: photo.decodeError,
      direction,
      label,
    });
    commitFn();

    ghostTimerRef.current = window.setTimeout(() => {
      setExitingGhost(null);
      ghostTimerRef.current = null;
    }, 220);
  };

  const handleDeleteCurrent = () => {
    if (!currentPhoto) return;
    spawnGhostAndCommit(currentPhoto, 'left', '刪除', () => {
      onDeletePhoto(currentPhoto.id);
    });
  };

  const handleKeepCurrent = (category?: string) => {
    if (!currentPhoto) return;
    spawnGhostAndCommit(currentPhoto, 'right', category || '保留', () => {
      onKeepPhoto(currentPhoto.id, category);
    });
  };

  // Desktop keyboard shortcuts: Left = Delete, Right = Keep, Z = Undo, 1-5 = Quick Category
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'ArrowLeft') {
        if (!currentPhoto) return;
        e.preventDefault();
        handleDeleteCurrent();
      } else if (e.key === 'ArrowRight') {
        if (!currentPhoto) return;
        e.preventDefault();
        handleKeepCurrent();
      } else if (e.key === 'z' || e.key === 'Z') {
        if (!canUndo) return;
        e.preventDefault();
        onUndo();
      } else if (e.key >= '1' && e.key <= '5') {
        const idx = Number(e.key) - 1;
        const cat = categories[idx];
        if (!currentPhoto || !cat) return;
        e.preventDefault();
        handleKeepCurrent(cat);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!currentPhoto) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      pointerId: e.pointerId,
      photoId: currentPhoto.id,
      startX: e.clientX,
      startY: e.clientY,
    };
    setDragState({
      photoId: currentPhoto.id,
      x: 0,
      y: 0,
      dragging: true,
    });
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (
      !dragStartRef.current ||
      dragStartRef.current.pointerId !== e.pointerId ||
      dragStartRef.current.photoId !== currentPhoto?.id
    ) {
      return;
    }
    const dx = e.clientX - dragStartRef.current.startX;
    const dy = (e.clientY - dragStartRef.current.startY) * 0.25;
    setDragState({
      photoId: dragStartRef.current.photoId,
      x: dx,
      y: dy,
      dragging: true,
    });
  };

  const finishPointerDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || dragStartRef.current.pointerId !== e.pointerId) {
      return;
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const dx = e.clientX - dragStartRef.current.startX;
    dragStartRef.current = null;
    setDragState({ photoId: null, x: 0, y: 0, dragging: false });

    if (dx <= -SWIPE_THRESHOLD_PX) {
      handleDeleteCurrent();
    } else if (dx >= SWIPE_THRESHOLD_PX) {
      handleKeepCurrent();
    }
  };

  const handleAddCategorySubmit = (e: FormEvent) => {
    e.preventDefault();
    const added = onAddCategory(newCategoryInput);
    if (added) {
      setNewCategoryInput('');
      setShowAddCategory(false);
      if (currentPhoto) {
        handleKeepCurrent(added);
      }
    }
  };

  if (!currentPhoto) {
    const hasOtherUnsorted = totalUnsortedCount > 0 && activeFilter !== 'all';
    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-8">
        <div className="darkroom-card rounded-2xl p-6 text-center sm:p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            <Sparkles className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-semibold text-white">
            {hasOtherUnsorted
              ? '此篩選分類已全部整理完畢！'
              : totalPhotosCount > 0
                ? '全部相片已整理完成！'
                : '尚未匯入相片'}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            {hasOtherUnsorted
              ? `其他分類仲有 ${totalUnsortedCount} 張相片未處理，你可以切換返「全部」繼續執相，或者立即檢視及匯出結果。`
              : '你可以切換到「檢視及匯出」頁面，還原誤刪相片、複製待刪除檔名清單或下載分類相片。'}
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            {hasOtherUnsorted && (
              <button
                type="button"
                id="back-to-all-filter-btn"
                onClick={onResetFilterToAll}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#111318] px-4 py-2.5 text-xs font-medium text-zinc-100 transition-colors hover:border-white/25"
              >
                返回「全部」繼續整理
              </button>
            )}
            <button
              type="button"
              id="empty-go-review-btn"
              onClick={onGoToReview}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-5 py-2.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-[#FBBF24]"
            >
              前往檢視及匯出
              <ArrowRight className="h-4 w-4" />
            </button>
            {canUndo && (
              <button
                type="button"
                id="empty-undo-btn"
                onClick={onUndo}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[#111318] px-4 py-2.5 text-xs font-medium text-zinc-300 transition-colors hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                復原上一張 (Z)
              </button>
            )}
          </div>
        </div>
      </main>
    );
  }

  const swipeRatio = Math.min(1, Math.abs(dragOffset.x) / SWIPE_THRESHOLD_PX);
  const swipeDir =
    dragOffset.x > 16 ? 'right' : dragOffset.x < -16 ? 'left' : null;
  const rotationDeg = Math.max(-14, Math.min(14, dragOffset.x * 0.045));

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 pt-3 pb-6">
      {/* Swipe Card Stage — Mobile Gesture Lock */}
      <div
        id="swipe-card-container"
        data-testid="swipe-card-container"
        className="swipe-gesture-lock relative mx-auto w-full select-none"
        style={{
          touchAction: 'none',
          overscrollBehavior: 'contain',
          height: 'min(54vh, 460px)',
          minHeight: '320px',
        }}
      >
        {/* Next Card Preview Underneath */}
        {nextPhoto && (
          <div
            aria-hidden="true"
            className="darkroom-card pointer-events-none absolute inset-0 scale-[0.96] translate-y-2.5 overflow-hidden rounded-2xl opacity-45"
          >
            {!nextPhoto.decodeError ? (
              <img
                src={nextPhoto.objectUrl}
                alt=""
                className="h-full w-full object-contain bg-[#060709]"
                draggable={false}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[#111318] text-zinc-500">
                <FileImage className="h-12 w-12" />
              </div>
            )}
          </div>
        )}

        {/* Active Draggable Photo Card */}
        <div
          id="active-photo-card"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointerDrag}
          onPointerCancel={finishPointerDrag}
          style={{
            transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${rotationDeg}deg)`,
            transition: isDragging
              ? 'none'
              : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            touchAction: 'none',
            overscrollBehavior: 'contain',
          }}
          className="darkroom-card swipe-gesture-lock relative flex h-full w-full cursor-grab flex-col overflow-hidden rounded-2xl active:cursor-grabbing"
        >
          {/* Top Tag & Size Bar */}
          <div className="pointer-events-none absolute top-0 right-0 left-0 z-10 flex flex-wrap items-start justify-between gap-2 bg-gradient-to-b from-black/80 via-black/40 to-transparent p-3">
            <div className="flex flex-wrap gap-1.5">
              {currentPhoto.tags.map((tag) => (
                <span
                  key={tag}
                  className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-semibold backdrop-blur-sm ${getTagBadgeStyle(
                    tag
                  )}`}
                >
                  {TAG_LABELS[tag]}
                  {tag === 'similar' && currentPhoto.similarGroupId
                    ? ` #${currentPhoto.similarGroupId}`
                    : ''}
                </span>
              ))}
              {currentPhoto.tags.length === 0 && currentPhoto.analyzed && (
                <span className="inline-flex items-center rounded-lg border border-white/15 bg-black/50 px-2 py-0.5 text-[11px] text-zinc-300 backdrop-blur-sm">
                  一般相片
                </span>
              )}
            </div>

            <span className="rounded-lg border border-white/15 bg-black/60 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-200 tabular-nums backdrop-blur-sm">
              {formatSizeMB(currentPhoto.sizeBytes, 2)} MB
            </span>
          </div>

          {/* Photo Viewport or Safe Corrupt/HEIC Fallback */}
          <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#060709]">
            {currentPhoto.decodeError ? (
              <div
                id="decode-error-fallback"
                className="flex max-w-xs flex-col items-center px-6 text-center"
              >
                <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
                  <FileImage className="h-8 w-8" />
                </div>
                <p className="text-sm font-semibold text-white">
                  無法預覽影像 / HEIC 格式
                </p>
                <p className="mt-1.5 break-all font-mono text-xs text-zinc-200">
                  {currentPhoto.name}
                </p>
                <p className="mt-1 font-mono text-xs text-zinc-400 tabular-nums">
                  檔案大小：{formatSizeMB(currentPhoto.sizeBytes, 2)} MB
                </p>
                <p className="mt-3 text-[11px] leading-relaxed text-zinc-400">
                  此瀏覽器暫未能解碼此檔案格式，但唔會影響你進行左右分類、標記刪除或匯出清單。
                </p>
              </div>
            ) : (
              <img
                src={currentPhoto.objectUrl}
                alt={currentPhoto.name}
                draggable={false}
                onError={() => onMarkDecodeError(currentPhoto.id)}
                className="h-full w-full object-contain select-none"
              />
            )}

            {/* Directional Drag Stamp Overlays */}
            {swipeDir === 'right' && (
              <div
                style={{ opacity: Math.max(0.2, swipeRatio) }}
                className="pointer-events-none absolute top-14 left-5 -rotate-12 rounded-xl border-2 border-emerald-400 bg-emerald-950/75 px-4 py-1.5 text-lg font-bold tracking-wider text-emerald-300 backdrop-blur-sm"
              >
                保留
              </div>
            )}
            {swipeDir === 'left' && (
              <div
                style={{ opacity: Math.max(0.2, swipeRatio) }}
                className="pointer-events-none absolute top-14 right-5 rotate-12 rounded-xl border-2 border-rose-400 bg-rose-950/75 px-4 py-1.5 text-lg font-bold tracking-wider text-rose-300 backdrop-blur-sm"
              >
                刪除
              </div>
            )}
          </div>

          {/* Bottom Filename & Dimensions Bar */}
          <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] bg-[#111318] px-3.5 py-2.5 text-xs">
            <span
              id="current-photo-filename"
              className="truncate font-mono font-medium text-zinc-100"
              title={currentPhoto.name}
            >
              {currentPhoto.name}
            </span>
            <span className="shrink-0 font-mono text-[11px] text-zinc-400 tabular-nums">
              {currentPhoto.width > 0 && currentPhoto.height > 0
                ? `${currentPhoto.width}×${currentPhoto.height}`
                : '未解碼尺寸'}
            </span>
          </div>
        </div>

        {/* Transient Animated Exiting Ghost Card */}
        {exitingGhost && (
          <div
            aria-hidden="true"
            className="darkroom-card pointer-events-none absolute inset-0 z-20 flex flex-col overflow-hidden rounded-2xl transition-all duration-200 ease-out"
            style={{
              transform:
                exitingGhost.direction === 'right'
                  ? 'translate3d(125%, -16px, 0) rotate(14deg)'
                  : 'translate3d(-125%, -16px, 0) rotate(-14deg)',
              opacity: 0,
            }}
          >
            <div className="relative flex flex-1 items-center justify-center bg-[#060709]">
              {!exitingGhost.decodeError ? (
                <img
                  src={exitingGhost.objectUrl}
                  alt=""
                  className="h-full w-full object-contain"
                />
              ) : (
                <FileImage className="h-12 w-12 text-zinc-500" />
              )}
              <div
                className={`absolute top-12 rounded-xl border-2 px-4 py-1.5 text-lg font-bold ${
                  exitingGhost.direction === 'right'
                    ? 'left-5 -rotate-12 border-emerald-400 bg-emerald-950/80 text-emerald-300'
                    : 'right-5 rotate-12 border-rose-400 bg-rose-950/80 text-rose-300'
                }`}
              >
                {exitingGhost.label}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick-Category Pills */}
      <div className="mt-3.5">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <Tag className="h-3 w-3 text-[#F59E0B]" />
            快速分類並保留（點按即跳下一張）
          </span>
          <span className="hidden font-mono sm:inline">
            快捷鍵：1–5
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat, index) => (
            <button
              key={cat}
              type="button"
              id={`category-pill-${index}`}
              onClick={() => handleKeepCurrent(cat)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#171A21] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-[#F59E0B]/50 hover:bg-[#1E222B] hover:text-white active:scale-[0.97]"
            >
              {index < 5 && (
                <span className="hidden rounded bg-white/10 px-1 py-0.5 font-mono text-[10px] text-zinc-400 sm:inline">
                  {index + 1}
                </span>
              )}
              <span>{cat}</span>
            </button>
          ))}

          {!showAddCategory ? (
            <button
              type="button"
              id="add-category-toggle-btn"
              onClick={() => setShowAddCategory(true)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-dashed border-white/20 bg-[#111318] px-3 py-1.5 text-xs font-medium text-[#F59E0B] transition-colors hover:border-[#F59E0B]/60 hover:bg-[#171A21]"
            >
              <Plus className="h-3.5 w-3.5" />
              新增分類
            </button>
          ) : (
            <form
              onSubmit={handleAddCategorySubmit}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                id="new-category-input"
                value={newCategoryInput}
                onChange={(e) => setNewCategoryInput(e.target.value)}
                placeholder="輸入分類名稱..."
                maxLength={20}
                autoFocus
                className="h-9 w-36 rounded-xl border border-[#F59E0B]/50 bg-[#111318] px-3 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
              />
              <button
                type="submit"
                id="confirm-add-category-btn"
                className="h-9 rounded-xl bg-[#F59E0B] px-3 text-xs font-semibold text-zinc-950 hover:bg-[#FBBF24]"
              >
                新增並套用
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddCategory(false);
                  setNewCategoryInput('');
                }}
                aria-label="取消新增分類"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#111318] text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Large Thumb-Friendly Action Buttons */}
      <div className="mt-4 grid grid-cols-3 items-center gap-3">
        <button
          type="button"
          id="action-delete-btn"
          onClick={handleDeleteCurrent}
          className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/12 px-4 text-sm font-semibold text-rose-300 transition-colors hover:border-rose-400/60 hover:bg-rose-500/20 active:scale-[0.97]"
        >
          <Trash2 className="h-5 w-5" />
          <span>刪除</span>
        </button>

        <button
          type="button"
          id="action-undo-btn"
          onClick={onUndo}
          disabled={!canUndo}
          className="flex h-12 items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-[#111318] px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-white/25 hover:text-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <RotateCcw className="h-4 w-4" />
          <span>復原</span>
        </button>

        <button
          type="button"
          id="action-keep-btn"
          onClick={() => handleKeepCurrent()}
          className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/12 px-4 text-sm font-semibold text-emerald-300 transition-colors hover:border-emerald-400/60 hover:bg-emerald-500/20 active:scale-[0.97]"
        >
          <Check className="h-5 w-5" />
          <span>保留</span>
        </button>
      </div>

      {/* Subtle Keyboard Legend on Desktop */}
      <p className="mt-2.5 hidden text-center text-[11px] text-zinc-500 sm:block">
        桌面快捷鍵：<span className="font-mono text-zinc-400">←</span> 刪除 ·{' '}
        <span className="font-mono text-zinc-400">→</span> 保留 ·{' '}
        <span className="font-mono text-zinc-400">Z</span> 復原 ·{' '}
        <span className="font-mono text-zinc-400">1–5</span> 快速分類
      </p>
    </main>
  );
}
