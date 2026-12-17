/**
 * Confirmation dialog (used before every deletion — nothing is ever removed
 * without an explicit user confirmation) and the animated Smart Scan button.
 */
import React, { useEffect } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeContext';
import { ActivityIndicator } from 'react-native';

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'accent';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const confirmBg = tone === 'danger' ? colors.danger : colors.accent;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <View
          style={[
            styles.dialog,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          {message ? (
            <Text style={[styles.message, { color: colors.textMuted }]}>
              {message}
            </Text>
          ) : null}
          <View style={styles.actions}>
            {cancelLabel ? (
              <Pressable
                onPress={onCancel}
                disabled={loading}
                accessibilityRole="button"
                style={[
                  styles.action,
                  { backgroundColor: colors.surfaceAlt },
                ]}
              >
                <Text style={[styles.actionLabel, { color: colors.text }]}>
                  {cancelLabel}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={onConfirm}
              disabled={loading}
              accessibilityRole="button"
              style={[
                styles.action,
                { backgroundColor: confirmBg, opacity: loading ? 0.6 : 1 },
              ]}
            >
              {loading ? (
                <ActivityIndicator color={colors.onAccent} />
              ) : (
                <Text
                  style={[
                    styles.actionLabel,
                    { color: colors.onAccent },
                  ]}
                >
                  {confirmLabel}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Smart Scan launch button. Pulses gently with Reanimated while a scan runs.
 */
export function ScanButton({
  label = 'Smart Scan',
  scanning,
  onPress,
}: {
  label?: string;
  scanning?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (scanning) {
      pulse.value = withRepeat(
        withTiming(1.045, { duration: 650, easing: Easing.inOut(Easing.quad) }),
        -1,
        true
      );
    } else {
      pulse.value = withTiming(1, { duration: 200 });
    }
  }, [scanning, pulse]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={onPress}
        disabled={scanning}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [
          styles.scanButton,
          {
            backgroundColor: colors.accent,
            opacity: scanning ? 0.85 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <View style={styles.scanInner}>
          {scanning ? (
            <ActivityIndicator color={colors.onAccent} />
          ) : (
            <Text style={[styles.scanLabel, { color: colors.onAccent }]}>
              {label}
            </Text>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  dialog: {
    width: '100%',
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
  },
  title: { fontSize: 16.5, fontWeight: '800' },
  message: { fontSize: 13.5, marginTop: 8, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  action: {
    flex: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    padding: 10,
  },
  actionLabel: { fontSize: 14, fontWeight: '700' },
  scanButton: {
    borderRadius: 16,
    shadowColor: '#4C8DFF',
    shadowOpacity: 0.4,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  scanInner: {
    minHeight: 54,
    paddingHorizontal: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanLabel: { fontSize: 16, fontWeight: '800', letterSpacing: 0.3 },
});
