import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  FOREGROUND_SERVICE_NOTIFICATION,
  LOCATION_DISTANCE_INTERVAL_M,
  LOCATION_TASK_NAME,
  LOCATION_TIME_INTERVAL_MS,
} from '@/constants/demo';
import type {
  LocationPermissionStatus,
  LocationSnapshot,
  TrackingError,
  TrackingStatus,
} from '@/types/tracking';
import { loadLatestLocation } from '@/utils/location-storage';

interface UseDriverTrackingResult {
  permissionStatus: LocationPermissionStatus;
  backgroundPermissionStatus: LocationPermissionStatus;
  trackingStatus: TrackingStatus;
  location: LocationSnapshot | null;
  error: TrackingError | null;
  isLocating: boolean;
  startTracking: () => Promise<void>;
  stopTracking: () => Promise<void>;
}

/** Normalize an Expo permission response into our simpler status union. */
function toPermissionStatus(status: Location.PermissionStatus): LocationPermissionStatus {
  if (status === 'granted') return 'granted';
  if (status === 'denied') return 'denied';
  return 'undetermined';
}

/** Best-effort mapping from an unknown thrown value to a friendly message. */
function toTrackingError(error: unknown): TrackingError {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();

  if (lower.includes('permission') || lower.includes('unauthorized')) {
    return { type: 'permission-denied', message: 'Location permission is required to track.' };
  }
  if (lower.includes('service') || lower.includes('disabled')) {
    return {
      type: 'services-disabled',
      message: 'Location services are turned off. Enable them in device settings.',
    };
  }
  if (lower.includes('background')) {
    return {
      type: 'permission-denied',
      message: 'Background location permission is required to track in the background.',
    };
  }
  if (lower.includes('gps') || lower.includes('position') || lower.includes('timeout')) {
    return {
      type: 'gps-unavailable',
      message: 'Unable to get a GPS fix. Move to an open area and try again.',
    };
  }
  return { type: 'unknown', message: 'Something went wrong while starting location.' };
}

/**
 * Driver tracking with native background support.
 *
 * Design:
 * - A single module-scope Task Manager task (tasks/background-location.ts) owns
 *   the GPS subscription via Location.startLocationUpdatesAsync. We never run
 *   watchPositionAsync, so there is exactly one GPS subscription (no duplicates).
 * - The task persists each fix to disk; this hook reads that file to drive the UI.
 * - While the app is in the foreground and tracking, we poll the persisted file
 *   so the on-screen values stay live without opening a second GPS stream.
 * - When the user returns to the app, we reload the latest persisted fix at once.
 */
export function useDriverTracking(): UseDriverTrackingResult {
  const [permissionStatus, setPermissionStatus] =
    useState<LocationPermissionStatus>('undetermined');
  const [backgroundPermissionStatus, setBackgroundPermissionStatus] =
    useState<LocationPermissionStatus>('undetermined');
  const [trackingStatus, setTrackingStatus] = useState<TrackingStatus>('idle');
  const [location, setLocation] = useState<LocationSnapshot | null>(null);
  const [error, setError] = useState<TrackingError | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  // Avoid redundant state updates when the persisted fix has not changed.
  const lastTimestampRef = useRef<number | null>(null);

  /** Pull the newest persisted fix (if any) into component state. */
  const refreshLocation = useCallback(async () => {
    const latest = await loadLatestLocation();
    if (!latest) return;
    if (latest.timestamp !== lastTimestampRef.current) {
      lastTimestampRef.current = latest.timestamp;
      setLocation(latest);
    }
    setIsLocating(false);
  }, []);

  const stopTracking = useCallback(async () => {
    try {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    } catch (stopError) {
      console.warn('[use-driver-tracking] Failed to stop updates:', stopError);
    }
    setIsLocating(false);
    setTrackingStatus('idle');
    setError(null);
    // Keep the last known location visible after stopping.
  }, []);

  const startTracking = useCallback(async () => {
    setError(null);

    // 1) Device-level location services must be on.
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      setTrackingStatus('error');
      setError({
        type: 'services-disabled',
        message: 'Location services are disabled. Enable them in device settings.',
      });
      return;
    }

    // 2) Foreground (When-In-Use) permission.
    let foreground = await Location.getForegroundPermissionsAsync();
    if (foreground.status !== 'granted') {
      foreground = await Location.requestForegroundPermissionsAsync();
    }
    const foregroundNormalized = toPermissionStatus(foreground.status);
    setPermissionStatus(foregroundNormalized);
    if (foregroundNormalized !== 'granted') {
      setTrackingStatus('error');
      setError({
        type: 'permission-denied',
        message:
          foregroundNormalized === 'denied'
            ? 'Location permission was denied. Grant it in settings to track.'
            : 'Location permission has not been granted yet.',
      });
      return;
    }

    // 3) Background (Always) permission — required to keep tracking in background.
    let background = await Location.getBackgroundPermissionsAsync();
    if (background.status !== 'granted') {
      background = await Location.requestBackgroundPermissionsAsync();
    }
    const backgroundNormalized = toPermissionStatus(background.status);
    setBackgroundPermissionStatus(backgroundNormalized);
    if (backgroundNormalized !== 'granted') {
      setTrackingStatus('error');
      setError({
        type: 'permission-denied',
        message:
          backgroundNormalized === 'denied'
            ? 'Background location was denied. Enable "Allow all the time" in app settings to track in the background.'
            : 'Background location permission has not been granted yet.',
      });
      return;
    }

    // 4) Start the single background location task.
    try {
      // Defensive: clear any previously registered task to avoid duplicates.
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);

      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
        accuracy: Location.Accuracy.High,
        timeInterval: LOCATION_TIME_INTERVAL_MS,
        distanceInterval: LOCATION_DISTANCE_INTERVAL_M,
        foregroundService: {
          notificationTitle: FOREGROUND_SERVICE_NOTIFICATION.title,
          notificationBody: FOREGROUND_SERVICE_NOTIFICATION.body,
          notificationColor: FOREGROUND_SERVICE_NOTIFICATION.color,
          killServiceOnDestroy: false,
        },
      });

      setTrackingStatus('tracking');
      setIsLocating(true);
      void refreshLocation();
    } catch (caught) {
      setTrackingStatus('error');
      setError(toTrackingError(caught));
    }
  }, [refreshLocation]);

  // On mount: read permissions (without prompting) and load any persisted fix.
  useEffect(() => {
    let cancelled = false;
    Location.getForegroundPermissionsAsync()
      .then((response) => {
        if (!cancelled) setPermissionStatus(toPermissionStatus(response.status));
      })
      .catch(() => {});
    Location.getBackgroundPermissionsAsync()
      .then((response) => {
        if (!cancelled) setBackgroundPermissionStatus(toPermissionStatus(response.status));
      })
      .catch(() => {});
    const initialLoad = setTimeout(() => {
      if (!cancelled) void refreshLocation();
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(initialLoad);
    };
  }, [refreshLocation]);

  // While tracking in the foreground, poll the persisted file to keep UI live.
  useEffect(() => {
    if (trackingStatus !== 'tracking') return;
    const initialLoad = setTimeout(() => {
      void refreshLocation();
    }, 0);
    const interval = setInterval(() => {
      void refreshLocation();
    }, LOCATION_TIME_INTERVAL_MS);
    return () => {
      clearTimeout(initialLoad);
      clearInterval(interval);
    };
  }, [trackingStatus, refreshLocation]);

  // Reload the latest fix immediately when the user returns to the app.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshLocation();
    });
    return () => subscription.remove();
  }, [refreshLocation]);

  return {
    permissionStatus,
    backgroundPermissionStatus,
    trackingStatus,
    location,
    error,
    isLocating,
    startTracking,
    stopTracking,
  };
}