/**
 * List row for a media/document file with optional selection checkbox,
 * thumbnail for images, and a trailing action slot.
 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { MediaItem } from '../native/OptiCore';
import {
  formatDate,
  formatBytes,
  isImage,
} from '../utils/format';
import {
  AudioIcon,
  CheckIcon,
  DocumentIcon,
  EyeIcon,
  ImageIcon,
  VideoIcon,
} from './Icons';

function TypeIcon({ item, color }: { item: MediaItem; color: string }) {
  const size = 22;
  if (item.mime?.startsWith('video/')) return <VideoIcon size={size} color={color} />;
  if (item.mime?.startsWith('audio/')) return <AudioIcon size={size} color={color} />;
  if (item.mime?.startsWith('image/')) return <ImageIcon size={size} color={color} />;
  return <DocumentIcon size={size} color={color} />;
}

export function FileRow({
  item,
  selected,
  onSelect,
  onPress,
  onPreview,
  subtitle,
  right,
}: {
  item: MediaItem;
  /** When provided the row shows a checkbox and toggles selection on tap. */
  selected?: boolean;
  onSelect?: (selected: boolean) => void;
  onPress?: () => void;
  /** Trailing preview/details button (shown when provided). */
  onPreview?: () => void;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const selectable = selected !== undefined;

  const handlePress = () => {
    if (selectable && onSelect) {
      onSelect(!selected);
    } else if (onPress) {
      onPress();
    }
  };

  const detailParts: string[] = [];
  if (item.size !== undefined) detailParts.push(formatBytes(item.size));
  if (item.dateModified) detailParts.push(formatDate(item.dateModified));
  if (item.width && item.height)
    detailParts.push(`${Math.round(item.width)}×${Math.round(item.height)}`);
  const detail = subtitle ?? detailParts.join(' · ');

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={item.name ?? 'file'}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: selected ? colors.accentSoft : colors.surface,
          borderColor: selected ? colors.accent : colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      {selectable ? (
        <View
          style={[
            styles.checkbox,
            {
              backgroundColor: selected ? colors.accent : 'transparent',
              borderColor: selected ? colors.accent : colors.textFaint,
            },
          ]}
        >
          {selected ? <CheckIcon size={14} color={colors.onAccent} /> : null}
        </View>
      ) : null}

      {isImage(item) ? (
        <Image
          source={{ uri: item.uri }}
          style={[styles.thumb, { backgroundColor: colors.surfaceAlt }]}
          resizeMode="cover"
        />
      ) : (
        <View
          style={[
            styles.thumbPlaceholder,
            { backgroundColor: colors.surfaceAlt },
          ]}
        >
          <TypeIcon item={item} color={colors.textMuted} />
        </View>
      )}

      <View style={{ flex: 1 }}>
        <Text
          style={[styles.name, { color: colors.text }]}
          numberOfLines={1}
        >
          {item.name ?? item.title ?? 'Unknown file'}
        </Text>
        {detail ? (
          <Text
            style={[styles.detail, { color: colors.textMuted }]}
            numberOfLines={1}
          >
            {detail}
          </Text>
        ) : null}
      </View>

      {onPreview ? (
        <Pressable
          onPress={onPreview}
          accessibilityRole="button"
          accessibilityLabel="Preview file"
          hitSlop={8}
          style={styles.previewButton}
        >
          <EyeIcon size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    marginBottom: 8,
    gap: 10,
    minHeight: 60,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: { width: 44, height: 44, borderRadius: 10 },
  thumbPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 13.5, fontWeight: '600' },
  detail: { fontSize: 11.5, marginTop: 2 },
  previewButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
