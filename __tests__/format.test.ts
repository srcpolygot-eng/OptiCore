/**
 * Unit tests for the pure formatting helpers used across OptiCore.
 */
import {
  BATTERY_STATUS_LABELS,
  PLUGGED_LABELS,
  THERMAL_LABELS,
  categoryLabel,
  formatBytes,
  formatDate,
  formatDuration,
  formatPercent,
  isImage,
  isVideo,
  relativeTime,
} from '../src/utils/format';

describe('formatBytes', () => {
  it('returns an em dash for missing values', () => {
    expect(formatBytes(undefined)).toBe('—');
    expect(formatBytes(Number.NaN)).toBe('—');
    expect(formatBytes(-5)).toBe('—');
  });
  it('formats raw bytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1023)).toBe('1023 B');
  });
  it('formats each unit', () => {
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytes(3.5 * 1024 * 1024 * 1024)).toBe('3.5 GB');
    expect(formatBytes(2 * 1024 * 1024 * 1024 * 1024)).toBe('2.0 TB');
  });
  it('drops decimals for large values', () => {
    expect(formatBytes(350 * 1024)).toBe('350 KB');
  });
});

describe('formatPercent', () => {
  it('formats with default precision', () => {
    expect(formatPercent(42.6)).toBe('43%');
    expect(formatPercent(42.44, 1)).toBe('42.4%');
    expect(formatPercent(undefined)).toBe('—');
  });
});

describe('formatDuration', () => {
  it('formats hours, minutes and seconds', () => {
    expect(formatDuration(3_661_000)).toBe('1h 1m');
    expect(formatDuration(61_000)).toBe('1m 1s');
    expect(formatDuration(500)).toBe('0s');
    expect(formatDuration(undefined)).toBe('—');
  });
});

describe('relativeTime', () => {
  it('handles the recent past', () => {
    expect(relativeTime(Date.now())).toBe('just now');
    expect(relativeTime(Date.now() - 5 * 60_000)).toBe('5m ago');
    expect(relativeTime(Date.now() - 2 * 3_600_000)).toBe('2h ago');
    expect(relativeTime(Date.now() - 3 * 86_400_000)).toBe('3d ago');
  });
  it('handles missing timestamps', () => {
    expect(relativeTime(undefined)).toBe('—');
  });
});

describe('formatDate', () => {
  it('accepts unix seconds and milliseconds', () => {
    const seconds = 1_700_000_000;
    const fromSeconds = formatDate(seconds);
    const fromMillis = formatDate(seconds * 1000);
    expect(fromSeconds).toBe(fromMillis);
    expect(fromSeconds).toContain(String(new Date(seconds * 1000).getFullYear()));
  });
});

describe('media helpers', () => {
  it('detects image and video mime types', () => {
    expect(isImage({ mime: 'image/png' })).toBe(true);
    expect(isImage({ mime: 'video/mp4' })).toBe(false);
    expect(isVideo({ mime: 'video/mp4' })).toBe(true);
    expect(isImage(undefined)).toBe(false);
  });
  it('labels categories', () => {
    expect(categoryLabel('images')).toBe('Images');
    expect(categoryLabel('documents')).toBe('Documents');
    expect(categoryLabel('other')).toBe('other');
  });
  it('has label tables for battery and thermal states', () => {
    expect(BATTERY_STATUS_LABELS[1]).toBe('Charging');
    expect(PLUGGED_LABELS[2]).toBe('USB');
    expect(THERMAL_LABELS[0]).toBe('None');
    expect(THERMAL_LABELS[5]).toBe('Emergency shutdown');
  });
});
