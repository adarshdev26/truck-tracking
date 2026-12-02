import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { InfoTile } from '@/components/tracking/InfoTile';
import { StatusBadge } from '@/components/tracking/StatusBadge';
import { TrackingBanner } from '@/components/tracking/TrackingBanner';
import { TrackingButton } from '@/components/tracking/TrackingButton';
import { DEMO_DRIVER } from '@/constants/demo';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useDriverTracking } from '@/hooks/use-driver-tracking';
import type { LocationPermissionStatus } from '@/types/tracking';
import {
  formatAccuracy,
  formatCoordinate,
  formatHeading,
  formatSpeed,
  formatTimestamp,
} from '@/utils/format';

const PERMISSION_LABEL: Record<LocationPermissionStatus, string> = {
  granted: 'Granted',
  denied: 'Denied',
  undetermined: 'Not requested',
};

type Tone = 'ok' | 'warn' | 'info' | 'muted' | 'error';

const TONE_COLOR: Record<Tone, string> = {
  ok: '#1DB954',
  warn: '#F59E0B',
  info: '#2563EB',
  muted: '#8A8F98',
  error: '#E5484D',
};

interface StatusInfo {
  label: string;
  tone: Tone;
}

export default function DriverTrackingScreen() {
  const { isAuthenticated, logout } = useAuth();
  const {
    permissionStatus,
    backgroundPermissionStatus,
    trackingStatus,
    location,
    error,
    isLocating,
    startTracking,
    stopTracking,
    isSyncing,
    pendingSyncCount,
    lastSyncAt,
    lastSyncError,
    isOnline,
  } = useDriverTracking();

  const isTracking = trackingStatus === 'tracking';
  const permissionGranted = permissionStatus === 'granted';
  const backgroundGranted = backgroundPermissionStatus === 'granted';

  if (!isAuthenticated) {
    return null;
  }

  const handleLogout = async () => {
    await logout();
  };

  const handleStartJourney = async () => {
    await startTracking();
  };

  const handleStopJourney = async () => {
    await stopTracking();
  };

  const gpsState: StatusInfo = !permissionGranted
    ? { label: 'Unavailable', tone: 'error' }
    : isLocating
      ? { label: 'Acquiring…', tone: 'info' }
      : location
        ? { label: 'Available', tone: 'ok' }
        : isTracking
          ? { label: 'Waiting for fix', tone: 'warn' }
          : { label: 'Idle', tone: 'muted' };

  const internetState: StatusInfo =
    isOnline === true
      ? { label: 'Connected', tone: 'ok' }
      : isOnline === false
        ? { label: 'Offline', tone: 'error' }
        : { label: 'Unknown', tone: 'muted' };

  const syncState: StatusInfo = !permissionGranted
    ? { label: 'Location permission required', tone: 'warn' }
    : isSyncing
      ? { label: 'Syncing pending locations', tone: 'info' }
      : isOnline === false
        ? { label: 'Offline – tracking continues', tone: 'warn' }
        : pendingSyncCount > 0
          ? { label: `Pending locations: ${pendingSyncCount}`, tone: 'info' }
          : lastSyncAt != null
            ? { label: 'Up to date', tone: 'ok' }
            : { label: 'Awaiting location data', tone: 'muted' };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.driverCard}>
              <View style={styles.avatar}>
                <ThemedText style={styles.avatarText}>
                  {DEMO_DRIVER.name.charAt(0)}
                </ThemedText>
              </View>
              <View style={styles.driverInfo}>
                <ThemedText type="default" style={styles.driverName}>
                  {DEMO_DRIVER.name}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Truck {DEMO_DRIVER.truckNumber}
                </ThemedText>
              </View>
            </View>
            <View style={styles.headerActions}>
              <StatusBadge status={trackingStatus} />
              <View style={styles.logoutButtonWrapper}>
                <TrackingButton
                  label="Logout"
                  variant="secondary"
                  onPress={handleLogout}
                />
              </View>
            </View>
          </View>

          {/* Primary tracking control */}
          <View style={styles.controlCard}>
            <View style={styles.controlHeader}>
              <View
                style={[
                  styles.statusDot,
                  isTracking ? styles.statusDotActive : styles.statusDotIdle,
                ]}
              />
              <ThemedText type="default" style={styles.controlTitle}>
                {isTracking ? 'Tracking active' : 'Tracking stopped'}
              </ThemedText>
            </View>
            {isLocating ? (
              <ThemedText type="small" themeColor="textSecondary">
                Acquiring GPS fix…
              </ThemedText>
            ) : null}
            <View style={styles.actions}>
              <TrackingButton
                label="Start Tracking"
                variant="primary"
                onPress={handleStartJourney}
                loading={isLocating}
                disabled={isTracking}
              />
              <TrackingButton
                label="Stop Tracking"
                variant="danger"
                onPress={handleStopJourney}
                disabled={!isTracking && !isLocating}
              />
            </View>
          </View>

          {/* Permission / error banners */}
          {!permissionGranted && !error ? (
            <TrackingBanner
              variant="warning"
              title="Location permission required"
              message={`Foreground location permission is "${PERMISSION_LABEL[permissionStatus].toLowerCase()}". Tap Start Tracking to grant it.`}
            />
          ) : null}

          {permissionGranted && !backgroundGranted && !error ? (
            <TrackingBanner
              variant="warning"
              title="Background permission needed"
              message={`Background location is "${PERMISSION_LABEL[backgroundPermissionStatus].toLowerCase()}". Tap Start Tracking and choose "Allow all the time" to keep recording while minimized or with the screen locked.`}
            />
          ) : null}

          {error ? (
            <TrackingBanner
              variant="error"
              title="Tracking unavailable"
              message={error.message}
            />
          ) : null}

          {/* Status overview */}
          <View style={styles.sectionHeader}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
              Status
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Background: {PERMISSION_LABEL[backgroundPermissionStatus]}
            </ThemedText>
          </View>

          <View style={styles.row}>
            <InfoTile
              label="GPS"
              value={gpsState.label}
              valueColor={TONE_COLOR[gpsState.tone]}
            />
            <InfoTile label="Accuracy" value={formatAccuracy(location?.accuracy)} />
          </View>

          <View style={styles.row}>
            <InfoTile label="Last GPS update" value={formatTimestamp(location?.timestamp)} />
            <InfoTile
              label="Internet"
              value={internetState.label}
              valueColor={TONE_COLOR[internetState.tone]}
            />
          </View>

          <View style={[styles.syncCard, { borderLeftColor: TONE_COLOR[syncState.tone] }]}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.syncLabel}>
              Sync status
            </ThemedText>
            <ThemedText
              type="default"
              style={[styles.syncValue, { color: TONE_COLOR[syncState.tone] }]}
            >
              {syncState.label}
            </ThemedText>
            {lastSyncAt != null ? (
              <ThemedText type="small" themeColor="textSecondary">
                Last successful sync: {formatTimestamp(lastSyncAt)}
              </ThemedText>
            ) : null}
            {lastSyncError ? (
              <ThemedText type="small" themeColor="error">
                {lastSyncError}
              </ThemedText>
            ) : null}
          </View>

          {/* Live metrics */}
          <View style={styles.sectionHeader}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
              Live location
            </ThemedText>
          </View>

          <View style={styles.row}>
            <InfoTile label="Latitude" value={formatCoordinate(location?.latitude)} mono />
            <InfoTile label="Longitude" value={formatCoordinate(location?.longitude)} mono />
          </View>

          <View style={styles.row}>
            <InfoTile label="Speed" value={formatSpeed(location?.speed)} />
            <InfoTile label="Heading" value={formatHeading(location?.heading)} />
          </View>
        </ScrollView>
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
  content: {
    padding: Spacing.four,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  logoutButtonWrapper: {
    minWidth: 84,
  },
  driverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    flex: 1,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '800',
  },
  driverInfo: {
    gap: Spacing.one,
    flex: 1,
  },
  driverName: {
    fontWeight: '700',
    fontSize: 18,
  },
  controlCard: {
    backgroundColor: 'rgba(127, 127, 127, 0.08)',
    borderRadius: 18,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  controlHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  controlTitle: {
    fontWeight: '700',
    fontSize: 18,
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  statusDotActive: {
    backgroundColor: '#1DB954',
  },
  statusDotIdle: {
    backgroundColor: '#8A8F98',
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.one,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  syncCard: {
    borderLeftWidth: 4,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.one,
    backgroundColor: 'rgba(127, 127, 127, 0.08)',
  },
  syncLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '700',
  },
  syncValue: {
    fontWeight: '700',
  },
});