import { getToken } from '@/services/auth.service';
import { submitLocation } from '@/services/tracking.service';
import { getPendingLocations, dequeueLocation, incrementAttempt } from '@/services/sync-queue.service';

const MAX_RETRIES = 5;

let isSyncing = false;
let syncInterval: ReturnType<typeof setInterval> | null = null;

export async function syncPendingLocations(): Promise<{ synced: number; failed: number }> {
  if (isSyncing) {
    return { synced: 0, failed: 0 };
  }

  const token = await getToken();
  if (!token) {
    return { synced: 0, failed: 0 };
  }

  isSyncing = true;
  let synced = 0;
  let failed = 0;

  try {
    const pending = await getPendingLocations();

    for (const item of pending) {
      if (item.attempts >= MAX_RETRIES) {
        console.warn('[sync-service] Max retries reached for location, removing:', item.snapshot.timestamp);
        await dequeueLocation(item.snapshot.timestamp);
        failed++;
        continue;
      }

      await incrementAttempt(item.snapshot.timestamp);

      const result = await submitLocation(item.snapshot);

      if (result.success) {
        await dequeueLocation(item.snapshot.timestamp);
        synced++;
      } else if (result.error?.includes('Unauthorized')) {
        console.warn('[sync-service] Unauthorized, stopping sync');
        failed++;
        break;
      } else {
        failed++;
        if (item.attempts + 1 >= MAX_RETRIES) {
          console.warn('[sync-service] Max retries reached after this attempt');
        }
      }

      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  } finally {
    isSyncing = false;
  }

  return { synced, failed };
}

export function startSyncWorker(intervalMs = 5000): void {
  if (syncInterval) {
    return;
  }

  syncInterval = setInterval(async () => {
    const token = await getToken();
    if (token) {
      const count = await getPendingCount();
      if (count > 0) {
        await syncPendingLocations();
      }
    }
  }, intervalMs);
}

export function stopSyncWorker(): void {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
  }
}

export function isSyncWorkerRunning(): boolean {
  return syncInterval !== null;
}

export async function getPendingCount(): Promise<number> {
  const { getPendingCount: getCount } = await import('@/services/sync-queue.service');
  return getCount();
}

export async function triggerSyncOnce(): Promise<{ synced: number; failed: number }> {
  const token = await getToken();
  if (!token) {
    return { synced: 0, failed: 0 };
  }
  return syncPendingLocations();
}