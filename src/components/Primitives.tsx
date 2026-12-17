/**
 * Reusable UI primitives shared by every OptiCore screen.
 */
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';

export function Screen({
  children,
  style,
  edges = ['top'],
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  edges?: ('top' | 'bottom')[];
}) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      edges={edges}
      style={[styles.screen, { backgroundColor: colors.background }, style]}
    >
      {children}
    </SafeAreaView>
  );
}

export function Card({
  children,
  style,
  padded = true,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  padded?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        padded && styles.cardPadded,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function StatTile({
  label,
  value,
  detail,
  tone,
  style,
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: 'accent' | 'accentAlt' | 'success' | 'warning' | 'danger';
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const toneColor = tone
    ? colors[tone === 'accentAlt' ? 'accentAlt' : tone]
    : colors.accent;
  return (
    <View
      style={[
        styles.statTile,
        { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        style,
      ]}
    >
      <View
        style={[
          styles.statAccent,
          { backgroundColor: toneColor as string },
        ]}
      />
      <Text style={[styles.statLabel, { color: colors.textMuted }]}>
        {label}
      </Text>
      <Text style={[styles.statValue, { color: colors.text }]} numberOfLines={1}>
        {value}
      </Text>
      {detail ? (
        <Text
          style={[styles.statDetail, { color: colors.textFaint }]}
          numberOfLines={1}
        >
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={[
        styles.chip,
        {
          backgroundColor: active ? colors.accentSoft : colors.surfaceAlt,
          borderColor: active ? colors.accent : colors.border,
        },
      ]}
    >
      <Text
        style={[
          styles.chipLabel,
          { color: active ? colors.accent : colors.textMuted },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
  loading,
}: {
  icon?: React.ReactNode;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  loading?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      {loading ? (
        <ActivityIndicator color={colors.accent} size="large" />
      ) : (
        icon
      )}
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{title}</Text>
      {message ? (
        <Text style={[styles.emptyMessage, { color: colors.textMuted }]}>
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          style={[styles.emptyAction, { backgroundColor: colors.accent }]}
        >
          <Text style={[styles.emptyActionLabel, { color: colors.onAccent }]}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  variant = 'accent',
  disabled,
  loading,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'accent' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const bg =
    variant === 'danger'
      ? colors.danger
      : variant === 'ghost'
      ? colors.surfaceAlt
      : colors.accent;
  const fg =
    variant === 'ghost' ? colors.text : colors.onAccent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.primaryButton,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[styles.primaryButtonLabel, { color: fg }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Banner({
  tone = 'warning',
  title,
  message,
  actionLabel,
  onAction,
}: {
  tone?: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  const toneColor =
    tone === 'danger'
      ? colors.danger
      : tone === 'success'
      ? colors.success
      : tone === 'info'
      ? colors.accent
      : colors.warning;
  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: colors.surface,
          borderColor: toneColor,
        },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.bannerTitle, { color: colors.text }]}>
          {title}
        </Text>
        {message ? (
          <Text style={[styles.bannerMessage, { color: colors.textMuted }]}>
            {message}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button">
          <Text style={[styles.bannerAction, { color: toneColor }]}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  card: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
    overflow: 'hidden',
  },
  cardPadded: { padding: 16 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    marginTop: 6,
  },
  sectionTitle: { fontSize: 17, fontWeight: '700', letterSpacing: 0.2 },
  sectionSubtitle: { fontSize: 12.5, marginTop: 2 },
  statTile: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    minWidth: 100,
  },
  statAccent: { width: 22, height: 3, borderRadius: 2, marginBottom: 8 },
  statLabel: { fontSize: 11.5, fontWeight: '600', letterSpacing: 0.4 },
  statValue: { fontSize: 18, fontWeight: '800', marginTop: 3 },
  statDetail: { fontSize: 11.5, marginTop: 2 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chipLabel: { fontSize: 12.5, fontWeight: '700' },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 34,
    justifyContent: 'center',
  },
  empty: { alignItems: 'center', paddingVertical: 42, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginTop: 12, textAlign: 'center' },
  emptyMessage: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  emptyAction: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
  emptyActionLabel: { fontSize: 14, fontWeight: '700' },
  primaryButton: {
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 18,
  },
  primaryButtonLabel: { fontSize: 15, fontWeight: '700' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 13,
    marginBottom: 12,
    gap: 10,
  },
  bannerTitle: { fontSize: 13.5, fontWeight: '700' },
  bannerMessage: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  bannerAction: { fontSize: 13, fontWeight: '700', padding: 6 },
});
