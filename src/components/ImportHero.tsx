import { useState, type DragEvent } from 'react';
import {
  ImagePlus,
  Sparkles,
  Lock,
  ScanSearch,
  SlidersHorizontal,
  Loader2,
} from 'lucide-react';

interface ImportHeroProps {
  onFilesSelected: (files: FileList | File[]) => void;
  onLoadDemo: () => void;
  onOpenFilePicker: () => void;
  isGeneratingDemo: boolean;
}

export function ImportHero({
  onFilesSelected,
  onLoadDemo,
  onOpenFilePicker,
  isGeneratingDemo,
}: ImportHeroProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-6 sm:py-10">
      <div className="mb-6 text-center">
        <p className="mb-2 text-xs font-medium tracking-wider text-[#F59E0B] uppercase">
          100% Client-Side Photo Triage
        </p>
        <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          幾分鐘清走幾千張重複相、模糊相
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
          專為 iPhone 相簿設計。全部相片僅於你部手機或電腦瀏覽器內分析及匯出，
          <span className="text-zinc-200">絕不上傳至任何伺服器</span>。
        </p>
      </div>

      {/* Dropzone Card */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`darkroom-card rounded-2xl p-6 text-center transition-colors sm:p-8 ${
          isDragging
            ? 'border-[#F59E0B] bg-[#1D2029]'
            : 'border-white/[0.09]'
        }`}
      >
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-[#111318] text-[#F59E0B]">
          <ImagePlus className="h-7 w-7" />
        </div>

        <h3 className="text-base font-semibold text-white">
          揀選 iPhone 相片或拖放到此處
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
          支援批次選取 JPG、PNG、WebP；遇到桌面瀏覽器未能解碼的原始{' '}
          <span className="font-mono text-zinc-300">.HEIC</span>{' '}
          檔亦會安全顯示佔位卡，照樣可以分類或剔除。
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            id="pick-photos-btn"
            onClick={onOpenFilePicker}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-5 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-[#FBBF24] active:scale-[0.99]"
          >
            <ImagePlus className="h-4 w-4" />
            揀選相片（支援多選）
          </button>

          <button
            type="button"
            id="load-demo-btn"
            onClick={onLoadDemo}
            disabled={isGeneratingDemo}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#111318] px-5 py-3 text-sm font-medium text-zinc-100 transition-colors hover:border-white/25 hover:bg-[#191D26] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isGeneratingDemo ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#F59E0B]" />
            ) : (
              <Sparkles className="h-4 w-4 text-[#F59E0B]" />
            )}
            {isGeneratingDemo
              ? '正在生成 12 張測試相片...'
              : '載入測試相片 (Load Demo Photos)'}
          </button>
        </div>
      </div>

      {/* 3 Core Highlights */}
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="darkroom-surface rounded-xl p-4">
          <div className="mb-2 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
            <Lock className="h-4 w-4" />
          </div>
          <h4 className="text-xs font-semibold text-white">零網絡私隱保障</h4>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            無任何 API、無雲端上傳，離線打開亦可完整運作。
          </p>
        </div>

        <div className="darkroom-surface rounded-xl p-4">
          <div className="mb-2 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400">
            <ScanSearch className="h-4 w-4" />
          </div>
          <h4 className="text-xs font-semibold text-white">智能分塊分析</h4>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            每 5 張非同步識別相似連拍、模糊失焦、截圖及大檔案。
          </p>
        </div>

        <div className="darkroom-surface rounded-xl p-4">
          <div className="mb-2 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
            <SlidersHorizontal className="h-4 w-4" />
          </div>
          <h4 className="text-xs font-semibold text-white">防誤觸手勢滑動</h4>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            鎖定 iOS Safari 左右滑動，唔會意外觸發上一頁返回。
          </p>
        </div>
      </div>
    </main>
  );
}
