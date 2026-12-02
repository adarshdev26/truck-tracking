import * as authService from '@/services/auth.service';
import * as trackingService from '@/services/tracking.service';
import * as syncQueueService from '@/services/sync-queue.service';

jest.mock('@/services/auth.service', () => ({
  getToken: jest.fn(),
}));

jest.mock('@/services/tracking.service', () => ({
  submitLocation: jest.fn(),
}));

jest.mock('@/services/sync-queue.service', () => ({
  getPendingLocations: jest.fn(),
  dequeueLocation: jest.fn(),
  incrementAttempt: jest.fn(),
  getPendingCount: jest.fn(),
}));

const mockGetToken = authService.getToken as jest.Mock;
const mockSubmitLocation = trackingService.submitLocation as jest.Mock;
const mockGetPendingLocations = syncQueueService.getPendingLocations as jest.Mock;
const mockDequeueLocation = syncQueueService.dequeueLocation as jest.Mock;
const mockIncrementAttempt = syncQueueService.incrementAttempt as jest.Mock;
const mockQueueGetPendingCount = syncQueueService.getPendingCount as jest.Mock;

describe('sync.service', () => {
  let startSyncWorker: (intervalMs?: number) => void;
  let stopSyncWorker: () => void;
  let isSyncWorkerRunning: () => boolean;
  let getPendingCount: () => Promise<number>;

  beforeAll(async () => {
    jest.useFakeTimers();

    mockGetToken.mockResolvedValue('valid-token');
    mockSubmitLocation.mockResolvedValue({ success: true });
    mockGetPendingLocations.mockResolvedValue([]);
    mockDequeueLocation.mockResolvedValue(undefined);
    mockIncrementAttempt.mockResolvedValue(undefined);
    mockQueueGetPendingCount.mockResolvedValue(0);

    const syncService = await import('@/services/sync.service');
    startSyncWorker = syncService.startSyncWorker;
    stopSyncWorker = syncService.stopSyncWorker;
    isSyncWorkerRunning = syncService.isSyncWorkerRunning;
    getPendingCount = syncService.getPendingCount;

    stopSyncWorker();
  });

  afterAll(() => {
    jest.useRealTimers();
    stopSyncWorker();
  });

  describe('sync worker', () => {
    it('starts and stops worker', () => {
      expect(isSyncWorkerRunning()).toBe(false);

      startSyncWorker(1000);
      expect(isSyncWorkerRunning()).toBe(true);

      stopSyncWorker();
      expect(isSyncWorkerRunning()).toBe(false);
    });

    it('does not start duplicate worker', () => {
      startSyncWorker(1000);
      startSyncWorker(1000);

      expect(isSyncWorkerRunning()).toBe(true);
    });
  });

  describe('getPendingCount', () => {
    it('delegates to queue service', async () => {
      mockQueueGetPendingCount.mockResolvedValue(5);

      const count = await getPendingCount();

      expect(count).toBe(5);
      expect(mockQueueGetPendingCount).toHaveBeenCalled();
    });
  });
});