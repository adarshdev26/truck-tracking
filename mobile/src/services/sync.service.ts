import { getToken } from '@/services/auth.service';
import { submitLocation } from '@/services/tracking.service';
import { getPendingLocations, dequeueLocation, incrementAttempt, getPendingCount as queueGetPendingCount } from '@/services/sync-queue.service';

const MAX_RETRIES = 5;
const RETRY_BASE_DELAY_MS = 1000;

let isSyncing = false;
let syncInterval: ReturnType<typeof setInterval> | null = null;

/** Outcome of a single automatic or manual sync pass, reported to the UI. */
export interface SyncStatus {
  isSyncing: boolean;
  synced: number;
  failed: number;
  /** True when the pass failed because the network was unreachable. */
  networkError: boolean;
}

type SyncStatusListener = (status: SyncStatus) => void;

let statusListener: SyncStatusListener | null = null;

/**
 * Register a listener that observes automatic sync outcomes.
 * This is reporting only — it never changes queueing, retrying or submission.
 */
export function setSyncStatusListener(listener: SyncStatusListener | null): void {
  statusListener = listener;
}

function notifyStatus(status: SyncStatus): void {
  if (!statusListener) return;
  try {
    statusListener(status);
  } catch (error) {
    console.warn('[sync-service] Status listener threw:', error);
  }
}

/** Best-effort classification of an error message as a connectivity failure. */
export function isNetworkError(message: string | null | undefined): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  if (lower.includes('unauthorized')) return false;
  return (
    lower.includes('network') ||
    lower.includes('offline') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('fetch') ||
    lower.includes('internet') ||
    lower.includes('connection') ||
    lower.includes('econn') ||
    lower.includes('enotfound')
  );
}

export async function syncPendingLocations(): Promise<{ synced: number; failed: number }> {
  if (isSyncing) {
    return { synced: 0, failed: 0 };
  }

  const token = await getToken();
  if (!token) {
    return { synced: 0, failed: 0 };
  }

  isSyncing = true;
  notifyStatus({ isSyncing: true, synced: 0, failed: 0, networkError: false });
  let synced = 0;
  let failed = 0;
  let networkError = false;

  try {
    const pending = await getPendingLocations();

    for (const item of pending) {
      const attemptNumber = item.attempts + 1;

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
        if (isNetworkError(result.error)) {
          networkError = true;
        }
        if (attemptNumber >= MAX_RETRIES) {
          console.warn('[sync-service] Max retries reached for location, will retry later:', item.snapshot.timestamp);
        }
      }

      await new Promise((resolve) => setTimeout(resolve, RETRY_BASE_DELAY_MS));
    }
  } catch (error) {
    console.error('[sync-service] Sync failed:', error);
    networkError = true;
    failed = (await getPendingLocations()).length;
  } finally {
    isSyncing = false;
    notifyStatus({ isSyncing: false, synced, failed, networkError });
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
      const count = await queueGetPendingCount();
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
  return queueGetPendingCount();
}

export async function triggerSyncOnce(): Promise<{ synced: number; failed: number }> {
  const token = await getToken();
  if (!token) {
    return { synced: 0, failed: 0 };
  }
  return syncPendingLocations();
}