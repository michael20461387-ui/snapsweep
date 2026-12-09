import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { Header, type AppViewMode } from './components/Header';
import { ImportHero } from './components/ImportHero';
import { ReviewDashboard } from './components/ReviewDashboard';
import { StatusAndFilters } from './components/StatusAndFilters';
import { SwipeDeck } from './components/SwipeDeck';
import {
  DEFAULT_CATEGORIES,
  GENERAL_KEEP_CATEGORY,
  photoMatchesFilter,
  type FilterTab,
  type HistoryEntry,
  type PhotoItem,
  type ScanProgress,
} from './types';
import { generateDemoPhotos } from './utils/demoGenerator';
import {
  analyzePhotosInChunks,
  recomputeSimilarityGroups,
} from './utils/imageAnalysis';

const IMAGE_EXT_RE =
  /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif|tiff?|svg)$/i;

function isSupportedPhotoFile(file: File): boolean {
  if (file.type && file.type.toLowerCase().startsWith('image/')) {
    return true;
  }
  return IMAGE_EXT_RE.test(file.name);
}

function createUniquePhotoId(index: number): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `photo-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 9)}`;
}

export function App() {
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
  const [viewMode, setViewMode] = useState<AppViewMode>('triage');
  const [scanProgress, setScanProgress] = useState<ScanProgress>({
    isScanning: false,
    completed: 0,
    total: 0,
  });
  const [isGeneratingDemo, setIsGeneratingDemo] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [isGlobalDragOver, setIsGlobalDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const scanSessionRef = useRef<number>(0);
  const unmountRevokeTimerRef = useRef<number | null>(null);

  const revokeUrls = useCallback((urls: string[]) => {
    for (const url of urls) {
      if (objectUrlsRef.current.has(url)) {
        URL.revokeObjectURL(url);
        objectUrlsRef.current.delete(url);
      }
    }
  }, []);

  const revokeAllTrackedUrls = useCallback(() => {
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current.clear();
  }, []);

  const cancelPendingScans = useCallback(() => {
    scanSessionRef.current += 1;
  }, []);

  // StrictMode-safe unmount & pagehide cleanup of all active blob: URLs
  useEffect(() => {
    if (unmountRevokeTimerRef.current !== null) {
      window.clearTimeout(unmountRevokeTimerRef.current);
      unmountRevokeTimerRef.current = null;
    }

    const handlePageHide = () => {
      cancelPendingScans();
      revokeAllTrackedUrls();
    };

    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      unmountRevokeTimerRef.current = window.setTimeout(() => {
        cancelPendingScans();
        revokeAllTrackedUrls();
      }, 50);
    };
  }, [cancelPendingScans, revokeAllTrackedUrls]);

  const showNotice = useCallback((message: string) => {
    setErrorToast(message);
    window.setTimeout(() => {
      setErrorToast((prev) => (prev === message ? null : prev));
    }, 4000);
  }, []);

  const ingestFiles = useCallback(
    async (incoming: FileList | File[]) => {
      const candidates = Array.from(incoming).filter(isSupportedPhotoFile);
      if (candidates.length === 0) {
        showNotice('未偵測到支援的相片格式（支援 JPG、PNG、WebP、HEIC 等）。');
        return;
      }

      const newItems: PhotoItem[] = candidates.map((file, idx) => {
        const objectUrl = URL.createObjectURL(file);
        objectUrlsRef.current.add(objectUrl);
        return {
          id: createUniquePhotoId(idx),
          file,
          name: file.name || `IMG_${idx + 1}.JPG`,
          sizeBytes: file.size,
          mimeType: file.type || '',
          objectUrl,
          width: 0,
          height: 0,
          analyzed: false,
          decodeError: false,
          dHash: null,
          blurScore: null,
          tags: [],
          status: 'unsorted',
          category: null,
        };
      });

      const sessionId = ++scanSessionRef.current;

      setPhotos((prev) => [...prev, ...newItems]);
      setViewMode('triage');
      setScanProgress({
        isScanning: true,
        completed: 0,
        total: newItems.length,
      });

      await analyzePhotosInChunks(
        newItems,
        (updatedChunk, completed, total) => {
          if (scanSessionRef.current !== sessionId) return;

          const chunkMap = new Map(updatedChunk.map((p) => [p.id, p]));
          setPhotos((prev) => {
            const merged = prev.map((item) => chunkMap.get(item.id) ?? item);
            return recomputeSimilarityGroups(merged);
          });

          setScanProgress({
            isScanning: completed < total,
            completed,
            total,
          });
        },
        () => scanSessionRef.current !== sessionId
      );

      if (scanSessionRef.current === sessionId) {
        setScanProgress((prev) => ({
          ...prev,
          isScanning: false,
        }));
      }
    },
    [showNotice]
  );

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void ingestFiles(e.target.files);
    }
    // Allow selecting the same files again later
    e.target.value = '';
  };

  const handleOpenFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleLoadDemo = async () => {
    if (isGeneratingDemo) return;
    setIsGeneratingDemo(true);
    try {
      const demoFiles = await generateDemoPhotos();
      setActiveFilter('all');
      await ingestFiles(demoFiles);
    } catch {
      showNotice('生成測試相片失敗，請再試一次。');
    } finally {
      setIsGeneratingDemo(false);
    }
  };

  const handleClearAll = () => {
    scanSessionRef.current++;
    revokeUrls(photos.map((p) => p.objectUrl));
    setPhotos([]);
    setHistory([]);
    setActiveFilter('all');
    setViewMode('triage');
    setScanProgress({ isScanning: false, completed: 0, total: 0 });
  };

  const handleDeletePhoto = useCallback((id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (!target) return prev;

      setHistory((h) => [
        ...h,
        {
          photoId: id,
          prevStatus: target.status,
          prevCategory: target.category,
        },
      ]);

      return prev.map((p) =>
        p.id === id ? { ...p, status: 'delete', category: null } : p
      );
    });
  }, []);

  const handleKeepPhoto = useCallback((id: string, category?: string) => {
    const resolvedCategory = category?.trim() || GENERAL_KEEP_CATEGORY;
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (!target) return prev;

      setHistory((h) => [
        ...h,
        {
          photoId: id,
          prevStatus: target.status,
          prevCategory: target.category,
        },
      ]);

      return prev.map((p) =>
        p.id === id
          ? { ...p, status: 'keep', category: resolvedCategory }
          : p
      );
    });
  }, []);

  const handleRestorePhoto = useCallback((id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (!target) return prev;

      setHistory((h) => [
        ...h,
        {
          photoId: id,
          prevStatus: target.status,
          prevCategory: target.category,
        },
      ]);

      return prev.map((p) =>
        p.id === id
          ? { ...p, status: 'keep', category: GENERAL_KEEP_CATEGORY }
          : p
      );
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prevHistory) => {
      if (prevHistory.length === 0) return prevHistory;
      const last = prevHistory[prevHistory.length - 1];

      setPhotos((prevPhotos) =>
        prevPhotos.map((p) =>
          p.id === last.photoId
            ? {
                ...p,
                status: last.prevStatus,
                category: last.prevCategory,
              }
            : p
        )
      );

      return prevHistory.slice(0, -1);
    });
  }, []);

  const handleAddCategory = useCallback(
    (rawName: string): string | null => {
      const trimmed = rawName.trim();
      if (!trimmed) return null;
      const exists = categories.find((c) => c === trimmed);
      if (exists) return exists;
      setCategories((prev) => [...prev, trimmed]);
      return trimmed;
    },
    [categories]
  );

  const handleMarkDecodeError = useCallback((id: string) => {
    setPhotos((prev) =>
      prev.map((p) =>
        p.id === id && !p.decodeError ? { ...p, decodeError: true } : p
      )
    );
  }, []);

  const unsortedInActiveFilter = useMemo(
    () =>
      photos.filter(
        (p) => p.status === 'unsorted' && photoMatchesFilter(p, activeFilter)
      ),
    [photos, activeFilter]
  );

  const totalUnsortedCount = useMemo(
    () => photos.filter((p) => p.status === 'unsorted').length,
    [photos]
  );

  const deletedCount = useMemo(
    () => photos.filter((p) => p.status === 'delete').length,
    [photos]
  );

  const keptCount = useMemo(
    () => photos.filter((p) => p.status === 'keep').length,
    [photos]
  );

  const currentPhoto = unsortedInActiveFilter[0] ?? null;
  const nextPhoto = unsortedInActiveFilter[1] ?? null;

  const handleRootDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (photos.length === 0) return;
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      setIsGlobalDragOver(true);
    }
  };

  const handleRootDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) {
      setIsGlobalDragOver(false);
    }
  };

  const handleRootDrop = (e: DragEvent<HTMLDivElement>) => {
    if (photos.length === 0) return;
    e.preventDefault();
    setIsGlobalDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void ingestFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      onDragOver={handleRootDragOver}
      onDragLeave={handleRootDragLeave}
      onDrop={handleRootDrop}
      className="flex min-h-[100dvh] flex-col bg-[#090A0D] text-[#F3F4F6]"
    >
      {/* Hidden Multi-Select File Input */}
      <input
        ref={fileInputRef}
        id="file-upload-input"
        type="file"
        multiple
        accept="image/*"
        onChange={handleFileInputChange}
        className="hidden"
      />

      <Header
        hasPhotos={photos.length > 0}
        viewMode={viewMode}
        onChangeView={setViewMode}
        onOpenFilePicker={handleOpenFilePicker}
        onClearAll={handleClearAll}
        deletedCount={deletedCount}
        keptCount={keptCount}
      />

      {errorToast && (
        <div
          role="status"
          className="mx-auto mt-3 w-full max-w-lg px-4"
        >
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-200">
            {errorToast}
          </div>
        </div>
      )}

      {photos.length === 0 ? (
        <ImportHero
          onFilesSelected={ingestFiles}
          onLoadDemo={handleLoadDemo}
          onOpenFilePicker={handleOpenFilePicker}
          isGeneratingDemo={isGeneratingDemo}
        />
      ) : (
        <>
          <StatusAndFilters
            photos={photos}
            activeFilter={activeFilter}
            onSelectFilter={setActiveFilter}
            scanProgress={scanProgress}
            showFilterTabs={viewMode === 'triage'}
          />

          {viewMode === 'triage' ? (
            <SwipeDeck
              currentPhoto={currentPhoto}
              nextPhoto={nextPhoto}
              activeFilter={activeFilter}
              totalPhotosCount={photos.length}
              totalUnsortedCount={totalUnsortedCount}
              categories={categories}
              canUndo={history.length > 0}
              onDeletePhoto={handleDeletePhoto}
              onKeepPhoto={handleKeepPhoto}
              onUndo={handleUndo}
              onAddCategory={handleAddCategory}
              onMarkDecodeError={handleMarkDecodeError}
              onResetFilterToAll={() => setActiveFilter('all')}
              onGoToReview={() => setViewMode('review')}
            />
          ) : (
            <ReviewDashboard
              photos={photos}
              onRestorePhoto={handleRestorePhoto}
              onMarkDecodeError={handleMarkDecodeError}
              onBackToTriage={() => setViewMode('triage')}
            />
          )}
        </>
      )}

      {/* Global Drag Overlay when photos are already loaded */}
      {isGlobalDragOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm">
          <div className="darkroom-card rounded-2xl border-2 border-dashed border-[#F59E0B] px-8 py-6 text-center">
            <p className="text-base font-semibold text-white">
              放開滑鼠即可匯入更多相片
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              所有分析僅在本機瀏覽器進行
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
