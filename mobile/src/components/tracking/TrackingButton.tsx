import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

interface TrackingButtonProps {
  label: string;
  onPress: () => void;
  variant: 'primary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
}

const BG: Record<TrackingButtonProps['variant'], string> = {
  primary: '#2563EB',
  danger: '#E5484D',
};

/** Full-width action button with loading and disabled support. */
export function TrackingButton({
  label,
  onPress,
  variant,
  disabled,
  loading,
}: TrackingButtonProps) {
  const isDisabled = disabled || loading;
  const background = isDisabled ? '#9AA0A6' : BG[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={styles.content}>
        {loading ? <ActivityIndicator color="#fff" /> : null}
        <ThemedText style={styles.label}>{label}</ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  label: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
});