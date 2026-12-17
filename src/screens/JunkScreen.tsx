/**
 * Junk File Detector.
 *
 * Conservative by design: OptiCore cleans its own cache, empty folders in a
 * folder YOU explicitly grant via Android's Storage Access Framework, and
 * old files in the public Downloads collection. Other apps' private caches
 * are never touched — the screen points to official system settings instead.
 */
import React, { useCallback, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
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
import { ConfirmDialog } from '../components/Dialogs';
import { FileRow } from '../components/FileRow';
import { FolderIcon, JunkIcon } from '../components/Icons';
import {
  db,
  junk,
  storage,
  type AppCacheInfo,
  type EmptyFolder,
  type MediaItem,
  type TreeState,
} from '../native/OptiCore';
import { formatBytes, relativeTime } from '../utils/format';
import type { RootStackParamList, TabParamList } from '../navigation/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList>,
  NativeStackScreenProps<RootStackParamList>
>;

const DAY_OPTIONS = [
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: '1 year', days: 365 },
];

type ConfirmKind = 'cache' | 'folders' | 'downloads' | null;

export default function JunkScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const [cache, setCache] = useState<AppCacheInfo | null>(null);
  const [tree, setTree] = useState<TreeState | null>(null);
  const [emptyFolders, setEmptyFolders] = useState<EmptyFolder[] | null>(null);
  const [foldersScanned, setFoldersScanned] = useState(0);
  const [selectedFolders, setSelectedFolders] = useState<Set<string>>(new Set());
  const [days, setDays] = useState(90);
  const [oldDownloads, setOldDownloads] = useState<MediaItem[]>([]);
  const [downloadsLoaded, setDownloadsLoaded] = useState(false);
  const [selectedDownloads, setSelectedDownloads] = useState<Set<string>>(new Set());
  const [confirmKind, setConfirmKind] = useState<ConfirmKind>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const [c, t] = await Promise.all([
      junk.getAppCache().catch(() => null),
      storage.getGrantedTree().catch(() => null),
    ]);
    setCache(c);
    setTree(t);
    if (!t?.granted) {
      setEmptyFolders(null);
      setSelectedFolders(new Set());
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  const cleanCache = useCallback(async () => {
    setBusy(true);
    try {
      const res = await junk.cleanAppCache();
      setConfirmKind(null);
      setNotice(`Cleared ${formatBytes(res.freedBytes)} from OptiCore's cache.`);
      await db
        .logActivity('cleanup', 'Cleared OptiCore cache', formatBytes(res.freedBytes))
        .catch(() => {});
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cleanup failed');
    } finally {
      setBusy(false);
    }
  }, [reload]);

  const scanEmptyFolders = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await junk.findEmptyFolders(500);
      if (res.requiresTree) {
        setTree({ granted: false });
      } else {
        setEmptyFolders(res.folders ?? []);
        setFoldersScanned(res.scanned);
        setSelectedFolders(new Set());
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Folder scan failed');
    } finally {
      setBusy(false);
    }
  }, []);

  const deleteEmptyFolders = useCallback(async () => {
    if (!tree?.uri || selectedFolders.size === 0) return;
    setBusy(true);
    try {
      let deleted = 0;
      let failed = 0;
      for (const documentId of Array.from(selectedFolders)) {
        // eslint-disable-next-line no-await-in-loop
        const ok = await storage
          .deleteTreeDocument(tree.uri, documentId)
          .catch(() => false);
        if (ok) deleted++;
        else failed++;
      }
      setSelectedFolders(new Set());
      setConfirmKind(null);
      setNotice(
        `Removed ${deleted} empty folder${deleted === 1 ? '' : 's'}${failed > 0 ? `, ${failed} failed` : ''}.`
      );
      await db
        .logActivity('cleanup', `Removed ${deleted} empty folders`)
        .catch(() => {});
      await scanEmptyFolders();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Folder delete failed');
    } finally {
      setBusy(false);
    }
  }, [tree, selectedFolders, scanEmptyFolders]);

  const scanDownloads = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await junk.getOldDownloads(days, 300);
      if (!res.supported) {
        setNotice(res.note ?? 'Download listing is not available on this device.');
        setDownloadsLoaded(true);
      } else {
        setOldDownloads(res.items ?? []);
        setDownloadsLoaded(true);
        setSelectedDownloads(new Set());
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Downloads scan failed');
    } finally {
      setBusy(false);
    }
  }, [days]);

  const deleteDownloads = useCallback(async () => {
    setBusy(true);
    try {
      const uris = Array.from(selectedDownloads);
      const res = await storage.deleteItems(uris);
      setSelectedDownloads(new Set());
      setConfirmKind(null);
      setNotice(
        `Removed ${res.deleted} old download${res.deleted === 1 ? '' : 's'}.` +
          (res.failed > 0
            ? ` ${res.failed} need the system delete dialog — remove them from your Downloads app or grant folder access.`
            : '')
      );
      await db
        .logActivity(
          'cleanup',
          `Removed ${res.deleted} old download${res.deleted === 1 ? '' : 's'}`,
          res.failed > 0 ? `${res.failed} blocked by scoped storage` : undefined
        )
        .catch(() => {});
      await scanDownloads();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  }, [selectedDownloads, scanDownloads]);

  const toggleFolder = (docId: string, next: boolean) => {
    setSelectedFolders((prev) => {
      const copy = new Set(prev);
      if (next) copy.add(docId);
      else copy.delete(docId);
      return copy;
    });
  };

  const toggleDownload = (uri: string, next: boolean) => {
    setSelectedDownloads((prev) => {
      const copy = new Set(prev);
      if (next) copy.add(uri);
      else copy.delete(uri);
      return copy;
    });
  };

  const confirmMessage =
    confirmKind === 'cache'
      ? 'Only files inside OptiCore\'s own cache directory are removed. The app will rebuild them as needed.'
      : confirmKind === 'folders'
      ? `${selectedFolders.size} empty folder(s) will be removed from the folder you granted. Empty folders contain no files.`
      : confirmKind === 'downloads'
      ? `${selectedDownloads.size} old download(s) will be removed. Some may require the system confirmation dialog due to scoped storage.`
      : '';

  const onConfirm =
    confirmKind === 'cache'
      ? cleanCache
      : confirmKind === 'folders'
      ? deleteEmptyFolders
      : confirmKind === 'downloads'
      ? deleteDownloads
      : () => {};

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.screenTitle, { color: colors.text }]}>Junk Detector</Text>
        <Text style={[styles.screenSub, { color: colors.textMuted }]}>
          Find reclaimable space without touching anything risky.
        </Text>

        {error ? <Banner tone="danger" title="Problem" message={error} /> : null}
        {notice ? (
          <Banner
            tone="success"
            title="Done"
            message={notice}
            actionLabel="Dismiss"
            onAction={() => setNotice(null)}
          />
        ) : null}

        {/* OptiCore cache */}
        <SectionHeader title="OptiCore cache" />
        <Card>
          <View style={styles.statsRow}>
            <StatTile
              label="CACHE SIZE"
              value={formatBytes(cache?.bytes)}
              style={{ flex: 1 }}
            />
            <StatTile
              label="ENTRIES"
              value={cache ? String(Math.round(cache.fileCount)) : '—'}
              tone="accentAlt"
              style={{ flex: 1 }}
            />
          </View>
          {(cache?.entries ?? []).slice(0, 4).map((entry) => (
            <View key={entry.name} style={styles.entryRow}>
              <Text
                style={[styles.entryName, { color: colors.textMuted }]}
                numberOfLines={1}
              >
                {entry.isDirectory ? `📁 ${entry.name}/` : `📄 ${entry.name}`}
              </Text>
              <Text style={[styles.entrySize, { color: colors.textFaint }]}>
                {formatBytes(entry.bytes)}
              </Text>
            </View>
          ))}
          <PrimaryButton
            label="Clear OptiCore cache"
            variant="ghost"
            onPress={() => setConfirmKind('cache')}
            disabled={!cache || cache.bytes === 0}
            style={{ marginTop: 10 }}
          />
        </Card>

        {/* Empty folders */}
        <SectionHeader
          title="Empty folders"
          subtitle={
            tree?.granted
              ? 'Scanning the folder you granted via Android'
              : 'Requires one-time folder access you control'
          }
        />
        <Card>
          {!tree?.granted ? (
            <>
              <Text style={[styles.explain, { color: colors.textMuted }]}>
                To find empty folders, pick a folder (for example Downloads or
                Documents) in Android's official folder picker. OptiCore only
                sees what you grant, and you can revoke it any time.
              </Text>
              <PrimaryButton
                label="Choose folder…"
                onPress={() =>
                  storage.openTreePicker().catch(() => {
                    setError('Folder picker could not be opened.');
                  })
                }
              />
              {tree ? (
                <Text style={[styles.explain, { color: colors.textFaint, marginTop: 8 }]}>
                  No valid folder grant found. Pick a folder to continue.
                </Text>
              ) : null}
            </>
          ) : (
            <>
              <PrimaryButton
                label="Scan for empty folders"
                onPress={scanEmptyFolders}
                loading={busy && emptyFolders === null}
              />
              {emptyFolders !== null ? (
                <>
                  <Text
                    style={[
                      styles.explain,
                      { color: colors.textMuted, marginTop: 12 },
                    ]}
                  >
                    Scanned {foldersScanned} folders · {emptyFolders.length} empty
                    found.
                  </Text>
                  {emptyFolders.length === 0 ? (
                    <Text style={[styles.explain, { color: colors.textFaint }]}>
                      No empty folders in the granted location. Nice and tidy.
                    </Text>
                  ) : (
                    <>
                      <View style={styles.folderActions}>
                        <Pressable
                          onPress={() =>
                            setSelectedFolders(
                              new Set(emptyFolders.map((f) => f.documentId))
                            )
                          }
                          accessibilityRole="button"
                          hitSlop={8}
                        >
                          <Text style={[styles.link, { color: colors.accent }]}>
                            Select all
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setSelectedFolders(new Set())}
                          accessibilityRole="button"
                          hitSlop={8}
                        >
                          <Text style={[styles.link, { color: colors.textMuted }]}>
                            Clear
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setConfirmKind('folders')}
                          accessibilityRole="button"
                          hitSlop={8}
                        >
                          <Text
                            style={[
                              styles.link,
                              { color: selectedFolders.size ? colors.danger : colors.textFaint },
                            ]}
                          >
                            Delete selected…
                          </Text>
                        </Pressable>
                      </View>
                      <ScrollView style={{ maxHeight: 320 }} nestedScrollEnabled>
                        {emptyFolders.map((folder) => (
                          <Pressable
                            key={folder.documentId}
                            onPress={() =>
                              toggleFolder(folder.documentId, !selectedFolders.has(folder.documentId))
                            }
                            accessibilityRole="button"
                            style={({ pressed }) => [
                              styles.folderRow,
                              {
                                borderColor: selectedFolders.has(folder.documentId)
                                  ? colors.accent
                                  : colors.border,
                                backgroundColor: selectedFolders.has(folder.documentId)
                                  ? colors.accentSoft
                                  : colors.surfaceAlt,
                                opacity: pressed ? 0.8 : 1,
                              },
                            ]}
                          >
                            <FolderIcon size={16} color={colors.textMuted} />
                            <View style={{ flex: 1 }}>
                              <Text
                                style={[styles.folderName, { color: colors.text }]}
                                numberOfLines={1}
                              >
                                {folder.name}
                              </Text>
                              <Text
                                style={[styles.folderPath, { color: colors.textFaint }]}
                                numberOfLines={1}
                              >
                                {folder.path}
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.folderCheck,
                                { color: selectedFolders.has(folder.documentId) ? colors.accent : colors.textFaint },
                              ]}
                            >
                              {selectedFolders.has(folder.documentId) ? '✓' : ''}
                            </Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    </>
                  )}
                  <View style={styles.treeActions}>
                    <Pressable
                      onPress={() => storage.openTreePicker().catch(() => {})}
                      accessibilityRole="button"
                      hitSlop={8}
                    >
                      <Text style={[styles.link, { color: colors.textMuted }]}>
                        Change folder
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        storage.clearGrantedTree().then(reload).catch(() => {})
                      }
                      accessibilityRole="button"
                      hitSlop={8}
                    >
                      <Text style={[styles.link, { color: colors.textMuted }]}>
                        Revoke access
                      </Text>
                    </Pressable>
                  </View>
                </>
              ) : null}
            </>
          )}
        </Card>

        {/* Old downloads */}
        <SectionHeader
          title="Old downloads"
          subtitle="Files in Downloads untouched for a long time"
        />
        <Card>
          <ChipRow>
            {DAY_OPTIONS.map((opt) => (
              <Chip
                key={opt.days}
                label={opt.label}
                active={days === opt.days}
                onPress={() => {
                  setDays(opt.days);
                  setDownloadsLoaded(false);
                }}
              />
            ))}
          </ChipRow>
          <PrimaryButton
            label="Scan old downloads"
            onPress={scanDownloads}
            loading={busy && !downloadsLoaded}
          />
          {downloadsLoaded ? (
            oldDownloads.length === 0 ? (
              <EmptyState
                icon={<JunkIcon size={36} color={colors.success} />}
                title="No old downloads"
                message={`Nothing in Downloads older than ${days} days.`}
              />
            ) : (
              <>
                <View style={styles.folderActions}>
                  <Text style={[styles.explain, { color: colors.textMuted, flex: 1 }]}>
                    {oldDownloads.length} file(s) older than {days} days
                  </Text>
                  <Pressable
                    onPress={() =>
                      setSelectedDownloads(
                        new Set(oldDownloads.map((d) => d.uri))
                      )
                    }
                    accessibilityRole="button"
                    hitSlop={8}
                  >
                    <Text style={[styles.link, { color: colors.accent }]}>
                      Select all
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setConfirmKind('downloads')}
                    accessibilityRole="button"
                    hitSlop={8}
                  >
                    <Text
                      style={[
                        styles.link,
                        {
                          color: selectedDownloads.size
                            ? colors.danger
                            : colors.textFaint,
                        },
                      ]}
                    >
                      Delete selected…
                    </Text>
                  </Pressable>
                </View>
                <ScrollView style={{ maxHeight: 360 }} nestedScrollEnabled>
                  {oldDownloads.map((item) => (
                    <FileRow
                      key={`${item.id}-${item.uri}`}
                      item={item}
                      selected={selectedDownloads.has(item.uri)}
                      onSelect={(next) => toggleDownload(item.uri, next)}
                      subtitle={
                        item.dateAdded
                          ? `${relativeTime(item.dateAdded * 1000)} · ${formatBytes(item.size)}`
                          : undefined
                      }
                    />
                  ))}
                </ScrollView>
              </>
            )
          ) : null}
        </Card>

        {/* Recommendations */}
        <SectionHeader title="Recommendations" />
        <Card>
          <Text style={[styles.explain, { color: colors.textMuted }]}>
            • Other apps' private caches cannot be read or cleared by any
            third-party app on modern Android. To clear one, open its system
            app info (Storage → Clear cache).
          </Text>
          <Text style={[styles.explain, { color: colors.textMuted }]}>
            • The App Storage Manager screen lists every installed app and
            opens the official system pages for storage, cache clearing and
            uninstalling.
          </Text>
          <Text style={[styles.explain, { color: colors.textMuted }]}>
            • Granting OptiCore "All files access" is optional; it is only
            needed for bulk scans outside MediaStore, and scoped storage keeps
            your files safer without it.
          </Text>
          <PrimaryButton
            label="Open App Storage Manager"
            variant="ghost"
            onPress={() => navigation.navigate('Apps')}
            style={{ marginTop: 10 }}
          />
        </Card>

        <View style={{ height: 30 }} />
      </ScrollView>

      <ConfirmDialog
        visible={confirmKind !== null}
        title={
          confirmKind === 'cache'
            ? 'Clear OptiCore cache?'
            : confirmKind === 'folders'
            ? 'Delete empty folders?'
            : 'Delete old downloads?'
        }
        message={confirmMessage}
        loading={busy}
        onConfirm={onConfirm}
        onCancel={() => setConfirmKind(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 18, paddingBottom: 20 },
  screenTitle: { fontSize: 24, fontWeight: '900' },
  screenSub: { fontSize: 12.5, marginTop: 4, marginBottom: 14 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  entryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    gap: 10,
  },
  entryName: { flex: 1, fontSize: 12 },
  entrySize: { fontSize: 12 },
  explain: { fontSize: 12.5, lineHeight: 19, marginBottom: 10 },
  folderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 8,
  },
  link: { fontSize: 13, fontWeight: '700', paddingVertical: 4 },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    marginBottom: 6,
  },
  folderName: { fontSize: 13, fontWeight: '600' },
  folderPath: { fontSize: 10.5, marginTop: 1 },
  folderCheck: { fontSize: 15, fontWeight: '800', width: 18, textAlign: 'center' },
  treeActions: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 10,
  },
});
