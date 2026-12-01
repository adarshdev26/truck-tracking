import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

interface TrackingBannerProps {
  variant: 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

const VARIANT_COLOR: Record<TrackingBannerProps['variant'], string> = {
  error: '#E5484D',
  warning: '#F59E0B',
  info: '#2563EB',
};

/** Inline banner used to surface permission, service and GPS problems. */
export function TrackingBanner({ variant, title, message }: TrackingBannerProps) {
  const color = VARIANT_COLOR[variant];

  return (
    <View style={[styles.banner, { borderLeftColor: color, backgroundColor: color + '14' }]}>
      <ThemedText style={[styles.title, { color }]}>{title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
        {message}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderLeftWidth: 4,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.one,
  },
  title: {
    fontWeight: '700',
    fontSize: 15,
  },
  message: {
    lineHeight: 20,
  },
});