import type { PhotoItem } from '../types';

const FORBIDDEN_EXECUTABLE_EXT_RE = /\.(ps1|sh|bat|cmd|exe|vbs|js|msi)$/i;

/**
 * Sanitizes filenames before export so no directory traversal or executable extension is ever emitted.
 */
export function sanitizeSafeFilename(rawName: string): string {
  const withoutControls = Array.from(rawName)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');

  const base = withoutControls
    .replace(/[/\\]/g, '_')
    .replace(/\.\./g, '_')
    .trim();

  const clean = base || 'photo';
  if (FORBIDDEN_EXECUTABLE_EXT_RE.test(clean)) {
    return `${clean}.txt`;
  }
  return clean;
}

export function sanitizeCategoryArchiveName(category: string): string {
  const cleaned = category
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\.\./g, '_')
    .trim();
  return cleaned || '一般保留';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const safeName = sanitizeSafeFilename(filename);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 4000);
}

export async function copyTextSafely(text: string): Promise<boolean> {
  if (!text) return false;

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for sandboxed iframes or strict Safari contexts
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export function buildDeletionListText(deletedPhotos: PhotoItem[]): string {
  return deletedPhotos.map((p) => p.name).join('\n');
}

export function downloadPlainTextDeletionList(deletedPhotos: PhotoItem[]): void {
  const text = buildDeletionListText(deletedPhotos);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, 'snapsweep-delete-list.txt');
}

function escapeCsvCell(value: string): string {
  const escaped = value.replace(/"/g, '""');
  return `"${escaped}"`;
}

function formatStatusForCsv(status: PhotoItem['status']): string {
  switch (status) {
    case 'keep':
      return 'Keep (保留)';
    case 'delete':
      return 'Delete (刪除)';
    case 'unsorted':
    default:
      return 'Unsorted (未處理)';
  }
}

export function buildSortingCsvContent(photos: PhotoItem[]): string {
  const header = 'Filename,Action,Category,Size MB';
  const rows = photos.map((photo) => {
    const filename = escapeCsvCell(photo.name);
    const action = escapeCsvCell(formatStatusForCsv(photo.status));
    const category = escapeCsvCell(
      photo.status === 'keep'
        ? photo.category || '一般保留'
        : photo.status === 'delete'
          ? '待刪除'
          : '-'
    );
    const sizeMb = (photo.sizeBytes / (1024 * 1024)).toFixed(2);
    return `${filename},${action},${category},${sizeMb}`;
  });

  // Prepend UTF-8 BOM so Excel / Apple Numbers displays Traditional Chinese cleanly
  return '\uFEFF' + [header, ...rows].join('\r\n');
}

export function downloadSortingCsv(photos: PhotoItem[]): void {
  const csv = buildSortingCsvContent(photos);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  triggerBlobDownload(blob, 'snapsweep-report.csv');
}

function deduplicateArchiveFilename(
  rawName: string,
  usedNames: Set<string>
): string {
  const safe = sanitizeSafeFilename(rawName);
  if (!usedNames.has(safe)) {
    usedNames.add(safe);
    return safe;
  }

  const dotIdx = safe.lastIndexOf('.');
  const stem = dotIdx > 0 ? safe.slice(0, dotIdx) : safe;
  const ext = dotIdx > 0 ? safe.slice(dotIdx) : '';

  let counter = 2;
  while (usedNames.has(`${stem} (${counter})${ext}`)) {
    counter++;
  }
  const unique = `${stem} (${counter})${ext}`;
  usedNames.add(unique);
  return unique;
}

export async function exportCategoryPhotosIndividual(
  categoryName: string,
  photos: PhotoItem[],
  onProgress?: (status: string) => void
): Promise<void> {
  const safeCat = sanitizeCategoryArchiveName(categoryName);
  const summaryLines = [
    `SnapSweep 分類匯出摘要 — ${categoryName}`,
    `相片數量：${photos.length}`,
    '',
    ...photos.map(
      (p) =>
        `${p.name} (${(p.sizeBytes / (1024 * 1024)).toFixed(2)} MB)`
    ),
  ].join('\n');

  triggerBlobDownload(
    new Blob([summaryLines], { type: 'text/plain;charset=utf-8' }),
    `SnapSweep-${safeCat}-清單.txt`
  );

  for (let i = 0; i < photos.length; i++) {
    const photo = photos[i];
    onProgress?.(`逐張下載中 (${i + 1}/${photos.length})...`);
    triggerBlobDownload(photo.file, photo.name);
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 260);
    });
  }
}

interface GlobalJSZipInstance {
  file(
    name: string,
    data: File | Blob,
    options?: { compression?: string }
  ): void;
  generateAsync(
    options: { type: 'blob'; compression?: string },
    onUpdate?: (meta: { percent: number }) => void
  ): Promise<Blob>;
}

type GlobalJSZipConstructor = new () => GlobalJSZipInstance;

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(lastModifiedMs: number): {
  dosTime: number;
  dosDate: number;
} {
  const d = new Date(lastModifiedMs || Date.now());
  const year = Math.max(1980, d.getFullYear());
  const dosTime =
    ((d.getHours() & 0x1f) << 11) |
    ((d.getMinutes() & 0x3f) << 5) |
    ((d.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((d.getMonth() + 1) & 0x0f) << 5) |
    (d.getDate() & 0x1f);
  return { dosTime, dosDate };
}

/**
 * Builds a standards-compliant PKZIP v2.0 archive using STORE (method 0)
 * and UTF-8 filename encoding (flag 0x0800), referencing File Blobs directly
 * to minimize mobile Safari memory pressure.
 */
async function buildStoreZipBlob(
  entries: Array<{ name: string; file: File }>,
  onProgress?: (status: string) => void
): Promise<Blob> {
  const encoder = new TextEncoder();
  const blobParts: BlobPart[] = [];
  const centralDirHeaders: ArrayBuffer[] = [];

  let offset = 0;

  for (let i = 0; i < entries.length; i++) {
    const { name, file } = entries[i];
    const pct = Math.round(((i + 1) / entries.length) * 90);
    onProgress?.(`正在打包 ZIP (${pct}%)...`);

    const nameBytes = encoder.encode(name);
    const dataBytes = new Uint8Array(await file.arrayBuffer());
    const crc = computeCrc32(dataBytes);
    const size = dataBytes.length >>> 0;
    const { dosTime, dosDate } = toDosTimeDate(file.lastModified);

    // Local File Header (30 bytes + filename)
    const localBuf = new ArrayBuffer(30 + nameBytes.length);
    const localView = new DataView(localBuf);
    localView.setUint32(0, 0x04034b50, true); // signature
    localView.setUint16(4, 20, true); // version needed to extract (2.0)
    localView.setUint16(6, 0x0800, true); // UTF-8 filename flag
    localView.setUint16(8, 0, true); // compression method: STORE (0)
    localView.setUint16(10, dosTime, true);
    localView.setUint16(12, dosDate, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, size, true); // compressed size
    localView.setUint32(22, size, true); // uncompressed size
    localView.setUint16(26, nameBytes.length, true);
    localView.setUint16(28, 0, true); // extra field length
    new Uint8Array(localBuf, 30).set(nameBytes);

    blobParts.push(localBuf, file);

    // Central Directory Header (46 bytes + filename)
    const cdBuf = new ArrayBuffer(46 + nameBytes.length);
    const cdView = new DataView(cdBuf);
    cdView.setUint32(0, 0x02014b50, true); // signature
    cdView.setUint16(4, 20, true); // version made by
    cdView.setUint16(6, 20, true); // version needed
    cdView.setUint16(8, 0x0800, true); // UTF-8 filename flag
    cdView.setUint16(10, 0, true); // compression method: STORE
    cdView.setUint16(12, dosTime, true);
    cdView.setUint16(14, dosDate, true);
    cdView.setUint32(16, crc, true);
    cdView.setUint32(20, size, true);
    cdView.setUint32(24, size, true);
    cdView.setUint16(28, nameBytes.length, true);
    cdView.setUint16(30, 0, true); // extra length
    cdView.setUint16(32, 0, true); // file comment length
    cdView.setUint16(34, 0, true); // disk number start
    cdView.setUint16(36, 0, true); // internal file attrs
    cdView.setUint32(38, 0, true); // external file attrs
    cdView.setUint32(42, offset >>> 0, true); // relative offset of local header
    new Uint8Array(cdBuf, 46).set(nameBytes);

    centralDirHeaders.push(cdBuf);
    offset += localBuf.byteLength + size;
  }

  const centralDirOffset = offset >>> 0;
  let centralDirSize = 0;
  for (const cdBuf of centralDirHeaders) {
    blobParts.push(cdBuf);
    centralDirSize += cdBuf.byteLength;
  }

  // End of Central Directory Record (22 bytes)
  const eocdBuf = new ArrayBuffer(22);
  const eocdView = new DataView(eocdBuf);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(4, 0, true); // disk number
  eocdView.setUint16(6, 0, true); // central dir start disk
  eocdView.setUint16(8, entries.length, true);
  eocdView.setUint16(10, entries.length, true);
  eocdView.setUint32(12, centralDirSize >>> 0, true);
  eocdView.setUint32(16, centralDirOffset, true);
  eocdView.setUint16(20, 0, true); // comment length
  blobParts.push(eocdBuf);

  onProgress?.('正在打包 ZIP (100%)...');
  return new Blob(blobParts, { type: 'application/zip' });
}

export async function exportCategoryPhotos(
  categoryName: string,
  photos: PhotoItem[],
  onProgress?: (status: string) => void
): Promise<{ mode: 'zip' | 'individual' }> {
  if (photos.length === 0) {
    return { mode: 'individual' };
  }

  const safeCat = sanitizeCategoryArchiveName(categoryName);

  try {
    const usedNames = new Set<string>();
    const entries = photos.map((photo) => ({
      name: deduplicateArchiveFilename(photo.name, usedNames),
      file: photo.file,
    }));

    const globalJSZip = (
      globalThis as unknown as { JSZip?: GlobalJSZipConstructor }
    ).JSZip;

    let zipBlob: Blob;
    if (typeof globalJSZip === 'function') {
      onProgress?.('正在打包 ZIP 檔案...');
      const zip = new globalJSZip();
      for (const entry of entries) {
        zip.file(entry.name, entry.file, { compression: 'STORE' });
      }
      zipBlob = await zip.generateAsync(
        {
          type: 'blob',
          compression: 'STORE',
        },
        (meta) => {
          onProgress?.(`正在打包 ZIP (${Math.round(meta.percent)}%)...`);
        }
      );
    } else {
      zipBlob = await buildStoreZipBlob(entries, onProgress);
    }

    triggerBlobDownload(zipBlob, `SnapSweep-${safeCat}.zip`);
    return { mode: 'zip' };
  } catch {
    // Graceful fallback without crashing if ZIP fails in tight-RAM mobile browsers
    await exportCategoryPhotosIndividual(categoryName, photos, onProgress);
    return { mode: 'individual' };
  }
}
