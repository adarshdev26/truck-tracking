import type { LocationSnapshot } from '@/types/tracking';

export const createSnapshot = (timestamp: number, overrides: Partial<LocationSnapshot> = {}): LocationSnapshot => ({
  latitude: 37.7749,
  longitude: -122.4194,
  accuracy: 10,
  speed: 5,
  heading: 90,
  timestamp,
  ...overrides,
});