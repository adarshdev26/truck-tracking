import type * as Location from 'expo-location';

import type { LocationSnapshot } from '@/types/tracking';

/**
 * Convert a raw Expo `LocationObject` into our UI-friendly snapshot.
 * Shared by the background task (which receives native fixes) so the persisted
 * shape always matches the `LocationSnapshot` type used across the app.
 */
export function toLocationSnapshot(position: Location.LocationObject): LocationSnapshot {
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: position.coords.accuracy ?? null,
    speed: position.coords.speed ?? null,
    heading: position.coords.heading ?? null,
    timestamp: position.timestamp,
  };
}