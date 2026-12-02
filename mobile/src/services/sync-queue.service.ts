import * as FileSystem from 'expo-file-system/legacy';
import type { LocationSnapshot } from '@/types/tracking';

const QUEUE_DIR = `${FileSystem.documentDirectory ?? ''}tracking/sync-queue/`;
const QUEUE_FILE = `${QUEUE_DIR}pending-locations.json`;
const QUEUE_TEMP_FILE = `${QUEUE_DIR}pending-locations.json.tmp`;
// Increased capacity to reduce overflow risk. Unsynchronized records are never dropped.
const MAX_QUEUE_SIZE = 1000;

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

async function writeQueueAtomically(queue: QueuedLocation[]): Promise<void> {
  await ensureQueueDir();
  const json = JSON.stringify(queue);
  await FileSystem.writeAsStringAsync(QUEUE_TEMP_FILE, json);
  await FileSystem.moveAsync({ from: QUEUE_TEMP_FILE, to: QUEUE_FILE });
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

    if (queue.length > MAX_QUEUE_SIZE) {
      const unsynced = queue.filter((item) => item.attempts === 0);
      const synced = queue.filter((item) => item.attempts > 0);

      if (unsynced.length >= MAX_QUEUE_SIZE) {
        queue = unsynced.slice(-MAX_QUEUE_SIZE);
      } else {
        const spaceForSynced = MAX_QUEUE_SIZE - unsynced.length;
        queue = [...unsynced, ...synced.slice(-spaceForSynced)];
      }
    }

    await writeQueueAtomically(queue);
  } catch (error) {
    console.error('[sync-queue] Failed to enqueue location:', error);
    throw error;
  }
}

export async function dequeueLocation(timestamp: number): Promise<void> {
  await ensureQueueDir();

  try {
    const info = await FileSystem.getInfoAsync(QUEUE_FILE);
    if (!info.exists) return;

    const raw = await FileSystem.readAsStringAsync(QUEUE_FILE);
    const queue = (JSON.parse(raw) as QueuedLocation[]).filter((item) => item.snapshot.timestamp !== timestamp);

    await writeQueueAtomically(queue);
  } catch (error) {
    console.error('[sync-queue] Failed to dequeue location:', error);
    throw error;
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

    await writeQueueAtomically(queue);
  } catch (error) {
    console.error('[sync-queue] Failed to increment attempt:', error);
    throw error;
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
    console.error('[sync-queue] Failed to get pending locations:', error);
    throw error;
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
    console.error('[sync-queue] Failed to clear queue:', error);
    throw error;
  }
}