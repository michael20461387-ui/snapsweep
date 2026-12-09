import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  Copy,
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderDown,
  Loader2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  GENERAL_KEEP_CATEGORY,
  TAG_LABELS,
  type PhotoItem,
} from '../types';
import {
  buildDeletionListText,
  copyTextSafely,
  downloadPlainTextDeletionList,
  downloadSortingCsv,
  exportCategoryPhotos,
  exportCategoryPhotosIndividual,
} from '../utils/exportUtils';
import { formatSizeMB } from '../utils/imageAnalysis';

const MOBILE_ZIP_WARNING_BYTES = 100 * 1024 * 1024; // 100 MB

interface ReviewDashboardProps {
  photos: PhotoItem[];
  onRestorePhoto: (id: string) => void;
  onMarkDecodeError: (id: string) => void;
  onBackToTriage: () => void;
}

export function ReviewDashboard({
  photos,
  onRestorePhoto,
  onMarkDecodeError,
  onBackToTriage,
}: ReviewDashboardProps) {
  const [copiedState, setCopiedState] = useState<'idle' | 'copied' | 'failed'>(
    'idle'
  );
  const [showListPreview, setShowListPreview] = useState(false);
  const [busyCategory, setBusyCategory] = useState<string | null>(null);
  const [exportStatusMsg, setExportStatusMsg] = useState<string | null>(null);

  const keptPhotos = useMemo(
    () => photos.filter((p) => p.status === 'keep'),
    [photos]
  );
  const deletedPhotos = useMemo(
    () => photos.filter((p) => p.status === 'delete'),
    [photos]
  );
  const unsortedPhotos = useMemo(
    () => photos.filter((p) => p.status === 'unsorted'),
    [photos]
  );

  const freedBytes = useMemo(
    () => deletedPhotos.reduce((sum, p) => sum + p.sizeBytes, 0),
    [deletedPhotos]
  );

  const categoryGroups = useMemo(() => {
    const map = new Map<string, PhotoItem[]>();
    for (const photo of keptPhotos) {
      const cat = photo.category || GENERAL_KEEP_CATEGORY;
      const list = map.get(cat);
      if (list) {
        list.push(photo);
      } else {
        map.set(cat, [photo]);
      }
    }
    return Array.from(map.entries()).map(([category, items]) => ({
      category,
      items,
      totalBytes: items.reduce((sum, p) => sum + p.sizeBytes, 0),
    }));
  }, [keptPhotos]);

  const deletionListText = useMemo(
    () => buildDeletionListText(deletedPhotos),
    [deletedPhotos]
  );

  const handleCopyDeletionList = async () => {
    if (deletedPhotos.length === 0) return;
    const ok = await copyTextSafely(deletionListText);
    setCopiedState(ok ? 'copied' : 'failed');
    window.setTimeout(() => {
      setCopiedState('idle');
    }, 2600);
  };

  const handleZipCategory = async (category: string, items: PhotoItem[]) => {
    if (busyCategory) return;
    setBusyCategory(category);
    setExportStatusMsg(`準備匯出「${category}」...`);
    try {
      const result = await exportCategoryPhotos(category, items, (msg) => {
        setExportStatusMsg(msg);
      });
      setExportStatusMsg(
        result.mode === 'zip'
          ? `已完成「${category}」ZIP 打包下載`
          : `已完成「${category}」逐張安全下載`
      );
    } finally {
      setBusyCategory(null);
      window.setTimeout(() => setExportStatusMsg(null), 3500);
    }
  };

  const handleIndividualCategory = async (
    category: string,
    items: PhotoItem[]
  ) => {
    if (busyCategory) return;
    setBusyCategory(category);
    setExportStatusMsg(`開始逐張下載「${category}」...`);
    try {
      await exportCategoryPhotosIndividual(category, items, (msg) => {
        setExportStatusMsg(msg);
      });
      setExportStatusMsg(`已完成「${category}」逐張下載`);
    } finally {
      setBusyCategory(null);
      window.setTimeout(() => setExportStatusMsg(null), 3500);
    }
  };

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-5 pb-12">
      {/* Top Summary Metrics */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="darkroom-surface rounded-2xl p-4">
          <p className="text-xs text-zinc-400">已保留</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
            {keptPhotos.length}
          </p>
        </div>

        <div className="darkroom-surface rounded-2xl p-4">
          <p className="text-xs text-zinc-400">待刪除</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-rose-400 tabular-nums">
            {deletedPhotos.length}
          </p>
        </div>

        <div className="darkroom-surface rounded-2xl p-4">
          <p className="text-xs text-zinc-400">預計釋放空間</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#F59E0B] tabular-nums">
            {formatSizeMB(freedBytes, 1)}{' '}
            <span className="text-xs font-normal text-zinc-400">MB</span>
          </p>
        </div>

        <div className="darkroom-surface rounded-2xl p-4">
          <p className="text-xs text-zinc-400">未處理</p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <p className="font-mono text-2xl font-semibold text-zinc-200 tabular-nums">
              {unsortedPhotos.length}
            </p>
            {unsortedPhotos.length > 0 && (
              <button
                type="button"
                onClick={onBackToTriage}
                className="text-xs font-medium text-[#F59E0B] hover:underline"
              >
                繼續執相
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Safe Deletion List & CSV Export Panel */}
      <section className="darkroom-card rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              安全清單及整理報告匯出
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              所有匯出皆為純文字、CSV 或原圖檔案，絕不產生任何可執行腳本。複製檔名後可直接貼到 iPhone「捷徑」或在「相片」App 搜尋清理。
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            id="copy-delete-list-btn"
            onClick={handleCopyDeletionList}
            disabled={deletedPhotos.length === 0}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-4 py-2.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-[#FBBF24] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {copiedState === 'copied' ? (
              <Check className="h-4 w-4" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            {copiedState === 'copied'
              ? `已複製 ${deletedPhotos.length} 個檔名`
              : '複製待刪除檔名清單'}
          </button>

          <button
            type="button"
            id="download-txt-list-btn"
            onClick={() => downloadPlainTextDeletionList(deletedPhotos)}
            disabled={deletedPhotos.length === 0}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#111318] px-4 py-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FileText className="h-4 w-4 text-zinc-400" />
            下載 .TXT 清單
          </button>

          <button
            type="button"
            id="export-csv-btn"
            onClick={() => downloadSortingCsv(photos)}
            disabled={photos.length === 0}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#111318] px-4 py-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
            匯出 CSV 整理報告
          </button>

          {deletedPhotos.length > 0 && (
            <button
              type="button"
              id="toggle-delete-list-preview-btn"
              onClick={() => setShowListPreview((v) => !v)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/10 bg-transparent px-3 py-2 text-xs text-zinc-400 hover:text-zinc-200"
            >
              {showListPreview ? '隱藏檔名預覽' : '檢視檔名清單'}
            </button>
          )}
        </div>

        {copiedState === 'failed' && (
          <p className="mt-2.5 text-xs text-amber-300">
            瀏覽器限制自動寫入剪貼簿，請點選「檢視檔名清單」手動複製或下載 `.txt` 檔案。
          </p>
        )}

        {showListPreview && deletedPhotos.length > 0 && (
          <div className="mt-3">
            <textarea
              readOnly
              aria-label="待刪除檔名清單預覽"
              rows={Math.min(8, Math.max(3, deletedPhotos.length))}
              value={deletionListText}
              className="w-full rounded-xl border border-white/10 bg-[#090A0D] p-3 font-mono text-xs text-zinc-200 focus:outline-none"
            />
          </div>
        )}
      </section>

      {/* Memory-Safe Photo Export by Individual Category */}
      <section className="darkroom-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">
              按分類下載保留相片（防記憶體爆滿）
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              為確保 iPhone Safari 唔會因一次過打包太多高畫質相片而崩潰，請按個別分類分批匯出。
            </p>
          </div>
          {exportStatusMsg && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {exportStatusMsg}
            </span>
          )}
        </div>

        {categoryGroups.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-white/10 bg-[#111318] p-6 text-center text-xs text-zinc-400">
            暫時未有標記為「保留」的相片。完成執相分類後，各分類會出現於此處供獨立匯出。
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {categoryGroups.map(({ category, items, totalBytes }) => {
              const exceeds100MB = totalBytes > MOBILE_ZIP_WARNING_BYTES;
              const isBusy = busyCategory === category;

              return (
                <div
                  key={category}
                  className="darkroom-surface flex flex-col justify-between rounded-xl p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          {category}
                        </h3>
                        <p className="mt-0.5 font-mono text-xs text-zinc-400 tabular-nums">
                          {items.length} 張相片 · {formatSizeMB(totalBytes, 1)} MB
                        </p>
                      </div>
                      <FolderDown className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                    </div>

                    {/* Thumbnail Preview Strip */}
                    <div className="mt-3 flex items-center gap-1.5 overflow-hidden">
                      {items.slice(0, 5).map((item) => (
                        <div
                          key={item.id}
                          className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#090A0D]"
                        >
                          {item.decodeError ? (
                            <div className="flex h-full w-full items-center justify-center text-zinc-500">
                              <FileImage className="h-4 w-4" />
                            </div>
                          ) : (
                            <img
                              src={item.objectUrl}
                              alt={item.name}
                              onError={() => onMarkDecodeError(item.id)}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                      ))}
                      {items.length > 5 && (
                        <span className="ml-1 font-mono text-xs text-zinc-400">
                          +{items.length - 5}
                        </span>
                      )}
                    </div>

                    {/* >100MB Safari RAM Warning */}
                    {exceeds100MB && (
                      <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-amber-200">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span>
                          此分類超過 100 MB（{formatSizeMB(totalBytes, 1)} MB），手機 Safari 打包 ZIP 時有機會耗盡 RAM，建議改用「逐張下載」。
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-3.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleZipCategory(category, items)}
                      disabled={busyCategory !== null}
                      className="inline-flex flex-1 min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[#171A21] px-3 py-2 text-xs font-medium text-zinc-100 transition-colors hover:border-[#F59E0B]/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F59E0B]" />
                      ) : (
                        <Archive className="h-3.5 w-3.5 text-[#F59E0B]" />
                      )}
                      下載此分類 (.ZIP)
                    </button>

                    <button
                      type="button"
                      onClick={() => handleIndividualCategory(category, items)}
                      disabled={busyCategory !== null}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#111318] px-3 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      逐張下載
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Trash Review Grid with 1-Tap Restore */}
      <section className="darkroom-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-rose-400" />
            <h2 className="text-base font-semibold text-white">
              待刪除相片檢視 ({deletedPhotos.length})
            </h2>
          </div>
          <span className="font-mono text-xs text-rose-300 tabular-nums">
            共 {formatSizeMB(freedBytes, 1)} MB
          </span>
        </div>

        {deletedPhotos.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-white/10 bg-[#111318] p-6 text-center text-xs text-zinc-400">
            待刪除清單目前空白。向左滑動或按「刪除」嘅相片會集中顯示喺呢度，方便最後覆核。
          </div>
        ) : (
          <div
            id="trash-review-grid"
            className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
          >
            {deletedPhotos.map((photo) => (
              <div
                key={photo.id}
                className="darkroom-surface flex flex-col overflow-hidden rounded-xl"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#060709]">
                  {photo.decodeError ? (
                    <div className="flex h-full w-full flex-col items-center justify-center px-2 text-center text-zinc-400">
                      <FileImage className="h-6 w-6 text-amber-400" />
                      <span className="mt-1 text-[10px]">無法預覽 / HEIC</span>
                    </div>
                  ) : (
                    <img
                      src={photo.objectUrl}
                      alt={photo.name}
                      onError={() => onMarkDecodeError(photo.id)}
                      className="h-full w-full object-cover"
                    />
                  )}

                  {photo.tags.length > 0 && (
                    <span className="absolute top-1.5 left-1.5 rounded-md border border-white/15 bg-black/70 px-1.5 py-0.5 text-[10px] text-zinc-200 backdrop-blur-sm">
                      {TAG_LABELS[photo.tags[0]]}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-2.5">
                  <div>
                    <p
                      className="truncate font-mono text-[11px] font-medium text-zinc-100"
                      title={photo.name}
                    >
                      {photo.name}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-zinc-400 tabular-nums">
                      {formatSizeMB(photo.sizeBytes, 2)} MB
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRestorePhoto(photo.id)}
                    className="mt-2.5 inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:border-emerald-400/60 hover:bg-emerald-500/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    一鍵還原
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
