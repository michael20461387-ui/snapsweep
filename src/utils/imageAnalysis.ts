import type { PhotoItem, TriageTag } from '../types';

export const LARGE_FILE_BYTES = 3 * 1024 * 1024; // 3.0 MB
export const DHASH_MAX_DISTANCE = 10;
export const SCAN_CHUNK_SIZE = 5;

const ANALYSIS_SIZE = 32;

let sharedCanvas: HTMLCanvasElement | null = null;
let sharedCtx: CanvasRenderingContext2D | null = null;

function getSharedAnalysisContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!sharedCanvas) {
    sharedCanvas = document.createElement('canvas');
    sharedCanvas.width = ANALYSIS_SIZE;
    sharedCanvas.height = ANALYSIS_SIZE;
    sharedCtx = sharedCanvas.getContext('2d', { willReadFrequently: true });
  }
  return sharedCtx;
}

export function formatSizeMB(bytes: number, decimals = 1): string {
  return (bytes / (1024 * 1024)).toFixed(decimals);
}

export function isPngFile(file: File): boolean {
  return (
    file.type.toLowerCase() === 'image/png' || /\.png$/i.test(file.name)
  );
}

type ImageLoadResult =
  | { ok: true; img: HTMLImageElement }
  | { ok: false };

export function loadImageSafe(
  objectUrl: string,
  timeoutMs = 5000
): Promise<ImageLoadResult> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const cleanup = () => {
      img.onload = null;
      img.onerror = null;
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ ok: false });
    }, timeoutMs);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve({ ok: true, img });
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve({ ok: false });
    };

    img.decoding = 'async';
    img.src = objectUrl;
  });
}

/**
 * Computes a 64-bit difference hash (dHash) from a 32x32 grayscale array
 * by block-averaging into a 9x8 luminance grid and comparing horizontal neighbors.
 */
export function computeDHashFrom32x32(gray: Float32Array): Uint8Array {
  const cols = 9;
  const rows = 8;
  const grid = new Float32Array(cols * rows);

  for (let r = 0; r < rows; r++) {
    const yStart = r * 4;
    const yEnd = yStart + 4;
    for (let c = 0; c < cols; c++) {
      const xStart = Math.floor((c * ANALYSIS_SIZE) / cols);
      const xEnd = Math.floor(((c + 1) * ANALYSIS_SIZE) / cols);
      let sum = 0;
      let count = 0;
      for (let y = yStart; y < yEnd; y++) {
        const rowOffset = y * ANALYSIS_SIZE;
        for (let x = xStart; x < xEnd; x++) {
          sum += gray[rowOffset + x];
          count++;
        }
      }
      grid[r * cols + c] = count > 0 ? sum / count : 0;
    }
  }

  const hash = new Uint8Array(64);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < 8; c++) {
      const left = grid[r * cols + c];
      const right = grid[r * cols + c + 1];
      hash[r * 8 + c] = left > right ? 1 : 0;
    }
  }

  return hash;
}

export function hammingDistance(a: Uint8Array, b: Uint8Array): number {
  const len = Math.min(a.length, b.length);
  let dist = 0;
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) dist++;
  }
  return dist;
}

/**
 * Computes discrete 2D Laplacian variance and 95th-percentile |L| on a 32x32 grayscale grid.
 */
export function computeBlurMetricsFrom32x32(gray: Float32Array): {
  variance: number;
  p95AbsL: number;
} {
  const interior = ANALYSIS_SIZE - 2; // 30
  const totalSamples = interior * interior; // 900
  const absValues = new Float32Array(totalSamples);

  let sum = 0;
  let sumSq = 0;
  let idx = 0;

  for (let y = 1; y < ANALYSIS_SIZE - 1; y++) {
    const row = y * ANALYSIS_SIZE;
    const rowAbove = (y - 1) * ANALYSIS_SIZE;
    const rowBelow = (y + 1) * ANALYSIS_SIZE;
    for (let x = 1; x < ANALYSIS_SIZE - 1; x++) {
      const center = gray[row + x];
      const lap =
        -4 * center +
        gray[row + (x - 1)] +
        gray[row + (x + 1)] +
        gray[rowAbove + x] +
        gray[rowBelow + x];

      sum += lap;
      sumSq += lap * lap;
      absValues[idx++] = Math.abs(lap);
    }
  }

  const mean = sum / totalSamples;
  const variance = Math.max(0, sumSq / totalSamples - mean * mean);

  absValues.sort();
  const p95Index = Math.min(totalSamples - 1, Math.floor(totalSamples * 0.95));
  const p95AbsL = absValues[p95Index];

  return { variance, p95AbsL };
}

function buildOrderedTags(
  rawTags: Set<TriageTag>
): TriageTag[] {
  const order: TriageTag[] = ['similar', 'blurry', 'screenshot', 'large'];
  return order.filter((t) => rawTags.has(t));
}

export async function analyzeSinglePhoto(
  file: File,
  objectUrl: string
): Promise<{
  width: number;
  height: number;
  decodeError: boolean;
  dHash: Uint8Array | null;
  blurScore: number | null;
  tags: TriageTag[];
}> {
  const isLarge = file.size >= LARGE_FILE_BYTES;
  const isPng = isPngFile(file);
  const tagSet = new Set<TriageTag>();

  if (isLarge) tagSet.add('large');
  if (isPng) tagSet.add('screenshot');

  const loadResult = await loadImageSafe(objectUrl);
  if (!loadResult.ok) {
    return {
      width: 0,
      height: 0,
      decodeError: true,
      dHash: null,
      blurScore: null,
      tags: buildOrderedTags(tagSet),
    };
  }

  const { img } = loadResult;
  const width = img.naturalWidth || img.width || 0;
  const height = img.naturalHeight || img.height || 0;
  const aspectRatio = width > 0 && height > 0 ? height / width : 0;

  if (isPng || (aspectRatio >= 1.95 && aspectRatio <= 2.42)) {
    tagSet.add('screenshot');
  }

  const ctx = getSharedAnalysisContext();
  if (!ctx) {
    return {
      width,
      height,
      decodeError: false,
      dHash: null,
      blurScore: null,
      tags: buildOrderedTags(tagSet),
    };
  }

  try {
    ctx.clearRect(0, 0, ANALYSIS_SIZE, ANALYSIS_SIZE);
    ctx.drawImage(img, 0, 0, ANALYSIS_SIZE, ANALYSIS_SIZE);
    const imageData = ctx.getImageData(0, 0, ANALYSIS_SIZE, ANALYSIS_SIZE);
    const data = imageData.data;

    const gray = new Float32Array(ANALYSIS_SIZE * ANALYSIS_SIZE);
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
      gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    }

    const dHash = computeDHashFrom32x32(gray);
    const { variance, p95AbsL } = computeBlurMetricsFrom32x32(gray);

    // Avoid false positives on crisp flat-background screenshots
    if (variance < 260 && p95AbsL < 48) {
      tagSet.add('blurry');
    }

    return {
      width,
      height,
      decodeError: false,
      dHash,
      blurScore: Math.round(variance),
      tags: buildOrderedTags(tagSet),
    };
  } catch {
    return {
      width,
      height,
      decodeError: false,
      dHash: null,
      blurScore: null,
      tags: buildOrderedTags(tagSet),
    };
  }
}

/**
 * Finds connected components of photos whose 64-bit dHash Hamming distance <= DHASH_MAX_DISTANCE.
 */
export function recomputeSimilarityGroups(photos: PhotoItem[]): PhotoItem[] {
  const hashedIndices: number[] = [];
  for (let i = 0; i < photos.length; i++) {
    if (photos[i].analyzed && photos[i].dHash !== null) {
      hashedIndices.push(i);
    }
  }

  const n = hashedIndices.length;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;

  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };

  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < n; i++) {
    const hashA = photos[hashedIndices[i]].dHash!;
    for (let j = i + 1; j < n; j++) {
      const hashB = photos[hashedIndices[j]].dHash!;
      if (hammingDistance(hashA, hashB) <= DHASH_MAX_DISTANCE) {
        union(i, j);
      }
    }
  }

  const rootCounts = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    rootCounts.set(r, (rootCounts.get(r) ?? 0) + 1);
  }

  const rootGroupId = new Map<number, number>();
  let nextGroupId = 1;
  const photoGroupMap = new Map<number, number>();

  for (let i = 0; i < n; i++) {
    const r = find(i);
    if ((rootCounts.get(r) ?? 0) >= 2) {
      let gid = rootGroupId.get(r);
      if (gid === undefined) {
        gid = nextGroupId++;
        rootGroupId.set(r, gid);
      }
      photoGroupMap.set(hashedIndices[i], gid);
    }
  }

  return photos.map((photo, idx) => {
    const gid = photoGroupMap.get(idx);
    const tagSet = new Set<TriageTag>(photo.tags);
    if (gid !== undefined) {
      tagSet.add('similar');
    } else {
      tagSet.delete('similar');
    }
    return {
      ...photo,
      similarGroupId: gid,
      tags: buildOrderedTags(tagSet),
    };
  });
}

export async function analyzePhotosInChunks(
  items: PhotoItem[],
  onChunkComplete: (
    updatedChunk: PhotoItem[],
    completedCount: number,
    totalCount: number
  ) => void,
  isCancelled: () => boolean
): Promise<void> {
  const total = items.length;
  for (let start = 0; start < total; start += SCAN_CHUNK_SIZE) {
    if (isCancelled()) return;

    const slice = items.slice(start, start + SCAN_CHUNK_SIZE);
    const results = await Promise.all(
      slice.map(async (item) => {
        const analysis = await analyzeSinglePhoto(item.file, item.objectUrl);
        return {
          ...item,
          ...analysis,
          analyzed: true,
        };
      })
    );

    if (isCancelled()) return;

    const completed = Math.min(start + slice.length, total);
    onChunkComplete(results, completed, total);

    // Yield back to browser event loop so mobile UI never freezes
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 20);
    });
  }
}
