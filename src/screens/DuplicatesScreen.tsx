/**
 * Duplicate File Cleaner.
 *
 * Exact duplicates via size grouping + streaming SHA-256 verification;
 * optional visually-similar image detection via perceptual dHash.
 * Deletion is always selective and confirmed — the UI recommends keeping
 * the oldest copy of each group.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import {
  Banner,
  Card,
  Chip,
  ChipRow,
  EmptyState,
  PrimaryButton,
  Screen,
  SectionHeader,
  StatTile,
} from '../components/Primitives';
import { LinearProgress } from '../components/Progress';
import { ConfirmDialog } from '../components/Dialogs';
import { FileRow } from '../components/FileRow';
import { ChevronIcon, DuplicatesIcon, ShieldIcon } from '../components/Icons';
import {
  db,
  duplicates as duplicatesNative,
  scanEvents,
  storage,
  type DuplicateGroup,
  type ScanProgress,
} from '../native/OptiCore';
import { formatBytes, isImage } from '../utils/format';

type ScanMode = 'exact' | 'similar';

const MIN_SIZES = [
  { label: 'Any size', bytes: 0 },
  { label: '≥ 100 KB', bytes: 100 * 1024 },
  { label: '≥ 1 MB', bytes: 1024 * 1024 },
];

const THRESHOLDS = [
  { label: 'Strict (5)', value: 5 },
  { label: 'Balanced (10)', value: 10 },
  { label: 'Loose (16)', value: 16 },
];

export default function DuplicatesScreen() {
  const { colors } = useTheme();
  const [mode, setMode] = useState<ScanMode>('exact');
  const [includeVideos, setIncludeVideos] = useState(true);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [minSize, setMinSize] = useState(0);
  const [threshold, setThreshold] = useState(10);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [groups, setGroups] = useState<DuplicateGroup[]>([]);
  const [summary, setSummary] = useState<{
    scanned: number;
    groupCount: number;
    duplicateFiles?: number;
    reclaimableBytes?: number;
  } | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Native scan progress events.
  useEffect(() => {
    const sub = scanEvents.addListener('OptiCoreScanProgress', (payload: unknown) => {
      if (payload && typeof payload === 'object') {
        setProgress(payload as ScanProgress);
      }
    });
    return () => sub.remove();
  }, []);

  const runScan = useCallback(async () => {
    setScanning(true);
    setError(null);
    setGroups([]);
    setSummary(null);
    setSelected(new Set());
    setExpanded(null);
    setProgress({ phase: 'start', done: 0, total: 0 });
    try {
      if (mode === 'similar') {
        const res = await duplicatesNative.scanSimilarImages({
          limit: 1500,
          threshold,
          minBytes: minSize,
        });
        setGroups(res.groups ?? []);
        setSummary({ scanned: res.scanned, groupCount: res.groupCount });
        await db
          .logActivity(
            'scan',
            'Similar-image scan completed',
            `${res.groupCount} similar group(s) among ${res.scanned} images`
          )
          .catch(() => {});
      } else {
        const res = await duplicatesNative.scanDuplicates({
          minBytes: minSize,
          includeVideos,
          includeAudio,
        });
        setGroups(res.groups ?? []);
        setSummary({
          scanned: res.scanned,
          groupCount: res.groupCount,
          duplicateFiles: res.duplicateFiles,
          reclaimableBytes: res.reclaimableBytes,
        });
        await db
          .logActivity(
            'scan',
            'Duplicate scan completed',
            `${res.duplicateFiles} duplicate file(s), ${formatBytes(res.reclaimableBytes)} reclaimable`
          )
          .catch(() => {});
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setScanning(false);
      setProgress(null);
    }
  }, [mode, includeVideos, includeAudio, minSize, threshold]);

  const toggleSelect = (uri: string, next: boolean) => {
    setSelected((prev) => {
      const copy = new Set(prev);
      if (next) copy.add(uri);
      else copy.delete(uri);
      return copy;
    });
  };

  /** Keeps the oldest item of each group selected-for-deletion inverted:
   *  selects every non-oldest item — the safe default recommendation. */
  const selectAllExceptOldest = useCallback(() => {
    const next = new Set<string>();
    for (const group of groups) {
      const sorted = [...group.items].sort(
        (a, b) => (a.dateAdded ?? 0) - (b.dateAdded ?? 0)
      );
      sorted.slice(1).forEach((item) => next.add(item.uri));
    }
    setSelected(next);
  }, [groups]);

  const confirmDelete = useCallback(async () => {
    setDeleting(true);
    try {
      const uris = Array.from(selected);
      const result = await storage.deleteItems(uris);
      setSelected(new Set());
      setConfirming(false);
      setExpanded(null);
      await db
        .logActivity(
          'cleanup',
          `Removed ${result.deleted} duplicate file${result.deleted === 1 ? '' : 's'}`,
          result.failed > 0 ? `${result.failed} need system confirmation` : undefined
        )
        .catch(() => {});
      // Re-scan so the UI reflects reality.
      await runScan();
      if (result.failed > 0) {
        setError(
          `${result.failed} file(s) could not be removed directly. Android scoped storage requires the system delete dialog for files owned by other apps.`
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setDeleting(false);
    }
  }, [selected, runScan]);

  const progressValue =
    progress && progress.total > 0 ? progress.done / progress.total : 0;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.screenTitle, { color: colors.text }]}>
          Duplicate Cleaner
        </Text>
        <Text style={[styles.screenSub, { color: colors.textMuted }]}>
          {mode === 'exact'
            ? 'Exact matches verified with SHA-256 cryptographic hashes.'
            : 'Visually similar photos via perceptual dHash comparison.'}
        </Text>

        {error ? (
          <Banner tone="warning" title="Notice" message={error} />
        ) : null}

        <Card>
          <ChipRow>
            <Chip
              label="Exact duplicates"
              active={mode === 'exact'}
              onPress={() => setMode('exact')}
            />
            <Chip
              label="Similar images"
              active={mode === 'similar'}
              onPress={() => setMode('similar')}
            />
          </ChipRow>

          {mode === 'exact' ? (
            <ChipRow>
              <Chip
                label="Videos"
                active={includeVideos}
                onPress={() => setIncludeVideos((v) => !v)}
              />
              <Chip
                label="Audio"
                active={includeAudio}
                onPress={() => setIncludeAudio((v) => !v)}
              />
            </ChipRow>
          ) : (
            <ChipRow>
              {THRESHOLDS.map((t) => (
                <Chip
                  key={t.value}
                  label={t.label}
                  active={threshold === t.value}
                  onPress={() => setThreshold(t.value)}
                />
              ))}
            </ChipRow>
          )}

          <ChipRow>
            {MIN_SIZES.map((s) => (
              <Chip
                key={s.bytes}
                label={s.label}
                active={minSize === s.bytes}
                onPress={() => setMinSize(s.bytes)}
              />
            ))}
          </ChipRow>

          <PrimaryButton
            label={scanning ? 'Scanning…' : 'Scan for duplicates'}
            onPress={runScan}
            loading={scanning}
          />
          {scanning && progress ? (
            <View>
              <LinearProgress progress={progressValue} color={colors.accentAlt} />
              <Text style={[styles.progressText, { color: colors.textMuted }]}>
                {progress.phase === 'hash'
                  ? `Hashing ${progress.done}/${progress.total} candidates…`
                  : progress.phase === 'collect'
                  ? `Collected ${progress.total} media items…`
                  : 'Working…'}
              </Text>
            </View>
          ) : null}
        </Card>

        <Banner
          tone="info"
          title="Your files stay yours"
          message="OptiCore never deletes anything automatically. Selection, confirmation and the final removal are always yours."
        />

        {summary ? (
          <View style={styles.statsRow}>
            <StatTile
              label="SCANNED"
              value={String(summary.scanned)}
              style={{ flex: 1 }}
            />
            <StatTile
              label="GROUPS"
              value={String(summary.groupCount)}
              tone="accentAlt"
              style={{ flex: 1 }}
            />
            {summary.duplicateFiles !== undefined ? (
              <StatTile
                label="RECLAIMABLE"
                value={formatBytes(summary.reclaimableBytes ?? 0)}
                tone="success"
                style={{ flex: 1.2 }}
              />
            ) : null}
          </View>
        ) : null}

        {groups.length > 0 ? (
          <>
            <SectionHeader
              title="Duplicate groups"
              right={
                <Pressable
                  onPress={selectAllExceptOldest}
                  accessibilityRole="button"
                  hitSlop={8}
                >
                  <Text style={[styles.link, { color: colors.accent }]}>
                    Select all but oldest
                  </Text>
                </Pressable>
              }
            />
            {groups.map((group, index) => {
              const isOpen = expanded === index;
              const groupSelected = group.items.filter((i) =>
                selected.has(i.uri)
              ).length;
              return (
                <Card key={`${group.hash ?? 'similar'}-${index}`} padded={false}>
                  <Pressable
                    onPress={() => setExpanded(isOpen ? null : index)}
                    accessibilityRole="button"
                    style={styles.groupHeader}
                  >
                    <View style={styles.thumbStrip}>
                      {group.items.slice(0, 3).map((item, i) =>
                        isImage(item) ? (
                          <Image
                            key={item.uri}
                            source={{ uri: item.uri }}
                            style={[
                              styles.thumb,
                              { backgroundColor: colors.surfaceAlt, marginLeft: i === 0 ? 0 : -10 },
                            ]}
                          />
                        ) : (
                          <View
                            key={item.uri}
                            style={[
                              styles.thumb,
                              styles.thumbPlaceholder,
                              { backgroundColor: colors.surfaceAlt, marginLeft: i === 0 ? 0 : -10 },
                            ]}
                          >
                            <DuplicatesIcon size={16} color={colors.textMuted} />
                          </View>
                        )
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.groupTitle, { color: colors.text }]}>
                        {group.count} copies · {formatBytes(group.size)} each
                      </Text>
                      <Text style={[styles.groupSub, { color: colors.textMuted }]}>
                        {group.type === 'similar'
                          ? 'Visually similar (dHash)'
                          : group.verified
                          ? 'SHA-256 verified identical'
                          : 'Size match — too large to hash'}
                        {groupSelected > 0 ? ` · ${groupSelected} selected` : ''}
                      </Text>
                    </View>
                    <ChevronIcon
                      size={18}
                      color={colors.textFaint}
                      style={isOpen ? styles.chevronOpen : undefined}
                    />
                  </Pressable>
                  {isOpen ? (
                    <View style={styles.groupItems}>
                      {group.items.map((item) => (
                        <FileRow
                          key={item.uri}
                          item={item}
                          selected={selected.has(item.uri)}
                          onSelect={(next) => toggleSelect(item.uri, next)}
                          subtitle={
                            item.dateAdded
                              ? `Added ${new Date(item.dateAdded * 1000).toLocaleDateString()}`
                              : undefined
                          }
                        />
                      ))}
                    </View>
                  ) : null}
                </Card>
              );
            })}
          </>
        ) : groups.length === 0 && summary ? (
          <EmptyState
            icon={<ShieldIcon size={42} color={colors.success} />}
            title="No duplicates found"
            message={
              mode === 'similar'
                ? 'No visually similar images matched your threshold.'
                : 'No exact duplicate groups were detected in the scanned range.'
            }
          />
        ) : !scanning && !summary ? (
          <EmptyState
            icon={<DuplicatesIcon size={42} color={colors.accent} />}
            title="Ready to scan"
            message={
              mode === 'exact'
                ? 'Scan your photos, videos and audio for exact duplicates. Large files are skipped by the hasher to keep the scan fast.'
                : 'Scan your gallery for visually similar photos (bursts, edited copies).'
            }
            actionLabel="Start scan"
            onAction={runScan}
          />
        ) : null}

        <View style={{ height: 90 }} />
      </ScrollView>

      {selected.size > 0 ? (
        <View
          style={[
            styles.bottomBar,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.bottomText, { color: colors.text }]}>
            {selected.size} file{selected.size === 1 ? '' : 's'} selected
          </Text>
          <PrimaryButton
            label="Delete selected…"
            variant="danger"
            onPress={() => setConfirming(true)}
            style={{ minWidth: 170 }}
          />
        </View>
      ) : null}

      <ConfirmDialog
        visible={confirming}
        title={`Delete ${selected.size} file${selected.size === 1 ? '' : 's'}?`}
        message="The selected duplicates will be permanently removed. The oldest copy of each group was kept automatically when you used 'Select all but oldest'."
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setConfirming(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 18, paddingBottom: 20 },
  screenTitle: { fontSize: 24, fontWeight: '900' },
  screenSub: { fontSize: 12.5, marginTop: 4, marginBottom: 14, lineHeight: 18 },
  progressText: { fontSize: 11.5, marginTop: 6 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 6 },
  link: { fontSize: 13, fontWeight: '700' },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
    minHeight: 64,
  },
  thumbStrip: { flexDirection: 'row', alignItems: 'center' },
  thumb: { width: 40, height: 40, borderRadius: 10 },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  groupTitle: { fontSize: 13.5, fontWeight: '700' },
  groupSub: { fontSize: 11.5, marginTop: 2 },
  groupItems: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    paddingTop: 2,
  },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bottomText: { flex: 1, fontSize: 13.5, fontWeight: '700' },
});
