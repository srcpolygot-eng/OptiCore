/**
 * Storage ring (SVG, blue→purple gradient) and stacked category bar.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useTheme } from '../theme/ThemeContext';

export function RingProgress({
  percent,
  size = 132,
  strokeWidth = 12,
  centerLabel,
  centerDetail,
  trackColor,
}: {
  percent: number; // 0..100
  size?: number;
  strokeWidth?: number;
  centerLabel?: string;
  centerDetail?: string;
  trackColor?: string;
}) {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (clamped / 100) * circumference;
  const track = trackColor ?? colors.surfaceAlt;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="opticoreRing" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={colors.accent} />
            <Stop offset="100%" stopColor={colors.accentAlt} />
          </LinearGradient>
        </Defs>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={track}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="url(#opticoreRing)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${dash} ${circumference - dash}`}
          strokeDashoffset={circumference / 4}
        />
      </Svg>
      <View style={styles.center}>
        {centerLabel ? (
          <Text style={[styles.centerLabel, { color: colors.text }]}>
            {centerLabel}
          </Text>
        ) : null}
        {centerDetail ? (
          <Text style={[styles.centerDetail, { color: colors.textMuted }]}>
            {centerDetail}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export interface Segment {
  value: number;
  color: string;
  label?: string;
}

export function SegmentBar({
  segments,
  total,
  height = 14,
}: {
  segments: Segment[];
  total: number;
  height?: number;
}) {
  const { colors } = useTheme();
  const sum = segments.reduce((acc, s) => acc + s.value, 0);
  const scale = total > 0 ? Math.min(1, sum / total) : 0;
  return (
    <View
      style={[
        styles.track,
        { backgroundColor: colors.surfaceAlt, height, borderRadius: height / 2 },
      ]}
      accessibilityLabel={
        segments
          .filter((s) => s.label)
          .map((s) => `${s.label}`)
          .join(', ') || undefined
      }
    >
      {scale > 0 &&
        segments.map((segment, index) => {
          const width = total > 0 ? (segment.value / total) * 100 : 0;
          if (width <= 0) return null;
          return (
            <View
              key={`${segment.label ?? 'seg'}-${index}`}
              style={{
                width: `${width}%`,
                height,
                backgroundColor: segment.color,
                borderTopLeftRadius: index === 0 ? height / 2 : 0,
                borderBottomLeftRadius: index === 0 ? height / 2 : 0,
                borderTopRightRadius:
                  index === segments.length - 1 ? height / 2 : 0,
                borderBottomRightRadius:
                  index === segments.length - 1 ? height / 2 : 0,
              }}
            />
          );
        })}
    </View>
  );
}

/** Thin linear progress used by scans. */
export function LinearProgress({
  progress, // 0..1
  color,
}: {
  progress: number;
  color?: string;
}) {
  const { colors } = useTheme();
  const value = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return (
    <View
      style={[
        styles.track,
        { backgroundColor: colors.surfaceAlt, height: 6, borderRadius: 3, marginTop: 8 },
      ]}
    >
      <View
        style={{
          width: `${value * 100}%`,
          height: 6,
          borderRadius: 3,
          backgroundColor: color ?? colors.accent,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', alignItems: 'center' },
  centerLabel: { fontSize: 24, fontWeight: '800' },
  centerDetail: { fontSize: 11.5, marginTop: 2 },
  track: { width: '100%', overflow: 'hidden', flexDirection: 'row' },
});
