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
    triggerSync,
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

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <View>
              <ThemedText type="subtitle" style={styles.headerTitle}>
                Driver Tracking
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Milestone 5C · GPS + Backend Sync
              </ThemedText>
            </View>
            <View style={styles.headerActions}>
              <View style={styles.logoutButtonWrapper}>
                <TrackingButton
                  label="Logout"
                  variant="secondary"
                  onPress={handleLogout}
                />
              </View>
              <StatusBadge status={trackingStatus} />
            </View>
          </View>

          {/* Driver / vehicle card */}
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

          {/* Session & Sync status */}
          <View style={styles.statusCard}>
            <View style={styles.statusRow}>
              <View style={styles.statusItem}>
                <ThemedText type="small" themeColor="textSecondary">
                  Session
                </ThemedText>
                <ThemedText type="default" style={styles.statusValue}>
                  Active
                </ThemedText>
              </View>
              <View style={styles.statusItem}>
                <ThemedText type="small" themeColor="textSecondary">
                  GPS Tracking
                </ThemedText>
                <ThemedText type="default" style={styles.statusValue}>
                  {isTracking ? 'Active' : 'Stopped'}
                </ThemedText>
              </View>
              <View style={styles.statusItem}>
                <ThemedText type="small" themeColor="textSecondary">
                  Server Sync
                </ThemedText>
                <ThemedText type="default" style={styles.statusValue} themeColor={
                  isSyncing ? 'primary' : pendingSyncCount > 0 ? 'error' : 'text'
                }>
                  {isSyncing ? 'Syncing…' : pendingSyncCount > 0 ? `${pendingSyncCount} pending` : 'Up to date'}
                </ThemedText>
              </View>
            </View>
            {lastSyncAt && (
              <ThemedText type="small" themeColor="textSecondary" style={styles.lastSyncText}>
                Last successful sync: {formatTimestamp(lastSyncAt)}
              </ThemedText>
            )}
            {lastSyncError && (
              <ThemedText type="small" themeColor="error" style={styles.syncErrorText}>
                {lastSyncError}
              </ThemedText>
            )}
          </View>

          {/* Permission / error banners */}
          {!permissionGranted && !error ? (
            <TrackingBanner
              variant="warning"
              title="Location permission required"
              message={`Foreground location permission is "${PERMISSION_LABEL[permissionStatus].toLowerCase()}". Tap Start Journey to grant it.`}
            />
          ) : null}

          {permissionGranted && !backgroundGranted && !error ? (
            <TrackingBanner
              variant="warning"
              title="Background permission needed"
              message={`Background location is "${PERMISSION_LABEL[backgroundPermissionStatus].toLowerCase()}". Tap Start Journey and choose "Allow all the time" to keep recording while minimized or with the screen locked.`}
            />
          ) : null}

          {error ? (
            <TrackingBanner
              variant="error"
              title="Tracking unavailable"
              message={error.message}
            />
          ) : null}

          {/* Live metrics */}
          <View style={styles.sectionHeader}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
              Live location
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Background: {PERMISSION_LABEL[backgroundPermissionStatus]}
            </ThemedText>
          </View>

          <View style={styles.row}>
            <InfoTile label="Latitude" value={formatCoordinate(location?.latitude)} mono />
            <InfoTile label="Longitude" value={formatCoordinate(location?.longitude)} mono />
          </View>

          <View style={styles.row}>
            <InfoTile label="Accuracy" value={formatAccuracy(location?.accuracy)} />
            <InfoTile label="Speed" value={formatSpeed(location?.speed)} />
          </View>

          <View style={styles.row}>
            <InfoTile label="Heading" value={formatHeading(location?.heading)} />
            <InfoTile label="Last GPS update" value={formatTimestamp(location?.timestamp)} />
          </View>

          {/* Tracking state indicator */}
          <View style={[styles.trackingStatusRow, isTracking && styles.trackingStatusRowActive]}>
            <View
              style={[styles.statusDot, isTracking ? styles.statusDotActive : styles.statusDotIdle]}
            />
            <ThemedText type="small" style={styles.statusText}>
              {isTracking ? 'Background tracking active' : 'Tracking stopped'}
            </ThemedText>
          </View>

          {isLocating ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.locatingHint}>
              Acquiring GPS fix…
            </ThemedText>
          ) : null}

          {/* Sync status & manual trigger */}
          {pendingSyncCount > 0 && (
            <View style={styles.syncActions}>
              <TrackingButton
                label={`Sync Now (${pendingSyncCount} pending)`}
                variant="secondary"
                onPress={triggerSync}
                loading={isSyncing}
                disabled={isSyncing}
              />
            </View>
          )}

          {/* Actions */}
          <View style={styles.actions}>
            <TrackingButton
              label="Start Journey"
              variant="primary"
              onPress={handleStartJourney}
              loading={isLocating}
              disabled={isTracking}
            />
            <TrackingButton
              label="Stop Journey"
              variant="danger"
              onPress={handleStopJourney}
              disabled={!isTracking && !isLocating}
            />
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  headerTitle: {
    lineHeight: 38,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  logoutButtonWrapper: {
    minWidth: 80,
  },
  driverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 18,
    backgroundColor: 'rgba(127, 127, 127, 0.08)',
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
  },
  driverName: {
    fontWeight: '700',
    fontSize: 18,
  },
  statusCard: {
    backgroundColor: 'rgba(127, 127, 127, 0.08)',
    borderRadius: 12,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  statusItem: {
    flex: 1,
    minWidth: 100,
  },
  statusValue: {
    fontWeight: '600',
  },
  lastSyncText: {
    fontSize: 12,
  },
  syncErrorText: {
    fontSize: 12,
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
  trackingStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 12,
    backgroundColor: 'rgba(127, 127, 127, 0.08)',
  },
  trackingStatusRowActive: {
    backgroundColor: 'rgba(29, 185, 84, 0.12)',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusDotActive: {
    backgroundColor: '#1DB954',
  },
  statusDotIdle: {
    backgroundColor: '#8A8F98',
  },
  statusText: {
    fontWeight: '600',
  },
  locatingHint: {
    textAlign: 'center',
  },
  syncActions: {
    marginTop: Spacing.two,
  },
  actions: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
});