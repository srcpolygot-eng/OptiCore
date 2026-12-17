/**
 * Smart Storage Analyzer.
 *
 * Real storage APIs only: StatFs volume stats and MediaStore scans.
 * Deletion is always user-confirmed; files the app cannot remove through
 * MediaStore fall back to the system delete dialog (scoped-storage safe).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme, type ThemeColors } from '../theme/ThemeContext';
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
import { RingProgress, SegmentBar } from '../components/Progress';
import { ConfirmDialog } from '../components/Dialogs';
import { FileRow } from '../components/FileRow';
import {
  categoryIcon,
  ChevronIcon,
  CloseIcon,
  StorageIcon,
} from '../components/Icons';
import {
  db,
  storage,
  type CategorySummary,
  type DeleteResult,
  type MediaItem,
  type PermissionsState,
  type StorageInfo,
} from '../native/OptiCore';
import {
  categoryLabel,
  formatBytes,
  formatDate,
  formatDuration,
  formatPercent,
  isImage,
} from '../utils/format';

type SortBy = 'date' | 'size' | 'name';
type ViewMode = 'overview' | 'category' | 'large';

const CATEGORY_COLORS: Record<string, string> = {
  images: '#4C8DFF',
  videos: '#9B6DFF',
  audio: '#3DDC97',
  documents: '#FFB454',
};

const LARGE_THRESHOLDS = [
  { label: '100 MB', bytes: 100 * 1024 * 1024 },
  { label: '500 MB', bytes: 500 * 1024 * 1024 },
  { label: '1 GB', bytes: 1024 * 1024 * 1024 },
];

function runtimePermissions(): string[] {
  return Number(Platform.Version) >= 33
    ? [
        'android.permission.READ_MEDIA_IMAGES',
        'android.permission.READ_MEDIA_VIDEO',
        'android.permission.READ_MEDIA_AUDIO',
      ]
    : ['android.permission.READ_EXTERNAL_STORAGE'];
}

export default function StorageScreen() {
  const { colors } = useTheme();
  const [perms, setPerms] = useState<PermissionsState | null>(null);
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [view, setView] = useState<ViewMode>('overview');
  const [category, setCategory] = useState<string>('images');
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>('date');
  const [descending, setDescending] = useState(true);
  const [query, setQuery] = useState('');
  const [largeThreshold, setLargeThreshold] = useState(LARGE_THRESHOLDS[0].bytes);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteResult, setDeleteResult] = useState<DeleteResult | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [preview, setPreview] = useState<MediaItem | null>(null);
  const [previewDeleteState, setPreviewDeleteState] = useState<'idle' | 'confirm' | 'needs-system'>('idle');
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshPerms = useCallback(async () => {
    const state = await storage.checkPermissions().catch(() => null);
    setPerms(state);
  }, []);

  const loadOverview = useCallback(async () => {
    const [s, cats] = await Promise.all([
      storage.getInfo().catch(() => null),
      storage.scanCategories().catch(() => []),
    ]);
    setInfo(s);
    setCategories(cats ?? []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshPerms();
      loadOverview();
    }, [refreshPerms, loadOverview])
  );

  const loadItems = useCallback(async () => {
    if (!perms?.allGranted) return;
    setLoadingItems(true);
    setError(null);
    try {
      const result =
        view === 'large'
          ? await storage.getLargeFiles(largeThreshold, 200)
          : await storage.getFiles({
              category,
              sortBy,
              descending,
              limit: 400,
              query: query.trim() || undefined,
            });
      setItems(result.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setLoadingItems(false);
    }
  }, [perms, view, category, sortBy, descending, query, largeThreshold]);

  useEffect(() => {
    if (view === 'overview') return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(loadItems, view === 'category' ? 350 : 0);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [view, category, sortBy, descending, query, largeThreshold, loadItems]);

  const usedBytes = info ? info.totalBytes - info.availableBytes : 0;
  const usedPercent = info && info.totalBytes > 0 ? (usedBytes / info.totalBytes) * 100 : 0;

  const toggleSelect = useCallback((uri: string, next: boolean) => {
    setSelected((prev) => {
      const copy = new Set(prev);
      if (next) copy.add(uri);
      else copy.delete(uri);
      return copy;
    });
  }, []);

  const confirmDelete = useCallback(async () => {
    if (selected.size === 0) return;
    setDeleting(true);
    const uris = Array.from(selected);
    try {
      const result = await storage.deleteItems(uris);
      setDeleteResult(result);
      await db
        .logActivity(
          'cleanup',
          `Deleted ${result.deleted} file${result.deleted === 1 ? '' : 's'}`,
          result.failed > 0 ? `${result.failed} need system confirmation` : undefined
        )
        .catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setDeleting(false);
      setSelected(new Set());
      loadItems();
    }
  }, [selected, loadItems]);

  const openCategory = (cat: string) => {
    setCategory(cat);
    setView('category');
    setSelected(new Set());
    setQuery('');
  };

  const openLarge = () => {
    setView('large');
    setSelected(new Set());
  };

  // ------------------------------------------------------------ preview

  const tryPreviewDelete = useCallback(async () => {
    if (!preview) return;
    setDeleting(true);
    try {
      const result = await storage.deleteItems([preview.uri]);
      if (result.deleted > 0) {
        await db
          .logActivity('cleanup', 'Deleted 1 file', preview.name)
          .catch(() => {});
        setPreview(null);
        setPreviewDeleteState('idle');
        loadItems();
      } else {
        setPreviewDeleteState('needs-system');
      }
    } catch {
      setPreviewDeleteState('needs-system');
    } finally {
      setDeleting(false);
    }
  }, [preview, loadItems]);

  const systemDeletePreview = useCallback(async () => {
    if (!preview) return;
    await storage
      .requestSystemDelete(preview.uri, preview.mime)
      .catch(() => {});
    setPreview(null);
    setPreviewDeleteState('idle');
  }, [preview]);

  // ------------------------------------------------------------- render

  const header = (
    <View style={styles.topBar}>
      {view !== 'overview' ? (
        <Pressable
          onPress={() => {
            setView('overview');
            setSelected(new Set());
          }}
          accessibilityRole="button"
          accessibilityLabel="Back to overview"
          hitSlop={10}
          style={styles.backButton}
        >
          <ChevronIcon
            size={20}
            color={colors.text}
            // point left
          />
        </Pressable>
      ) : (
        <View style={styles.backButton} />
      )}
      <Text style={[styles.screenTitle, { color: colors.text }]} numberOfLines={1}>
        {view === 'overview'
          ? 'Storage Analyzer'
          : view === 'large'
          ? `Large files ≥ ${formatBytes(largeThreshold, 0)}`
          : categoryLabel(category)}
      </Text>
      <View style={styles.backButton} />
    </View>
  );

  if (!perms?.allGranted) {
    return (
      <Screen>
        <ScrollView contentContainerStyle={styles.scroll}>
          {header}
          <EmptyState
            icon={<StorageIcon size={44} color={colors.accent} />}
            title="Media permission needed"
            message="OptiCore reads your photos, videos, audio and documents through Android's MediaStore. Nothing leaves your device, and deletion always asks for confirmation."
            actionLabel="Grant access"
            onAction={() =>
              storage
                .requestPermissions(runtimePermissions())
                .then(() => setTimeout(refreshPerms, 1200))
                .catch(() => {})
            }
          />
          <Banner
            tone="info"
            title="Scoped storage respected"
            message="OptiCore never requests all-files access by default. Files it cannot delete directly are handed to the system delete dialog for your explicit approval."
          />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={loadingItems}
            onRefresh={() => {
              loadOverview();
              if (view !== 'overview') loadItems();
            }}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
      >
        {header}
        {error ? (
          <Banner tone="danger" title="Something went wrong" message={error} />
        ) : null}

        {view === 'overview' ? (
          <>
            <Card>
              <View style={styles.storageRow}>
                <RingProgress
                  percent={usedPercent}
                  centerLabel={formatPercent(usedPercent)}
                  centerDetail="used"
                />
                <View style={{ flex: 1, gap: 8 }}>
                  <StatTile label="TOTAL" value={formatBytes(info?.totalBytes)} style={{ minWidth: 0 }} />
                  <StatTile label="USED" value={formatBytes(info ? usedBytes : undefined)} tone="accentAlt" style={{ minWidth: 0 }} />
                  <StatTile label="AVAILABLE" value={formatBytes(info?.availableBytes)} tone="success" style={{ minWidth: 0 }} />
                </View>
              </View>
              {categories.length > 0 ? (
                <View style={{ marginTop: 14 }}>
                  <SegmentBar
                    total={info?.totalBytes ?? 0}
                    segments={categories.map((c) => ({
                      value: c.bytes,
                      color: CATEGORY_COLORS[c.category] ?? colors.textFaint,
                      label: c.category,
                    }))}
                  />
                </View>
              ) : null}
            </Card>

            <SectionHeader title="Categories" subtitle="Tap a category to browse files" />
            <View style={styles.categoryGrid}>
              {categories.map((c) => (
                <Pressable
                  key={c.category}
                  onPress={() => openCategory(c.category)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.categoryTile,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.categoryIcon,
                      { backgroundColor: `${CATEGORY_COLORS[c.category]}22` },
                    ]}
                  >
                    {categoryIcon(c.category, {
                      size: 22,
                      color: CATEGORY_COLORS[c.category],
                    })}
                  </View>
                  <Text style={[styles.categoryName, { color: colors.text }]}>
                    {categoryLabel(c.category)}
                  </Text>
                  <Text style={[styles.categoryCount, { color: colors.textMuted }]}>
                    {c.count} files
                  </Text>
                  <Text style={[styles.categoryBytes, { color: CATEGORY_COLORS[c.category] }]}>
                    {formatBytes(c.bytes)}
                  </Text>
                </Pressable>
              ))}
            </View>

            <SectionHeader title="Large file detection" />
            <Card>
              <Text style={[styles.mutedText, { color: colors.textMuted }]}>
                Find the biggest files across all media and documents.
              </Text>
              <ChipRow>
                {LARGE_THRESHOLDS.map((t) => (
                  <Chip
                    key={t.label}
                    label={t.label}
                    active={largeThreshold === t.bytes}
                    onPress={() => setLargeThreshold(t.bytes)}
                  />
                ))}
              </ChipRow>
              <PrimaryButton label="Scan for large files" onPress={openLarge} />
            </Card>
          </>
        ) : (
          <>
            {view === 'category' ? (
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search files by name…"
                placeholderTextColor={colors.textFaint}
                style={[
                  styles.search,
                  {
                    color: colors.text,
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
                returnKeyType="search"
                accessibilityLabel="Search files"
              />
            ) : null}

            <ChipRow>
              {(['date', 'size', 'name'] as SortBy[]).map((s) => (
                <Chip
                  key={s}
                  label={s === 'date' ? 'Date' : s === 'size' ? 'Size' : 'Name'}
                  active={sortBy === s}
                  onPress={() => {
                    if (sortBy === s) setDescending((d) => !d);
                    else {
                      setSortBy(s);
                      setDescending(true);
                    }
                  }}
                />
              ))}
              <Chip
                label={descending ? '↓ Desc' : '↑ Asc'}
                active={false}
                onPress={() => setDescending((d) => !d)}
              />
            </ChipRow>

            {selected.size > 0 ? (
              <View
                style={[
                  styles.selectionBar,
                  { backgroundColor: colors.accentSoft, borderColor: colors.accent },
                ]}
              >
                <Text style={[styles.selectionText, { color: colors.text }]}>
                  {selected.size} selected
                </Text>
                <Pressable
                  onPress={() => setSelected(new Set())}
                  accessibilityRole="button"
                  hitSlop={8}
                >
                  <Text style={[styles.selectionAction, { color: colors.textMuted }]}>
                    Clear
                  </Text>
                </Pressable>
                <Pressable
                  onPress={confirmDelete}
                  accessibilityRole="button"
                  hitSlop={8}
                >
                  <Text style={[styles.selectionAction, { color: colors.danger }]}>
                    Delete…
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Text style={[styles.hint, { color: colors.textFaint }]}>
                Tap a file to select it · use the eye icon to preview
              </Text>
            )}

            {loadingItems && items.length === 0 ? (
              <EmptyState title="Scanning…" loading />
            ) : items.length === 0 ? (
              <EmptyState
                title="No files found"
                message={
                  view === 'large'
                    ? `No files larger than ${formatBytes(largeThreshold, 0)} were found.`
                    : 'Nothing matches the current filters.'
                }
              />
            ) : (
              <FlatList
                data={items}
                keyExtractor={(item, index) => `${item.id}-${index}`}
                scrollEnabled={false}
                renderItem={({ item }) => (
                  <FileRow
                    item={item}
                    selected={selected.has(item.uri)}
                    onSelect={(next) => toggleSelect(item.uri, next)}
                    onPreview={() => {
                      setPreviewDeleteState('idle');
                      setPreview(item);
                    }}
                  />
                )}
              />
            )}
          </>
        )}
        <View style={{ height: 30 }} />
      </ScrollView>

      {/* Delete result */}
      <ConfirmDialog
        visible={deleteResult !== null}
        title="Deletion finished"
        tone="accent"
        confirmLabel="Done"
        cancelLabel=""
        message={
          deleteResult
            ? `Deleted ${deleteResult.deleted} file${deleteResult.deleted === 1 ? '' : 's'}.${
                deleteResult.failed > 0
                  ? ` ${deleteResult.failed} file${deleteResult.failed === 1 ? '' : 's'} could not be removed directly — open them and use "System delete" to confirm removal through Android.`
                  : ''
              }`
            : ''
        }
        onConfirm={() => setDeleteResult(null)}
        onCancel={() => setDeleteResult(null)}
      />

      {/* Preview sheet */}
      <Modal
        visible={preview !== null}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setPreview(null);
          setPreviewDeleteState('idle');
        }}
        statusBarTranslucent
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.previewSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.previewHeader}>
              <Text
                style={[styles.previewTitle, { color: colors.text }]}
                numberOfLines={2}
              >
                {preview?.name ?? preview?.title ?? 'File'}
              </Text>
              <Pressable
                onPress={() => {
                  setPreview(null);
                  setPreviewDeleteState('idle');
                }}
                accessibilityRole="button"
                accessibilityLabel="Close preview"
                hitSlop={10}
              >
                <CloseIcon size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            {preview && isImage(preview) ? (
              <Image
                source={{ uri: preview.uri }}
                style={styles.previewImage}
                resizeMode="contain"
              />
            ) : null}

            <View style={styles.metaGrid}>
              {preview?.mime ? (
                <MetaRow label="Type" value={preview.mime} colors={colors} />
              ) : null}
              {preview?.size !== undefined ? (
                <MetaRow label="Size" value={formatBytes(preview.size)} colors={colors} />
              ) : null}
              {preview?.width && preview?.height ? (
                <MetaRow
                  label="Dimensions"
                  value={`${Math.round(preview.width)} × ${Math.round(preview.height)}`}
                  colors={colors}
                />
              ) : null}
              {preview?.duration !== undefined ? (
                <MetaRow
                  label="Duration"
                  value={formatDuration(preview.duration)}
                  colors={colors}
                />
              ) : null}
              {preview?.dateModified ? (
                <MetaRow
                  label="Modified"
                  value={formatDate(preview.dateModified)}
                  colors={colors}
                />
              ) : null}
            </View>

            {previewDeleteState === 'needs-system' ? (
              <Banner
                tone="warning"
                title="Scoped storage blocked direct delete"
                message="This file is owned by another app. Android requires you to confirm its removal in the system dialog."
              />
            ) : null}

            <View style={styles.previewActions}>
              <PrimaryButton
                label="Open in app"
                variant="ghost"
                onPress={() =>
                  preview &&
                  storage.openInSystem(preview.uri, preview.mime).catch(() => {})
                }
                style={{ flex: 1 }}
              />
              {previewDeleteState === 'needs-system' ? (
                <PrimaryButton
                  label="System delete…"
                  variant="danger"
                  onPress={systemDeletePreview}
                  style={{ flex: 1 }}
                />
              ) : (
                <PrimaryButton
                  label="Delete…"
                  variant="danger"
                  onPress={() => setPreviewDeleteState('confirm')}
                  style={{ flex: 1 }}
                />
              )}
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        visible={previewDeleteState === 'confirm'}
        title="Delete this file?"
        message={
          preview
            ? `"${preview.name ?? 'This file'}" (${formatBytes(preview.size)}) will be removed. This cannot be undone.`
            : undefined
        }
        loading={deleting}
        onConfirm={tryPreviewDelete}
        onCancel={() => setPreviewDeleteState('idle')}
      />
    </Screen>
  );
}

function MetaRow({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: ThemeColors;
}) {
  return (
    <View style={styles.metaRow}>
      <Text style={[styles.metaLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text
        style={[styles.metaValue, { color: colors.text }]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 18, paddingBottom: 20 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '180deg' }],
  },
  screenTitle: { flex: 1, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  storageRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  categoryTile: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 4,
  },
  categoryIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  categoryName: { fontSize: 14, fontWeight: '700' },
  categoryCount: { fontSize: 11.5 },
  categoryBytes: { fontSize: 13, fontWeight: '800', marginTop: 2 },
  mutedText: { fontSize: 13, lineHeight: 19, marginBottom: 12 },
  search: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 10,
    minHeight: 46,
  },
  selectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 10,
  },
  selectionText: { flex: 1, fontSize: 13.5, fontWeight: '700' },
  selectionAction: { fontSize: 13.5, fontWeight: '700', padding: 4 },
  hint: { fontSize: 11.5, marginBottom: 10 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  previewSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    paddingBottom: 30,
    maxHeight: '85%',
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  previewTitle: { flex: 1, fontSize: 16, fontWeight: '800' },
  previewImage: {
    width: '100%',
    height: 220,
    borderRadius: 14,
    marginBottom: 12,
  },
  metaGrid: { gap: 8, marginBottom: 14 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  metaLabel: { fontSize: 12.5, fontWeight: '600' },
  metaValue: { fontSize: 12.5, flexShrink: 1, textAlign: 'right' },
  previewActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
