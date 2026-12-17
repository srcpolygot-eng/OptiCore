/**
 * Typed wrapper around the OptiCore Kotlin native modules.
 * Every call maps 1:1 to a @ReactMethod; nothing here fabricates data —
 * when the platform cannot provide a measurement the native side says so.
 */
import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

const { Storage, Duplicates, Junk, Apps, DeviceHealth, Database } = NativeModules;

// ------------------------------------------------------------ shared types

export interface MediaItem {
  id: string;
  uri: string;
  name?: string;
  title?: string;
  mime?: string;
  size?: number;
  dateAdded?: number;
  dateModified?: number;
  width?: number;
  height?: number;
  duration?: number;
}

export interface StorageInfo {
  totalBytes: number;
  freeBytes: number;
  availableBytes: number;
  path: string;
}

export interface CategorySummary {
  category: 'images' | 'videos' | 'audio' | 'documents';
  count: number;
  bytes: number;
}

export interface FileQueryResult {
  items: MediaItem[];
  count: number;
}

export interface DeleteResult {
  deleted: number;
  failed: number;
  errors: string[];
}

export interface PermissionsState {
  allGranted: boolean;
  manageExternal: boolean;
  [permission: string]: boolean;
}

export interface TreeState {
  granted: boolean;
  uri?: string;
}

export interface BatteryInfo {
  present: boolean;
  level?: number;
  scale?: number;
  percent?: number;
  status?: number;
  charging?: boolean;
  plugged?: number;
  health?: number;
  voltageMv?: number;
  /** Celsius, or -1 when the kernel does not expose it. */
  temperatureC?: number;
  /** Milliamperes, or -1 when unavailable. */
  currentNowMa?: number;
  /** PowerManager thermal status 0-5, or -1 when unsupported. */
  thermalStatus?: number;
}

export interface MemoryInfo {
  totalMem: number;
  availMem: number;
  lowMemory: boolean;
  javaMaxMem: number;
  javaTotalMem: number;
  javaFreeMem: number;
}

export interface DeviceInfo {
  manufacturer: string;
  brand: string;
  model: string;
  device: string;
  product: string;
  hardware: string;
  androidVersion: string;
  sdkInt: number;
  securityPatch: string;
  buildFingerprint: string;
  cpuArch: string;
  cpuCores: number;
  cpuAbi: string;
  supportedAbis: string[];
  cpuMaxFreqKhz: number;
  cpuHardware?: string;
  cpuProcessor?: string;
}

export interface InstalledApp {
  packageName: string;
  label: string;
  isSystem: boolean;
  hasLauncher: boolean;
  enabled: boolean;
  firstInstallTime: number;
  lastUpdateTime: number;
  versionName?: string;
  versionCode: number;
}

export interface PackageStorage {
  available: boolean;
  reason?: string;
  appBytes?: number;
  cacheBytes?: number;
  dataBytes?: number;
  totalBytes?: number;
}

export interface AppCacheInfo {
  bytes: number;
  fileCount: number;
  path: string;
  entries: { name: string; isDirectory: boolean; bytes: number }[];
}

export interface EmptyFolder {
  documentId: string;
  name: string;
  path: string;
}

export interface EmptyFolderScan {
  requiresTree: boolean;
  folders: EmptyFolder[];
  scanned: number;
}

export interface OldDownloadsResult {
  supported: boolean;
  note?: string;
  items: MediaItem[];
  count: number;
}

export interface DuplicateGroup {
  hash: string | null;
  verified: boolean;
  size: number;
  count: number;
  items: MediaItem[];
  type?: 'similar';
}

export interface DuplicateScanResult {
  groups: DuplicateGroup[];
  scanned: number;
  groupCount: number;
  duplicateFiles: number;
  reclaimableBytes: number;
}

export interface SimilarScanResult {
  groups: DuplicateGroup[];
  scanned: number;
  groupCount: number;
}

export interface ActivityEntry {
  id: number;
  ts: number;
  type: string;
  title: string;
  detail?: string;
}

export interface ScanProgress {
  phase: string;
  done: number;
  total: number;
}

// ------------------------------------------------------------------ guards

function requireNative<T>(mod: T | undefined, name: string): T {
  if (!mod) {
    throw new Error(
      `OptiCore native module "${name}" is unavailable. Rebuild the app.`
    );
  }
  return mod;
}

// ------------------------------------------------------------------ modules

export const db = {
  logActivity: (type: string, title: string, detail?: string): Promise<void> =>
    requireNative(Database, 'Database').logActivity(type, title, detail ?? null),
  getRecentActivity: (limit = 20): Promise<ActivityEntry[]> =>
    requireNative(Database, 'Database').getRecentActivity(limit),
  clearActivity: (): Promise<void> =>
    requireNative(Database, 'Database').clearActivity(),
  setSetting: (key: string, value: string): Promise<void> =>
    requireNative(Database, 'Database').setSetting(key, value),
  getSetting: (key: string): Promise<string | null> =>
    requireNative(Database, 'Database').getSetting(key),
  getAllSettings: (): Promise<Record<string, string>> =>
    requireNative(Database, 'Database').getAllSettings(),
};

export const health = {
  getBattery: (): Promise<BatteryInfo> =>
    requireNative(DeviceHealth, 'DeviceHealth').getBattery(),
  getMemory: (): Promise<MemoryInfo> =>
    requireNative(DeviceHealth, 'DeviceHealth').getMemory(),
  getDeviceInfo: (): Promise<DeviceInfo> =>
    requireNative(DeviceHealth, 'DeviceHealth').getDeviceInfo(),
};

export const storage = {
  getInfo: (): Promise<StorageInfo> =>
    requireNative(Storage, 'Storage').getStorageInfo(),
  checkPermissions: (): Promise<PermissionsState> =>
    requireNative(Storage, 'Storage').checkPermissions(),
  requestPermissions: (
    permissions: string[]
  ): Promise<{ started: boolean }> =>
    requireNative(Storage, 'Storage').requestPermissions(permissions),
  openManageStorageSettings: (): Promise<boolean> =>
    requireNative(Storage, 'Storage').openManageStorageSettings(),
  scanCategories: (): Promise<CategorySummary[]> =>
    requireNative(Storage, 'Storage').scanCategories(),
  getFiles: (options: {
    category: string;
    sortBy?: 'date' | 'size' | 'name';
    descending?: boolean;
    limit?: number;
    minSize?: number;
    maxSize?: number;
    query?: string;
  }): Promise<FileQueryResult> =>
    requireNative(Storage, 'Storage').getFiles(
      options.category,
      options.sortBy ?? 'date',
      options.descending ?? true,
      options.limit ?? 300,
      options.minSize ?? 0,
      options.maxSize ?? 0,
      options.query ?? null
    ),
  getLargeFiles: (minBytes: number, limit = 100): Promise<FileQueryResult> =>
    requireNative(Storage, 'Storage').getLargeFiles(minBytes, limit),
  deleteItems: (uris: string[]): Promise<DeleteResult> =>
    requireNative(Storage, 'Storage').deleteItems(uris),
  requestSystemDelete: (uri: string, mime?: string): Promise<boolean> =>
    requireNative(Storage, 'Storage').requestSystemDelete(uri, mime ?? null),
  openInSystem: (uri: string, mime?: string): Promise<boolean> =>
    requireNative(Storage, 'Storage').openInSystem(uri, mime ?? null),
  openTreePicker: (): Promise<boolean> =>
    requireNative(Storage, 'Storage').openTreePicker(),
  getGrantedTree: (): Promise<TreeState> =>
    requireNative(Storage, 'Storage').getGrantedTree(),
  clearGrantedTree: (): Promise<boolean> =>
    requireNative(Storage, 'Storage').clearGrantedTree(),
  deleteTreeDocument: (treeUri: string, documentId: string): Promise<boolean> =>
    requireNative(Storage, 'Storage').deleteTreeDocument(treeUri, documentId),
};

export const duplicates = {
  scanDuplicates: (options: {
    minBytes?: number;
    maxBytes?: number;
    maxHashBytes?: number;
    includeVideos?: boolean;
    includeAudio?: boolean;
  }): Promise<DuplicateScanResult> =>
    requireNative(Duplicates, 'Duplicates').scanDuplicates(
      options.minBytes ?? 0,
      options.maxBytes ?? 0,
      options.maxHashBytes ?? 134217728,
      options.includeVideos ?? true,
      options.includeAudio ?? true
    ),
  scanSimilarImages: (options: {
    limit?: number;
    threshold?: number;
    minBytes?: number;
  }): Promise<SimilarScanResult> =>
    requireNative(Duplicates, 'Duplicates').scanSimilarImages(
      options.limit ?? 1500,
      options.threshold ?? 10,
      options.minBytes ?? 0
    ),
  hashFile: (uri: string, maxBytes = 134217728): Promise<string | null> =>
    requireNative(Duplicates, 'Duplicates').hashFile(uri, maxBytes),
};

export const junk = {
  getAppCache: (): Promise<AppCacheInfo> =>
    requireNative(Junk, 'Junk').getAppCache(),
  cleanAppCache: (): Promise<{ freedBytes: number }> =>
    requireNative(Junk, 'Junk').cleanAppCache(),
  findEmptyFolders: (limit = 500): Promise<EmptyFolderScan> =>
    requireNative(Junk, 'Junk').findEmptyFolders(limit),
  getOldDownloads: (days = 90, limit = 300): Promise<OldDownloadsResult> =>
    requireNative(Junk, 'Junk').getOldDownloads(days, limit),
};

export const apps = {
  getInstalledApps: (includeSystem: boolean): Promise<InstalledApp[]> =>
    requireNative(Apps, 'Apps').getInstalledApps(includeSystem),
  getIcon: (packageName: string): Promise<{ path: string } | null> =>
    requireNative(Apps, 'Apps').getIcon(packageName),
  hasUsageAccess: (): Promise<boolean> =>
    requireNative(Apps, 'Apps').hasUsageAccess(),
  openUsageAccessSettings: (): Promise<boolean> =>
    requireNative(Apps, 'Apps').openUsageAccessSettings(),
  getPackageStorage: (packageName: string): Promise<PackageStorage> =>
    requireNative(Apps, 'Apps').getPackageStorage(packageName),
  openApp: (packageName: string): Promise<boolean> =>
    requireNative(Apps, 'Apps').openApp(packageName),
  openAppSettings: (packageName: string): Promise<boolean> =>
    requireNative(Apps, 'Apps').openAppSettings(packageName),
  uninstallApp: (packageName: string): Promise<boolean> =>
    requireNative(Apps, 'Apps').uninstallApp(packageName),
};

/** Scan progress events emitted by the native duplicate scanner. */
export const scanEvents =
  Platform.OS === 'android'
    ? new NativeEventEmitter(requireNative(Database, 'Database'))
    : ({
        addListener: () => ({ remove: () => {} }),
      } as unknown as NativeEventEmitter);

export default { db, health, storage, duplicates, junk, apps, scanEvents };
