/**
 * App Storage Manager.
 *
 * Lists installed applications with icons, versions and storage info where
 * the platform exposes it (Usage Access special permission, Android 14+).
 * When sizes are unavailable the screen says so and offers the official
 * system pages — measurements are never fabricated.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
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
} from '../components/Primitives';
import { AppsIcon, ChevronIcon, SearchIcon } from '../components/Icons';
import {
  apps as appsNative,
  db,
  type InstalledApp,
  type PackageStorage,
} from '../native/OptiCore';
import { formatBytes, relativeTime } from '../utils/format';

type Filter = 'all' | 'user' | 'system';

export default function AppsScreen() {
  const { colors } = useTheme();
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [iconPaths, setIconPaths] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [storageInfo, setStorageInfo] = useState<Record<string, PackageStorage>>({});
  const [usageAccess, setUsageAccess] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const iconInFlight = useRef<Set<string>>(new Set());

  const loadApps = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, usage] = await Promise.all([
        appsNative.getInstalledApps(true),
        appsNative.hasUsageAccess().catch(() => false),
      ]);
      setApps(list ?? []);
      setUsageAccess(usage);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not list installed apps');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadApps();
    }, [loadApps])
  );

  const ensureIcon = useCallback(
    (packageName: string) => {
      if (iconPaths[packageName] || iconInFlight.current.has(packageName)) return;
      iconInFlight.current.add(packageName);
      appsNative
        .getIcon(packageName)
        .then((res) => {
          if (res?.path) {
            setIconPaths((prev) => ({ ...prev, [packageName]: res.path }));
          }
        })
        .catch(() => {})
        .finally(() => {
          iconInFlight.current.delete(packageName);
        });
    },
    [iconPaths]
  );

  const expandApp = useCallback(
    (packageName: string) => {
      if (expanded === packageName) {
        setExpanded(null);
        return;
      }
      setExpanded(packageName);
      if (!storageInfo[packageName] && usageAccess) {
        appsNative
          .getPackageStorage(packageName)
          .then((res) =>
            setStorageInfo((prev) => ({ ...prev, [packageName]: res }))
          )
          .catch(() => {});
      }
    },
    [expanded, storageInfo, usageAccess]
  );

  const filtered = useMemo(() => {
    if (!apps) return [];
    const q = search.trim().toLowerCase();
    return apps
      .filter((app) => {
        if (filter === 'user' && app.isSystem) return false;
        if (filter === 'system' && !app.isSystem) return false;
        if (q && !app.label.toLowerCase().includes(q) && !app.packageName.toLowerCase().includes(q))
          return false;
        return true;
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [apps, search, filter]);

  const renderItem = ({ item }: { item: InstalledApp }) => {
    const isExpanded = expanded === item.packageName;
    const iconPath = iconPaths[item.packageName];
    const storage = storageInfo[item.packageName];
    if (!iconPath) ensureIcon(item.packageName);

    return (
      <Card padded={false} style={{ marginBottom: 8 }}>
        <Pressable
          onPress={() => expandApp(item.packageName)}
          accessibilityRole="button"
          accessibilityLabel={`${item.label}, ${item.packageName}`}
          style={({ pressed }) => [
            styles.row,
            { opacity: pressed ? 0.8 : 1 },
          ]}
        >
          {iconPath ? (
            <Image source={{ uri: `file://${iconPath}` }} style={styles.icon} />
          ) : (
            <View
              style={[
                styles.icon,
                styles.iconPlaceholder,
                { backgroundColor: colors.surfaceAlt },
              ]}
            >
              <AppsIcon size={20} color={colors.textMuted} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={[styles.appName, { color: colors.text }]} numberOfLines={1}>
              {item.label}
            </Text>
            <Text
              style={[styles.packageName, { color: colors.textMuted }]}
              numberOfLines={1}
            >
              {item.packageName}
              {item.versionName ? ` · v${item.versionName}` : ''}
            </Text>
          </View>
          {item.isSystem ? (
            <View style={[styles.badge, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.badgeText, { color: colors.textFaint }]}>
                system
              </Text>
            </View>
          ) : null}
          <ChevronIcon
            size={16}
            color={colors.textFaint}
            style={isExpanded ? styles.chevronOpen : undefined}
          />
        </Pressable>

        {isExpanded ? (
          <View style={styles.details}>
            {storage?.available ? (
              <View style={styles.storageRow}>
                <StorageStat label="App" value={formatBytes(storage.appBytes)} />
                <StorageStat label="User data" value={formatBytes(storage.dataBytes)} />
                <StorageStat label="Cache" value={formatBytes(storage.cacheBytes)} />
              </View>
            ) : (
              <View style={{ marginBottom: 10 }}>
                <Text style={[styles.sizeNote, { color: colors.textMuted }]}>
                  {storage === undefined
                    ? usageAccess
                      ? 'Reading storage usage…'
                      : 'Per-app sizes need the Usage Access permission (granted in Android settings). Nothing is estimated — sizes appear only when Android provides them.'
                    : storage.reason === 'api-unavailable'
                    ? 'This Android version does not expose per-app storage sizes to apps. Use "App settings" below to see and manage storage in system settings.'
                    : 'Per-app sizes are unavailable. Open the system app info to manage storage.'}
                </Text>
                {!usageAccess ? (
                  <PrimaryButton
                    label="Grant Usage Access…"
                    variant="ghost"
                    onPress={() =>
                      appsNative.openUsageAccessSettings().catch(() => {})
                    }
                    style={{ marginTop: 8 }}
                  />
                ) : null}
              </View>
            )}

            <View style={styles.detailMeta}>
              <Text style={[styles.metaText, { color: colors.textFaint }]}>
                Installed {relativeTime(item.firstInstallTime)} · updated{' '}
                {relativeTime(item.lastUpdateTime)}
              </Text>
            </View>

            <View style={styles.detailActions}>
              <PrimaryButton
                label="Open"
                variant="ghost"
                disabled={!item.hasLauncher}
                onPress={() =>
                  appsNative.openApp(item.packageName).catch(() => {})
                }
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="App settings"
                variant="ghost"
                onPress={() =>
                  appsNative
                    .openAppSettings(item.packageName)
                    .then(() =>
                      db
                        .logActivity('app', 'Opened system settings', item.packageName)
                        .catch(() => {})
                    )
                    .catch(() => {})
                }
                style={{ flex: 1 }}
              />
              {item.hasLauncher ? (
                <PrimaryButton
                  label="Uninstall…"
                  variant="danger"
                  onPress={() =>
                    appsNative
                      .uninstallApp(item.packageName)
                      .then((opened) => {
                        if (opened) {
                          db
                            .logActivity(
                              'app',
                              'Uninstall requested',
                              `${item.label} (${item.packageName})`
                            )
                            .catch(() => {});
                        }
                      })
                      .catch(() => {})
                  }
                  style={{ flex: 1 }}
                />
              ) : null}
            </View>
          </View>
        ) : null}
      </Card>
    );
  };

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.headerRow}>
          <View style={[styles.searchWrap, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <SearchIcon size={16} color={colors.textFaint} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search apps or packages…"
              placeholderTextColor={colors.textFaint}
              style={[styles.searchInput, { color: colors.text }]}
              accessibilityLabel="Search installed apps"
              returnKeyType="search"
            />
          </View>
        </View>

        <ChipRow>
          <Chip label={`All${apps ? ` (${apps.length})` : ''}`} active={filter === 'all'} onPress={() => setFilter('all')} />
          <Chip label="User apps" active={filter === 'user'} onPress={() => setFilter('user')} />
          <Chip label="System" active={filter === 'system'} onPress={() => setFilter('system')} />
        </ChipRow>

        {usageAccess === false ? (
          <Banner
            tone="info"
            title="Usage access not granted"
            message="Android hides per-app storage sizes unless you grant Usage Access. Everything else works without it."
            actionLabel="Open settings"
            onAction={() => appsNative.openUsageAccessSettings().catch(() => {})}
          />
        ) : null}

        {error ? (
          <Banner tone="danger" title="Error" message={error} actionLabel="Retry" onAction={loadApps} />
        ) : null}

        {loading && !apps ? (
          <EmptyState title="Listing installed apps…" loading />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No apps match"
            message="Try a different search or filter."
          />
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.packageName}
            renderItem={renderItem}
            initialNumToRender={10}
            windowSize={7}
            removeClippedSubviews
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 30 }}
          />
        )}
      </View>
    </Screen>
  );
}

function StorageStat({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Text style={[styles.statLabel, { color: colors.textFaint }]}>{label}</Text>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 18, paddingTop: 12 },
  headerRow: { marginBottom: 10 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 10,
    minHeight: 62,
  },
  icon: { width: 42, height: 42, borderRadius: 10 },
  iconPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  appName: { fontSize: 14, fontWeight: '700' },
  packageName: { fontSize: 11, marginTop: 2 },
  badge: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: { fontSize: 9.5, fontWeight: '700' },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  details: {
    paddingHorizontal: 12,
    paddingBottom: 14,
    paddingTop: 2,
  },
  storageRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  statLabel: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.4 },
  statValue: { fontSize: 14, fontWeight: '800', marginTop: 2 },
  sizeNote: { fontSize: 12, lineHeight: 18 },
  detailMeta: { marginBottom: 10 },
  metaText: { fontSize: 11 },
  detailActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
