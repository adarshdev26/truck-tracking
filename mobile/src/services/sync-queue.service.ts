import * as FileSystem from 'expo-file-system/legacy';
import type { LocationSnapshot } from '@/types/tracking';

const QUEUE_DIR = `${FileSystem.documentDirectory ?? ''}tracking/sync-queue/`;
const QUEUE_FILE = `${QUEUE_DIR}pending-locations.json`;

export interface QueuedLocation {
  snapshot: LocationSnapshot;
  attempts: number;
  lastAttempt: number;
  createdAt: number;
}

async function ensureQueueDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(QUEUE_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(QUEUE_DIR, { intermediates: true });
  }
}

export async function enqueueLocation(snapshot: LocationSnapshot): Promise<void> {
  await ensureQueueDir();

  try {
    const info = await FileSystem.getInfoAsync(QUEUE_FILE);
    let queue: QueuedLocation[] = [];

    if (info.exists) {
      const raw = await FileSystem.readAsStringAsync(QUEUE_FILE);
      queue = JSON.parse(raw) as QueuedLocation[];
    }

    const now = Date.now();
    const existingIndex = queue.findIndex((item) => item.snapshot.timestamp === snapshot.timestamp);

    if (existingIndex >= 0) {
      if (queue[existingIndex].attempts === 0) {
        return;
      }
      queue[existingIndex] = {
        ...queue[existingIndex],
        snapshot,
        attempts: 0,
        lastAttempt: 0,
        createdAt: now,
      };
    } else {
      queue.push({
        snapshot,
        attempts: 0,
        lastAttempt: 0,
        createdAt: now,
      });
    }

    queue.sort((a, b) => a.snapshot.timestamp - b.snapshot.timestamp);

    if (queue.length > 100) {
      queue = queue.slice(-100);
    }

    await FileSystem.writeAsStringAsync(QUEUE_FILE, JSON.stringify(queue));
  } catch (error) {
    console.warn('[sync-queue] Failed to enqueue location:', error);
  }
}

export async function dequeueLocation(timestamp: number): Promise<void> {
  await ensureQueueDir();

  try {
    const info = await FileSystem.getInfoAsync(QUEUE_FILE);
    if (!info.exists) return;

    const raw = await FileSystem.readAsStringAsync(QUEUE_FILE);
    const queue = (JSON.parse(raw) as QueuedLocation[]).filter((item) => item.snapshot.timestamp !== timestamp);

    await FileSystem.writeAsStringAsync(QUEUE_FILE, JSON.stringify(queue));
  } catch (error) {
    console.warn('[sync-queue] Failed to dequeue location:', error);
  }
}

export async function incrementAttempt(timestamp: number): Promise<void> {
  await ensureQueueDir();

  try {
    const info = await FileSystem.getInfoAsync(QUEUE_FILE);
    if (!info.exists) return;

    const raw = await FileSystem.readAsStringAsync(QUEUE_FILE);
    const queue = (JSON.parse(raw) as QueuedLocation[]).map((item) =>
      item.snapshot.timestamp === timestamp ? { ...item, attempts: item.attempts + 1, lastAttempt: Date.now() } : item
    );

    await FileSystem.writeAsStringAsync(QUEUE_FILE, JSON.stringify(queue));
  } catch (error) {
    console.warn('[sync-queue] Failed to increment attempt:', error);
  }
}

export async function getPendingLocations(): Promise<QueuedLocation[]> {
  await ensureQueueDir();

  try {
    const info = await FileSystem.getInfoAsync(QUEUE_FILE);
    if (!info.exists) return [];

    const raw = await FileSystem.readAsStringAsync(QUEUE_FILE);
    return JSON.parse(raw) as QueuedLocation[];
  } catch (error) {
    console.warn('[sync-queue] Failed to get pending locations:', error);
    return [];
  }
}

export async function getPendingCount(): Promise<number> {
  const queue = await getPendingLocations();
  return queue.length;
}

export async function clearQueue(): Promise<void> {
  try {
    await FileSystem.deleteAsync(QUEUE_FILE, { idempotent: true });
  } catch (error) {
    console.warn('[sync-queue] Failed to clear queue:', error);
  }
}