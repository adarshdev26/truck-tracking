import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TrackingButton } from '@/components/tracking/TrackingButton';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';

const BRAND = {
  header: '#0B2A4A',
  headerSubtitle: 'rgba(255, 255, 255, 0.72)',
  accent: '#F59E0B',
  logo: '#1E5AA8',
};

export default function DriverLoginScreen() {
  const { login, isRestoring, isAuthenticated } = useAuth();
  const theme = useTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<'username' | 'password' | null>(null);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      setError('Enter your username and password to sign in.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await login(username.trim(), password);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      setError(
        message && message !== 'Login failed'
          ? message
          : 'Invalid username or password. Please try again.',
      );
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

  const inputBorder = (field: 'username' | 'password') =>
    focusedField === field ? theme.primary : 'rgba(127, 127, 127, 0.35)';

  return (
    <ThemedView style={styles.container} onTouchStart={dismissKeyboard}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.flex}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.content}>
              <View style={styles.brandHeader}>
                <View style={styles.logo}>
                  <ThemedText style={styles.logoText}>TT</ThemedText>
                </View>
                <ThemedText style={styles.brandTitle}>TruckTrack</ThemedText>
                <ThemedText style={styles.brandSubtitle}>Driver Fleet Tracking</ThemedText>
                <View style={styles.accentBar} />
              </View>

              <View
                style={[
                  styles.card,
                  { backgroundColor: theme.background, borderColor: 'rgba(127, 127, 127, 0.18)' },
                ]}
              >
                <ThemedText type="subtitle" style={styles.cardTitle}>
                  Sign in
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.cardSubtitle}>
                  Access your assigned truck and start tracking.
                </ThemedText>

                {error ? (
                  <ThemedView style={styles.errorContainer}>
                    <ThemedText type="small" themeColor="error" style={styles.errorText}>
                      {error}
                    </ThemedText>
                  </ThemedView>
                ) : null}

                <View style={styles.field}>
                  <ThemedText type="small" style={[styles.label, { color: theme.text }]}>
                    Username
                  </ThemedText>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.backgroundElement,
                        borderColor: inputBorder('username'),
                        color: theme.text,
                      },
                    ]}
                    value={username}
                    onChangeText={setUsername}
                    onFocus={() => setFocusedField('username')}
                    onBlur={() => setFocusedField(null)}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="username"
                    textContentType="username"
                    placeholder="Enter username"
                    placeholderTextColor={theme.textSecondary}
                    returnKeyType="next"
                    editable={!isLoading}
                  />
                </View>

                <View style={styles.field}>
                  <ThemedText type="small" style={[styles.label, { color: theme.text }]}>
                    Password
                  </ThemedText>
                  <View style={styles.passwordRow}>
                    <TextInput
                      style={[
                        styles.input,
                        styles.passwordInput,
                        {
                          backgroundColor: theme.backgroundElement,
                          borderColor: inputBorder('password'),
                          color: theme.text,
                        },
                      ]}
                      value={password}
                      onChangeText={setPassword}
                      onFocus={() => setFocusedField('password')}
                      onBlur={() => setFocusedField(null)}
                      secureTextEntry={!showPassword}
                      autoComplete="password"
                      textContentType="password"
                      placeholder="Enter password"
                      placeholderTextColor={theme.textSecondary}
                      returnKeyType="go"
                      onSubmitEditing={handleLogin}
                      editable={!isLoading}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                      onPress={() => setShowPassword((prev) => !prev)}
                      style={({ pressed }) => [
                        styles.toggle,
                        {
                          backgroundColor: theme.backgroundElement,
                          borderColor: inputBorder('password'),
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <ThemedText style={[styles.toggleText, { color: theme.primary }]}>
                        {showPassword ? 'Hide' : 'Show'}
                      </ThemedText>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.submit}>
                  <TrackingButton
                    label="Sign In"
                    variant="primary"
                    onPress={handleLogin}
                    loading={isLoading}
                    disabled={isLoading}
                  />
                </View>
              </View>

              <ThemedText type="small" themeColor="textSecondary" style={styles.footer}>
                Fleet Operations · Secure Driver Access
              </ThemedText>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: Spacing.four,
  },
  content: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: Spacing.four,
  },
  brandHeader: {
    backgroundColor: BRAND.header,
    borderRadius: 20,
    padding: Spacing.five,
    alignItems: 'center',
    gap: Spacing.two,
  },
  logo: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: BRAND.logo,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.one,
  },
  logoText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1,
  },
  brandTitle: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  brandSubtitle: {
    color: BRAND.headerSubtitle,
    fontSize: 14,
    fontWeight: '500',
  },
  accentBar: {
    width: 48,
    height: 4,
    borderRadius: 2,
    backgroundColor: BRAND.accent,
    marginTop: Spacing.one,
  },
  card: {
    borderWidth: 1,
    borderRadius: 20,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  cardTitle: {
    fontSize: 26,
    lineHeight: 32,
  },
  cardSubtitle: {
    marginTop: -Spacing.one,
  },
  errorContainer: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderRadius: 10,
    padding: Spacing.two,
  },
  errorText: {
    lineHeight: 18,
  },
  field: {
    gap: Spacing.one,
  },
  label: {
    fontWeight: '700',
    fontSize: 13,
    letterSpacing: 0.3,
  },
  input: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 16,
    fontWeight: '500',
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.two,
  },
  passwordInput: {
    flex: 1,
  },
  toggle: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toggleText: {
    fontWeight: '700',
    fontSize: 15,
  },
  submit: {
    marginTop: Spacing.one,
  },
  footer: {
    textAlign: 'center',
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});