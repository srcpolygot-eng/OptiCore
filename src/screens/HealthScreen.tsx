/**
 * Device Health Dashboard.
 *
 * Every value is read from real platform APIs (BatteryManager, PowerManager,
 * ActivityManager, Build, /proc). Values the platform does not expose are
 * shown as "not reported" — never simulated.
 */
import React, { useCallback, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import {
  Banner,
  Card,
  Screen,
  SectionHeader,
  StatTile,
} from '../components/Primitives';
import { RingProgress, SegmentBar } from '../components/Progress';
import { BatteryIcon, ChipIcon, RefreshIcon, ShieldIcon } from '../components/Icons';
import {
  health,
  type BatteryInfo,
  type DeviceInfo,
  type MemoryInfo,
} from '../native/OptiCore';
import {
  BATTERY_STATUS_LABELS,
  PLUGGED_LABELS,
  THERMAL_LABELS,
  formatBytes,
  formatPercent,
} from '../utils/format';

function InfoRow({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: { text: string; textMuted: string };
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={[styles.infoLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text
        style={[styles.infoValue, { color: colors.text }]}
        numberOfLines={2}
      >
        {value}
      </Text>
    </View>
  );
}

export default function HealthScreen() {
  const { colors } = useTheme();
  const [battery, setBattery] = useState<BatteryInfo | null>(null);
  const [memory, setMemory] = useState<MemoryInfo | null>(null);
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [b, m, d] = await Promise.all([
        health.getBattery(),
        health.getMemory(),
        health.getDeviceInfo(),
      ]);
      setBattery(b);
      setMemory(m);
      setDevice(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Health read failed');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const ramUsed = memory ? memory.totalMem - memory.availMem : 0;
  const ramPercent = memory?.totalMem ? (ramUsed / memory.totalMem) * 100 : 0;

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
        {error ? (
          <Banner
            tone="danger"
            title="Read failed"
            message={error}
            actionLabel="Retry"
            onAction={load}
          />
        ) : null}

        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.screenTitle, { color: colors.text }]}>
              Device Health
            </Text>
            <Text style={[styles.screenSub, { color: colors.textMuted }]}>
              Live platform readings — nothing is boosted or simulated.
            </Text>
          </View>
          <Pressable
            onPress={onRefresh}
            accessibilityRole="button"
            accessibilityLabel="Refresh"
            hitSlop={10}
            style={styles.refreshButton}
          >
            <RefreshIcon size={20} color={colors.accent} />
          </Pressable>
        </View>

        {/* Battery */}
        <SectionHeader title="Battery" />
        <Card>
          {battery?.present ? (
            <View style={styles.batteryRow}>
              <RingProgress
                percent={Math.max(0, battery.percent ?? 0)}
                size={110}
                strokeWidth={10}
                centerLabel={formatPercent(battery.percent)}
                centerDetail={battery.charging ? 'charging' : 'level'}
              />
              <View style={{ flex: 1, gap: 8 }}>
                <StatTile
                  label="STATUS"
                  value={BATTERY_STATUS_LABELS[battery.status ?? 5] ?? 'Unknown'}
                  detail={PLUGGED_LABELS[battery.plugged ?? 0]}
                  tone={battery.charging ? 'success' : 'accent'}
                  style={{ minWidth: 0 }}
                />
                <StatTile
                  label="TEMPERATURE"
                  value={
                    (battery.temperatureC ?? -1) >= 0
                      ? `${battery.temperatureC?.toFixed(1)} °C`
                      : 'Not reported'
                  }
                  tone="accentAlt"
                  style={{ minWidth: 0 }}
                />
                <StatTile
                  label="THERMAL"
                  value={
                    battery.thermalStatus !== undefined && battery.thermalStatus >= 0
                      ? THERMAL_LABELS[battery.thermalStatus] ?? 'Unknown'
                      : 'Not supported'
                  }
                  tone={
                    (battery.thermalStatus ?? 0) >= 3
                      ? 'danger'
                      : (battery.thermalStatus ?? 0) >= 1
                      ? 'warning'
                      : 'success'
                  }
                  style={{ minWidth: 0 }}
                />
              </View>
            </View>
          ) : (
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>
              No battery information exposed by this device.
            </Text>
          )}
          {battery?.present ? (
            <View style={styles.batteryExtras}>
              <InfoRow
                label="Health"
                value={String(battery.health ?? 'unknown')}
                colors={colors}
              />
              {battery.voltageMv !== undefined && battery.voltageMv > 0 ? (
                <InfoRow label="Voltage" value={`${battery.voltageMv} mV`} colors={colors} />
              ) : null}
              {battery.currentNowMa !== undefined && battery.currentNowMa !== -1 ? (
                <InfoRow
                  label="Current"
                  value={`${(battery.currentNowMa / 1000).toFixed(2)} mA`}
                  colors={colors}
                />
              ) : null}
            </View>
          ) : null}
        </Card>

        {/* Memory */}
        <SectionHeader title="Memory (RAM)" />
        <Card>
          <View style={styles.statsRow}>
            <StatTile
              label="TOTAL"
              value={formatBytes(memory?.totalMem)}
              style={{ flex: 1 }}
            />
            <StatTile
              label="IN USE"
              value={formatBytes(memory ? ramUsed : undefined)}
              tone="accentAlt"
              style={{ flex: 1 }}
            />
            <StatTile
              label="AVAILABLE"
              value={formatBytes(memory?.availMem)}
              tone="success"
              style={{ flex: 1 }}
            />
          </View>
          <View style={{ marginTop: 12 }}>
            <SegmentBar
              total={memory?.totalMem ?? 1}
              segments={[{ value: ramUsed, color: colors.accent }]}
            />
            <Text style={[styles.ramCaption, { color: colors.textMuted }]}>
              {formatPercent(ramPercent)} of physical RAM in use
            </Text>
          </View>
          {memory?.lowMemory ? (
            <Banner
              tone="warning"
              title="Low memory"
              message="Android reports the system is low on memory. Close heavy apps if things feel slow."
            />
          ) : null}
          <Text style={[styles.note, { color: colors.textFaint }]}>
            Java heap of the OptiCore process: {formatBytes(memory?.javaTotalMem)}{' '}
            allocated, {formatBytes(memory?.javaFreeMem)} free.
          </Text>
        </Card>

        {/* Device */}
        <SectionHeader title="Device & processor" />
        <Card>
          {device ? (
            <>
              <View style={styles.deviceHeader}>
                <View
                  style={[
                    styles.deviceIcon,
                    { backgroundColor: colors.accentSoft },
                  ]}
                >
                  <ChipIcon size={24} color={colors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.deviceName, { color: colors.text }]}>
                    {device.manufacturer} {device.model}
                  </Text>
                  <Text style={[styles.deviceSub, { color: colors.textMuted }]}>
                    Android {device.androidVersion} · API {device.sdkInt}
                  </Text>
                </View>
              </View>
              <InfoRow label="Brand" value={device.brand} colors={colors} />
              <InfoRow label="Device codename" value={device.device} colors={colors} />
              <InfoRow label="Product" value={device.product} colors={colors} />
              <InfoRow label="Hardware" value={device.hardware} colors={colors} />
              <InfoRow
                label="CPU architecture"
                value={`${device.cpuArch} · ${device.cpuCores} cores · max ${
                  device.cpuMaxFreqKhz > 0
                    ? `${(device.cpuMaxFreqKhz / 1e6).toFixed(2)} GHz`
                    : 'not reported'
                }`}
                colors={colors}
              />
              <InfoRow
                label="ABIs"
                value={device.supportedAbis?.join(', ') || device.cpuAbi}
                colors={colors}
              />
              {device.cpuProcessor && device.cpuProcessor !== device.cpuHardware ? (
                <InfoRow label="Processor" value={device.cpuProcessor} colors={colors} />
              ) : null}
              <InfoRow label="Security patch" value={device.securityPatch} colors={colors} />
              <InfoRow label="Build" value={device.buildFingerprint} colors={colors} />
            </>
          ) : (
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>
              Reading device information…
            </Text>
          )}
        </Card>

        <View style={styles.privacyRow}>
          <ShieldIcon size={18} color={colors.success} />
          <Text style={[styles.privacyText, { color: colors.textMuted }]}>
            All readings stay on your device. OptiCore does not run fake
            "boosters" — Android manages RAM and battery itself.
          </Text>
        </View>

        <View style={{ height: 30 }} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 18, paddingBottom: 20 },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  screenTitle: { fontSize: 24, fontWeight: '900' },
  screenSub: { fontSize: 12.5, marginTop: 4 },
  refreshButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  batteryRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  batteryExtras: { marginTop: 12 },
  statsRow: { flexDirection: 'row', gap: 10 },
  ramCaption: { fontSize: 11.5, marginTop: 8 },
  note: { fontSize: 11, marginTop: 10, lineHeight: 16 },
  deviceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  deviceIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceName: { fontSize: 16, fontWeight: '800' },
  deviceSub: { fontSize: 12, marginTop: 2 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    gap: 14,
  },
  infoLabel: { fontSize: 12.5, fontWeight: '600', width: 120 },
  infoValue: { fontSize: 12.5, flex: 1, textAlign: 'right' },
  privacyRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 4,
  },
  privacyText: { flex: 1, fontSize: 11.5, lineHeight: 17 },
});
