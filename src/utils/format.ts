/** Formatting helpers shared across screens. */

export function formatBytes(bytes?: number, decimals = 1): string {
  if (bytes === undefined || bytes === null || Number.isNaN(bytes)) return '—';
  if (bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 100 ? 0 : decimals)} ${units[unit]}`;
}

export function formatPercent(value?: number, decimals = 0): string {
  if (value === undefined || value === null || Number.isNaN(value)) return '—';
  return `${value.toFixed(decimals)}%`;
}

export function formatDuration(ms?: number): string {
  if (!ms || ms < 0) return '—';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function relativeTime(timestampMs?: number): string {
  if (!timestampMs) return '—';
  const diff = Date.now() - timestampMs;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestampMs).toLocaleDateString();
}

export function formatDate(timestampMs?: number): string {
  if (!timestampMs) return '—';
  // MediaStore dates are unix seconds.
  const ms = timestampMs < 1e12 ? timestampMs * 1000 : timestampMs;
  return new Date(ms).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function isImage(item?: { mime?: string }): boolean {
  return !!item?.mime?.startsWith('image/');
}

export function isVideo(item?: { mime?: string }): boolean {
  return !!item?.mime?.startsWith('video/');
}

export function categoryLabel(category: string): string {
  switch (category) {
    case 'images':
      return 'Images';
    case 'videos':
      return 'Videos';
    case 'audio':
      return 'Audio';
    case 'documents':
      return 'Documents';
    default:
      return category;
  }
}

export const THERMAL_LABELS: Record<number, string> = {
  0: 'None',
  1: 'Light',
  2: 'Moderate',
  3: 'Serious',
  4: 'Critical',
  5: 'Emergency shutdown',
};

export const BATTERY_STATUS_LABELS: Record<number, string> = {
  1: 'Charging',
  2: 'Discharging',
  3: 'Not charging',
  4: 'Full',
  5: 'Unknown',
};

export const PLUGGED_LABELS: Record<number, string> = {
  0: 'Unplugged',
  1: 'AC charger',
  2: 'USB',
  4: 'Wireless',
};
