import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

interface InfoTileProps {
  label: string;
  value: string;
  /** Use a monospace font for coordinates and numbers. */
  mono?: boolean;
  /** Optional accent color for the value text. */
  valueColor?: string;
}

/** A compact label/value tile used to display a single tracked metric. */
export function InfoTile({ label, value, mono, valueColor }: InfoTileProps) {
  return (
    <View style={styles.tile}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
        {label}
      </ThemedText>
      <ThemedText
        type={mono ? 'code' : 'default'}
        style={[styles.value, mono && styles.mono, valueColor ? { color: valueColor } : null]}
        numberOfLines={1}
      >
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderRadius: 16,
    backgroundColor: 'rgba(127, 127, 127, 0.08)',
  },
  label: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  value: {
    fontWeight: '600',
  },
  mono: {
    fontSize: 15,
  },
});