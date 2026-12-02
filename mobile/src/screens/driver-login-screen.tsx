import { Keyboard, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TrackingButton } from '@/components/tracking/TrackingButton';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { DEMO_DRIVER } from '@/constants/demo';

export default function DriverLoginScreen() {
  const { login, isRestoring, isAuthenticated } = useAuth();
  const [username, setUsername] = useState('driver');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      setError('Username and password are required');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await login(username, password);
    } catch {
      setError('Invalid credentials. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  if (isRestoring) {
    return (
      <ThemedView style={styles.container}>
        <ThemedView style={styles.loadingContainer}>
          <ThemedText type="default">Restoring session…</ThemedText>
        </ThemedView>
      </ThemedView>
    );
  }

  if (isAuthenticated) {
    return null;
  }

  const dismissKeyboard = () => Keyboard.dismiss();

  return (
    <ThemedView style={styles.container} onTouchStart={dismissKeyboard}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoiding}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : undefined}
      >
        <View style={styles.content}>
          <View style={styles.header}>
            <ThemedText type="subtitle" style={styles.title}>
              Driver Login
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Truck Tracking Demo
            </ThemedText>
          </View>

          <View style={styles.demoInfo}>
            <ThemedText type="small" themeColor="textSecondary">
              Demo account: <ThemedText type="small" style={{ fontWeight: '600' }}>{DEMO_DRIVER.name}</ThemedText>
              {'\n'}Truck: <ThemedText type="small" style={{ fontWeight: '600' }}>{DEMO_DRIVER.truckNumber}</ThemedText>
            </ThemedText>
          </View>

          {error ? (
            <ThemedView style={styles.errorContainer}>
              <ThemedText type="small" themeColor="error" style={styles.errorText}>
                {error}
              </ThemedText>
            </ThemedView>
          ) : null}

          <View style={styles.form}>
            <View style={styles.field}>
              <ThemedText type="small" style={styles.label}>
                Username
              </ThemedText>
              <TextInput
                style={styles.input}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoComplete="username"
                textContentType="username"
                placeholder="driver"
              />
            </View>

            <View style={styles.field}>
              <ThemedText type="small" style={styles.label}>
                Password
              </ThemedText>
              <View style={styles.passwordWrapper}>
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoComplete="password"
                  textContentType="password"
                  placeholder="Enter password"
                />
                <View style={styles.toggleButtonWrapper}>
                  <TrackingButton
                    label={showPassword ? 'Hide' : 'Show'}
                    variant="secondary"
                    onPress={() => setShowPassword(!showPassword)}
                  />
                </View>
              </View>
            </View>
          </View>

          <TrackingButton
            label="Start Journey"
            variant="primary"
            onPress={handleLogin}
            loading={isLoading}
            disabled={isLoading}
          />
        </View>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.four,
  },
  keyboardAvoiding: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.four,
  },
  title: {
    fontWeight: '700',
    marginBottom: Spacing.one,
  },
  demoInfo: {
    backgroundColor: 'rgba(127, 127, 127, 0.08)',
    borderRadius: 12,
    padding: Spacing.three,
    marginBottom: Spacing.four,
    textAlign: 'center',
  },
  errorContainer: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 8,
    padding: Spacing.two,
    marginBottom: Spacing.three,
  },
  errorText: {
    textAlign: 'center',
  },
  form: {
    gap: Spacing.three,
    marginBottom: Spacing.four,
  },
  field: {
    gap: Spacing.one,
  },
  label: {
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(127, 127, 127, 0.3)',
    borderRadius: 8,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  passwordWrapper: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'center',
  },
  toggleButtonWrapper: {
    flex: 0,
    minWidth: 80,
  },
  loginButton: {
    marginTop: Spacing.two,
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});