export type TriageTag = 'similar' | 'blurry' | 'screenshot' | 'large';

export type FilterTab = 'all' | TriageTag;

export type PhotoStatus = 'unsorted' | 'keep' | 'delete';

export interface PhotoItem {
  id: string;
  file: File;
  name: string;
  sizeBytes: number;
  mimeType: string;
  objectUrl: string;
  width: number;
  height: number;
  analyzed: boolean;
  decodeError: boolean;
  dHash: Uint8Array | null;
  blurScore: number | null;
  tags: TriageTag[];
  similarGroupId?: number;
  status: PhotoStatus;
  category: string | null;
}

export interface HistoryEntry {
  photoId: string;
  prevStatus: PhotoStatus;
  prevCategory: string | null;
}

export interface ScanProgress {
  isScanning: boolean;
  completed: number;
  total: number;
}

export const DEFAULT_CATEGORIES: string[] = [
  '旅行',
  '美食',
  '截圖備忘',
  '人像',
  '其他',
];

export const GENERAL_KEEP_CATEGORY = '一般保留';

export const TAG_LABELS: Record<TriageTag, string> = {
  similar: '相似相',
  blurry: '模糊',
  screenshot: '截圖',
  large: '大檔案',
};

export const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'similar', label: '相似相' },
  { id: 'blurry', label: '模糊' },
  { id: 'screenshot', label: '截圖' },
  { id: 'large', label: '大檔案' },
];

export function photoMatchesFilter(photo: PhotoItem, tab: FilterTab): boolean {
  if (tab === 'all') return true;
  return photo.tags.includes(tab);
}
