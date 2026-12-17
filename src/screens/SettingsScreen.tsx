/**
 * Settings: theme, permission status, data management and about.
 */
import React, { useCallback, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme, type ThemeMode } from '../theme/ThemeContext';
import {
  Card,
  Chip,
  ChipRow,
  PrimaryButton,
  Screen,
  SectionHeader,
} from '../components/Primitives';
import { ConfirmDialog } from '../components/Dialogs';
import { ShieldIcon } from '../components/Icons';
import {
  apps as appsNative,
  db,
  storage,
  type PermissionsState,
  type TreeState,
} from '../native/OptiCore';

export default function SettingsScreen() {
  const { colors, mode, setMode } = useTheme();
  const [perms, setPerms] = useState<PermissionsState | null>(null);
  const [tree, setTree] = useState<TreeState | null>(null);
  const [usage, setUsage] = useState<boolean | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const reload = useCallback(async () => {
    const [p, t, u] = await Promise.all([
      storage.checkPermissions().catch(() => null),
      storage.getGrantedTree().catch(() => null),
      appsNative.hasUsageAccess().catch(() => false),
    ]);
    setPerms(p);
    setTree(t);
    setUsage(u);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.screenTitle, { color: colors.text }]}>Settings</Text>

        {/* Appearance */}
        <SectionHeader title="Appearance" subtitle="Theme preference is stored locally" />
        <Card>
          <ChipRow>
            {(['system', 'light', 'dark'] as ThemeMode[]).map((m) => (
              <Chip
                key={m}
                label={m === 'system' ? 'System' : m === 'light' ? 'Light' : 'Dark'}
                active={mode === m}
                onPress={() => setMode(m)}
              />
            ))}
          </ChipRow>
          <Text style={[styles.hint, { color: colors.textMuted }]}>
            OptiCore ships with a premium dark interface (blue/purple accents)
            and a full light theme. "System" follows your Android appearance.
          </Text>
        </Card>

        {/* Permissions */}
        <SectionHeader
          title="Permissions & access"
          subtitle="Every grant is optional and revocable in Android settings"
        />
        <Card>
          <PermissionRow
            title="Media access (photos, videos, audio)"
            granted={perms?.allGranted ?? false}
            colors={colors}
            actionLabel={perms?.allGranted ? undefined : 'Grant'}
            onAction={() =>
              storage
                .requestPermissions(
                  Number(Platform.Version) >= 33
                    ? [
                        'android.permission.READ_MEDIA_IMAGES',
                        'android.permission.READ_MEDIA_VIDEO',
                        'android.permission.READ_MEDIA_AUDIO',
                      ]
                    : ['android.permission.READ_EXTERNAL_STORAGE']
                )
                .then(() => setTimeout(reload, 1200))
                .catch(() => {})
            }
          />
          <PermissionRow
            title="Folder access (SAF tree for empty-folder cleanup)"
            granted={tree?.granted ?? false}
            colors={colors}
            actionLabel={tree?.granted ? 'Revoke' : 'Choose folder'}
            onAction={() => {
              if (tree?.granted) {
                storage.clearGrantedTree().then(reload).catch(() => {});
              } else {
                storage.openTreePicker().catch(() => {});
              }
            }}
          />
          <PermissionRow
            title="Usage access (per-app storage sizes, Android 14+)"
            granted={usage ?? false}
            colors={colors}
            actionLabel="Open settings"
            onAction={() => appsNative.openUsageAccessSettings().catch(() => {})}
          />
          <PermissionRow
            title={`All-files access: ${perms?.manageExternal ? 'granted' : 'not granted (optional)'}`}
            granted={!!perms?.manageExternal}
            colors={colors}
            actionLabel={perms?.manageExternal ? undefined : 'Open settings'}
            onAction={() =>
              storage.openManageStorageSettings().catch(() => {})
            }
          />
        </Card>

        {/* Data */}
        <SectionHeader title="Local data" />
        <Card>
          <Text style={[styles.hint, { color: colors.textMuted }]}>
            Scan and cleanup history is stored in OptiCore's private SQLite
            database on this device.
          </Text>
          <PrimaryButton
            label="Clear activity history"
            variant="ghost"
            onPress={() => setConfirmClear(true)}
          />
        </Card>

        {/* About */}
        <SectionHeader title="About" />
        <Card>
          <View style={styles.aboutRow}>
            <ShieldIcon size={22} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.aboutTitle, { color: colors.text }]}>
                OptiCore 1.0
              </Text>
              <Text style={[styles.aboutText, { color: colors.textMuted }]}>
                All-in-one device care: storage analysis, duplicate cleaning,
                junk detection, app storage management and device health —
                built with React Native, TypeScript and Kotlin on real Android
                APIs. Everything is processed on-device; no data leaves your
                phone.
              </Text>
            </View>
          </View>
        </Card>

        <View style={{ height: 30 }} />
      </ScrollView>

      <ConfirmDialog
        visible={confirmClear}
        title="Clear activity history?"
        message="Removes all recorded scans and cleanup entries from OptiCore's local database."
        tone="accent"
        onConfirm={() => {
          db.clearActivity()
            .then(() => setConfirmClear(false))
            .catch(() => setConfirmClear(false));
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </Screen>
  );
}

function PermissionRow({
  title,
  granted,
  colors,
  actionLabel,
  onAction,
}: {
  title: string;
  granted: boolean;
  colors: {
    success: string;
    text: string;
    surfaceAlt: string;
    textMuted: string;
    textFaint: string;
  };
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.permRow}>
      <View
        style={[
          styles.permDot,
          { backgroundColor: granted ? colors.success : colors.textFaint },
        ]}
      />
      <Text style={[styles.permTitle, { color: colors.text }]} numberOfLines={2}>
        {title}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.permAction,
            { backgroundColor: colors.surfaceAlt, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.permActionText, { color: colors.text }]}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : (
        <Text style={[styles.permGranted, { color: colors.success }]}>✓</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 18, paddingBottom: 20 },
  screenTitle: { fontSize: 24, fontWeight: '900', marginBottom: 8 },
  hint: { fontSize: 12.5, lineHeight: 18, marginBottom: 10 },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
  },
  permDot: { width: 8, height: 8, borderRadius: 4 },
  permTitle: { flex: 1, fontSize: 13 },
  permAction: {
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: 34,
    justifyContent: 'center',
  },
  permActionText: { fontSize: 12, fontWeight: '700' },
  permGranted: { fontSize: 14, fontWeight: '800', paddingHorizontal: 8 },
  aboutRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  aboutTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  aboutText: { fontSize: 12.5, lineHeight: 19 },
});
