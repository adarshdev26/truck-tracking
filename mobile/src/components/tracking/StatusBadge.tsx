import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { TrackingStatus } from '@/types/tracking';

interface StatusBadgeProps {
  status: TrackingStatus;
}

const STATUS_LABEL: Record<TrackingStatus, string> = {
  idle: 'Idle',
  tracking: 'Tracking',
  error: 'Error',
};

const STATUS_COLOR: Record<TrackingStatus, string> = {
  idle: '#8A8F98',
  tracking: '#1DB954',
  error: '#E5484D',
};

/** A small colored pill that communicates the current tracking status. */
export function StatusBadge({ status }: StatusBadgeProps) {
  const color = STATUS_COLOR[status];

  return (
    <View style={[styles.badge, { backgroundColor: color + '22', borderColor: color }]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <ThemedText style={[styles.label, { color }]}>{STATUS_LABEL[status]}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});