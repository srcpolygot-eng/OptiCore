/**
 * Unified dashboard: storage overview, RAM, battery, cleanup opportunities,
 * module shortcuts, Smart Scan and recent activity (SQLite-backed).
 */
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  Pressable,
  View,
} from 'react-native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import {
  Card,
  Screen,
  SectionHeader,
  StatTile,
  Banner,
} from '../components/Primitives';
import { RingProgress, SegmentBar } from '../components/Progress';
import { ScanButton } from '../components/Dialogs';
import {
  AppsIcon,
  AudioIcon,
  ChevronIcon,
  DocumentIcon,
  HealthIcon,
  ImageIcon,
  SettingsIcon,
  SparkIcon,
  StorageIcon,
  VideoIcon,
  DuplicatesIcon,
  JunkIcon,
} from '../components/Icons';
import {
  db,
  duplicates as duplicatesNative,
  health,
  junk,
  storage,
  type ActivityEntry,
  type BatteryInfo,
  type CategorySummary,
  type DeviceInfo,
  type MemoryInfo,
  type StorageInfo,
} from '../native/OptiCore';
import {
  BATTERY_STATUS_LABELS,
  THERMAL_LABELS,
  categoryLabel,
  formatBytes,
  formatPercent,
  relativeTime,
} from '../utils/format';
import type { RootStackParamList, TabParamList } from '../navigation/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList>,
  NativeStackScreenProps<RootStackParamList>
>;

const CATEGORY_COLORS: Record<string, string> = {
  images: '#4C8DFF',
  videos: '#9B6DFF',
  audio: '#3DDC97',
  documents: '#FFB454',
};

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  images: <ImageIcon size={20} />,
  videos: <VideoIcon size={20} />,
  audio: <AudioIcon size={20} />,
  documents: <DocumentIcon size={20} />,
};

const LARGE_FILE_THRESHOLD = 100 * 1024 * 1024; // 100 MB

export default function DashboardScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [memory, setMemory] = useState<MemoryInfo | null>(null);
  const [battery, setBattery] = useState<BatteryInfo | null>(null);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);
  const [appCacheBytes, setAppCacheBytes] = useState<number | null>(null);
  const [oldDownloadCount, setOldDownloadCount] = useState<number | null>(null);
  const [oldDownloadBytes, setOldDownloadBytes] = useState<number>(0);
  const [largeFileCount, setLargeFileCount] = useState<number | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanStep, setScanStep] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadQuick = useCallback(async () => {
    const [s, m, b, d] = await Promise.all([
      storage.getInfo().catch(() => null),
      health.getMemory().catch(() => null),
      health.getBattery().catch(() => null),
      health.getDeviceInfo().catch(() => null),
    ]);
    setStorageInfo(s);
    setMemory(m);
    setBattery(b);
    setDeviceInfo(d);
  }, []);

  const loadActivity = useCallback(async () => {
    const rows = await db.getRecentActivity(5).catch(() => []);
    setActivity(rows ?? []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadQuick();
      loadActivity();
    }, [loadQuick, loadActivity])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadQuick();
      const [cats, cache, downloads, large] = await Promise.all([
        storage.scanCategories().catch(() => []),
        junk.getAppCache().catch(() => null),
        junk.getOldDownloads(90, 300).catch(() => null),
        storage.getLargeFiles(LARGE_FILE_THRESHOLD, 1).catch(() => null),
      ]);
      setCategories(cats ?? []);
      setAppCacheBytes(cache?.bytes ?? null);
      setOldDownloadCount(downloads?.count ?? null);
      setOldDownloadBytes(
        (downloads?.items ?? []).reduce((sum, i) => sum + (i.size ?? 0), 0)
      );
      if (large) setLargeFileCount(large.count);
      await loadActivity();
    } finally {
      setRefreshing(false);
    }
  }, [loadQuick, loadActivity]);

  /** Smart Scan: real sequential scans across the modules, logged to SQLite. */
  const runSmartScan = useCallback(async () => {
    if (scanning) return;
    setScanning(true);
    setScanError(null);
    try {
      setScanStep('Reading storage…');
      const [info, cats, cache] = await Promise.all([
        storage.getInfo(),
        storage.scanCategories(),
        junk.getAppCache(),
      ]);
      setStorageInfo(info);
      setCategories(cats);
      setAppCacheBytes(cache.bytes);

      setScanStep('Finding large files…');
      const large = await storage.getLargeFiles(LARGE_FILE_THRESHOLD, 200);
      setLargeFileCount(large.count);

      setScanStep('Checking old downloads…');
      const downloads = await junk.getOldDownloads(90, 300);
      setOldDownloadCount(downloads.count);
      setOldDownloadBytes(
        downloads.items.reduce((sum, i) => sum + (i.size ?? 0), 0)
      );

      setScanStep('Checking for duplicates…');
      const dupes = await duplicatesNative
        .scanDuplicates({ includeVideos: true, includeAudio: true })
        .catch(() => null);

      const summary = [
        `Media: ${formatBytes(cats.reduce((s, c) => s + c.bytes, 0))}`,
        dupes
          ? `Duplicates: ${dupes.duplicateFiles} files (${formatBytes(dupes.reclaimableBytes)})`
          : 'Duplicates: scan skipped',
        `Junk cache: ${formatBytes(cache.bytes)}`,
      ].join(' · ');

      await db
        .logActivity('scan', 'Smart Scan completed', summary)
        .catch(() => {});
      await loadActivity();
      await loadQuick();
    } catch (e) {
      setScanError(e instanceof Error ? e.message : 'Smart Scan failed');
    } finally {
      setScanning(false);
      setScanStep('');
    }
  }, [scanning, loadQuick, loadActivity]);

  const usedBytes = storageInfo ? storageInfo.totalBytes - storageInfo.availableBytes : 0;
  const usedPercent =
    storageInfo && storageInfo.totalBytes > 0
      ? (usedBytes / storageInfo.totalBytes) * 100
      : 0;
  const ramUsed = memory ? memory.totalMem - memory.availMem : 0;
  const ramPercent = memory && memory.totalMem > 0 ? (ramUsed / memory.totalMem) * 100 : 0;

  const cleanupItems: { label: string; value: string; go: keyof TabParamList | 'Health' }[] = [];
  if (appCacheBytes !== null && appCacheBytes > 0) {
    cleanupItems.push({
      label: 'OptiCore cache',
      value: formatBytes(appCacheBytes),
      go: 'Junk',
    });
  }
  if (oldDownloadCount !== null && oldDownloadCount > 0) {
    cleanupItems.push({
      label: `Downloads older than 90 days (${oldDownloadCount})`,
      value: formatBytes(oldDownloadBytes),
      go: 'Junk',
    });
  }
  if (largeFileCount !== null && largeFileCount > 0) {
    cleanupItems.push({
      label: `Large files over 100 MB (${largeFileCount}+)`,
      value: 'Review',
      go: 'Storage',
    });
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.brand, { color: colors.text }]}>
              Opti<Text style={{ color: colors.accent }}>Core</Text>
            </Text>
            <Text style={[styles.tagline, { color: colors.textMuted }]}>
              {deviceInfo
                ? `${deviceInfo.manufacturer} ${deviceInfo.model} · Android ${deviceInfo.androidVersion}`
                : 'Device care, done right'}
            </Text>
          </View>
          <Pressable
            onPress={() => navigation.navigate('Settings')}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            hitSlop={10}
            style={styles.iconButton}
          >
            <SettingsIcon size={24} color={colors.textMuted} />
          </Pressable>
        </View>

        {scanError ? (
          <Banner tone="danger" title="Scan problem" message={scanError} />
        ) : null}

        {/* Smart Scan */}
        <View style={styles.scanWrap}>
          <ScanButton scanning={scanning} onPress={runSmartScan} />
          {scanning ? (
            <View style={styles.scanSide}>
              <ActivityIndicator color={colors.accentAlt} />
              <Text style={[styles.scanStep, { color: colors.textMuted }]}>
                {scanStep}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Storage */}
        <SectionHeader
          title="Storage"
          subtitle={
            storageInfo
              ? `${formatBytes(storageInfo.availableBytes)} free of ${formatBytes(storageInfo.totalBytes)}`
              : 'Reading volume…'
          }
          right={
            <Pressable
              onPress={() => navigation.navigate('Storage')}
              accessibilityRole="button"
              hitSlop={8}
            >
              <Text style={[styles.link, { color: colors.accent }]}>Analyze</Text>
            </Pressable>
          }
        />
        <Card>
          <View style={styles.storageRow}>
            <RingProgress
              percent={usedPercent}
              centerLabel={formatPercent(usedPercent)}
              centerDetail="used"
            />
            <View style={{ flex: 1, gap: 8 }}>
              <StatTile
                label="TOTAL"
                value={formatBytes(storageInfo?.totalBytes)}
                style={{ minWidth: 0 }}
              />
              <StatTile
                label="USED"
                value={formatBytes(storageInfo ? usedBytes : undefined)}
                tone="accentAlt"
                style={{ minWidth: 0 }}
              />
              <StatTile
                label="AVAILABLE"
                value={formatBytes(storageInfo?.availableBytes)}
                tone="success"
                style={{ minWidth: 0 }}
              />
            </View>
          </View>
          {categories.length > 0 ? (
            <View style={{ marginTop: 14 }}>
              <SegmentBar
                total={storageInfo?.totalBytes ?? 0}
                segments={categories.map((c) => ({
                  value: c.bytes,
                  color: CATEGORY_COLORS[c.category] ?? colors.textFaint,
                  label: c.category,
                }))}
              />
              <View style={styles.legend}>
                {categories.map((c) => (
                  <View key={c.category} style={styles.legendItem}>
                    <View
                      style={[
                        styles.legendDot,
                        { backgroundColor: CATEGORY_COLORS[c.category] ?? colors.textFaint },
                      ]}
                    />
                    <Text style={[styles.legendText, { color: colors.textMuted }]}>
                      {categoryLabel(c.category)} {formatBytes(c.bytes)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </Card>

        {/* RAM + Battery */}
        <View style={styles.twoCol}>
          <Card style={styles.colCard}>
            <Text style={[styles.cardTitle, { color: colors.textMuted }]}>RAM</Text>
            <Text style={[styles.bigValue, { color: colors.text }]}>
              {formatPercent(ramPercent)}
            </Text>
            <Text style={[styles.cardSub, { color: colors.textMuted }]}>
              {formatBytes(ramUsed)} of {formatBytes(memory?.totalMem)} in use
            </Text>
            <SegmentBar
              total={memory?.totalMem ?? 1}
              segments={[{ value: ramUsed, color: colors.accent }]}
              height={8}
            />
            {memory?.lowMemory ? (
              <Text style={[styles.warnText, { color: colors.warning }]}>
                System reports low memory
              </Text>
            ) : null}
          </Card>
          <Card style={styles.colCard}>
            <Text style={[styles.cardTitle, { color: colors.textMuted }]}>BATTERY</Text>
            <Text style={[styles.bigValue, { color: colors.text }]}>
              {battery?.present ? formatPercent(battery.percent) : '—'}
            </Text>
            <Text style={[styles.cardSub, { color: colors.textMuted }]}>
              {battery?.present
                ? [
                    BATTERY_STATUS_LABELS[battery.status ?? 5] ?? 'Unknown',
                    (battery.temperatureC ?? -1) >= 0
                      ? `${battery.temperatureC?.toFixed(1)}°C`
                      : null,
                    battery.thermalStatus !== undefined && battery.thermalStatus >= 0
                      ? `Thermal: ${THERMAL_LABELS[battery.thermalStatus]}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : 'No battery data'}
            </Text>
            <SegmentBar
              total={100}
              segments={[
                {
                  value: battery?.present ? Math.max(0, battery.percent ?? 0) : 0,
                  color:
                    (battery?.percent ?? 0) > 20 ? colors.success : colors.danger,
                },
              ]}
              height={8}
            />
          </Card>
        </View>

        {/* Cleanup opportunities */}
        <SectionHeader title="Cleanup opportunities" />
        <Card>
          {cleanupItems.length === 0 ? (
            <Text style={[styles.muted, { color: colors.textMuted }]}>
              Pull to refresh or run a Smart Scan to find cleanup opportunities.
            </Text>
          ) : (
            cleanupItems.map((item) => (
              <Pressable
                key={item.label}
                onPress={() => navigation.navigate(item.go)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.cleanupRow,
                  { opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <SparkIcon size={18} color={colors.warning} />
                <Text
                  style={[styles.cleanupLabel, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
                <Text style={[styles.cleanupValue, { color: colors.accentAlt }]}>
                  {item.value}
                </Text>
                <ChevronIcon size={16} color={colors.textFaint} />
              </Pressable>
            ))
          )}
        </Card>

        {/* Module shortcuts */}
        <SectionHeader title="Modules" />
        <View style={styles.grid}>
          {(
            [
              { key: 'Storage', label: 'Storage', icon: <StorageIcon size={26} color="#4C8DFF" />, color: '#4C8DFF' },
              { key: 'Duplicates', label: 'Duplicates', icon: <DuplicatesIcon size={26} color="#9B6DFF" />, color: '#9B6DFF' },
              { key: 'Junk', label: 'Junk', icon: <JunkIcon size={26} color="#3DDC97" />, color: '#3DDC97' },
              { key: 'Apps', label: 'Apps', icon: <AppsIcon size={26} color="#FFB454" />, color: '#FFB454' },
            ] as const
          ).map((mod) => (
            <Pressable
              key={mod.key}
              onPress={() => navigation.navigate(mod.key)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.gridTile,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <View
                style={[
                  styles.gridIconWrap,
                  { backgroundColor: `${mod.color}22` },
                ]}
              >
                {mod.icon}
              </View>
              <Text style={[styles.gridLabel, { color: colors.text }]}>
                {mod.label}
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => navigation.navigate('Health')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.gridTile,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <View
              style={[styles.gridIconWrap, { backgroundColor: `${colors.danger}22` }]}
            >
              <HealthIcon size={26} color={colors.danger} />
            </View>
            <Text style={[styles.gridLabel, { color: colors.text }]}>Health</Text>
          </Pressable>
        </View>

        {/* Recent activity */}
        <SectionHeader
          title="Recent activity"
          right={
            activity.length > 0 ? (
              <Pressable
                onPress={() =>
                  db.clearActivity().then(loadActivity).catch(() => {})
                }
                accessibilityRole="button"
                hitSlop={8}
              >
                <Text style={[styles.link, { color: colors.textMuted }]}>Clear</Text>
              </Pressable>
            ) : undefined
          }
        />
        <Card>
          {activity.length === 0 ? (
            <Text style={[styles.muted, { color: colors.textMuted }]}>
              No activity yet. Scans and cleanups you run are recorded here.
            </Text>
          ) : (
            activity.map((entry) => (
              <View key={String(entry.id)} style={styles.activityRow}>
                <View
                  style={[styles.activityDot, { backgroundColor: colors.accent }]}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.activityTitle, { color: colors.text }]}>
                    {entry.title}
                  </Text>
                  {entry.detail ? (
                    <Text
                      style={[styles.activityDetail, { color: colors.textMuted }]}
                      numberOfLines={2}
                    >
                      {entry.detail}
                    </Text>
                  ) : null}
                </View>
                <Text style={[styles.activityTime, { color: colors.textFaint }]}>
                  {relativeTime(entry.ts)}
                </Text>
              </View>
            ))
          )}
        </Card>

        <View style={{ height: 24 }} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 18, paddingBottom: 10 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  brand: { fontSize: 28, fontWeight: '900', letterSpacing: 0.4 },
  tagline: { fontSize: 12.5, marginTop: 2 },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanWrap: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  scanSide: {
    flex: 1,
    marginLeft: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  scanStep: { fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
  link: { fontSize: 13.5, fontWeight: '700' },
  storageRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  twoCol: { flexDirection: 'row', gap: 12 },
  colCard: { flex: 1, marginBottom: 14 },
  cardTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  bigValue: { fontSize: 26, fontWeight: '900', marginTop: 4 },
  cardSub: { fontSize: 11.5, marginBottom: 10, lineHeight: 16 },
  warnText: { fontSize: 11.5, marginTop: 8, fontWeight: '600' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11 },
  cleanupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  cleanupLabel: { flex: 1, fontSize: 13, fontWeight: '600' },
  cleanupValue: { fontSize: 13, fontWeight: '800' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 8,
  },
  gridTile: {
    width: '31%',
    flexGrow: 1,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  gridIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridLabel: { fontSize: 12, fontWeight: '700' },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  activityDot: { width: 7, height: 7, borderRadius: 4 },
  activityTitle: { fontSize: 13, fontWeight: '600' },
  activityDetail: { fontSize: 11.5, marginTop: 1, lineHeight: 16 },
  activityTime: { fontSize: 11 },
  muted: { fontSize: 13, lineHeight: 19 },
});
