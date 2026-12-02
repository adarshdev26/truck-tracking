import type { LocationSnapshot } from '@/types/tracking';

import * as FileSystem from 'expo-file-system/legacy';

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: '/mock/documents/',
  getInfoAsync: jest.fn(),
  readAsStringAsync: jest.fn(),
  writeAsStringAsync: jest.fn(),
  moveAsync: jest.fn(),
  makeDirectoryAsync: jest.fn(),
  deleteAsync: jest.fn(),
}));

const mockGetInfoAsync = FileSystem.getInfoAsync as jest.Mock;
const mockReadAsStringAsync = FileSystem.readAsStringAsync as jest.Mock;
const mockWriteAsStringAsync = FileSystem.writeAsStringAsync as jest.Mock;
const mockMoveAsync = FileSystem.moveAsync as jest.Mock;
const mockMakeDirectoryAsync = FileSystem.makeDirectoryAsync as jest.Mock;
const mockDeleteAsync = FileSystem.deleteAsync as jest.Mock;

const createSnapshot = (timestamp: number, overrides: Partial<LocationSnapshot> = {}): LocationSnapshot => ({
  latitude: 37.7749,
  longitude: -122.4194,
  accuracy: 10,
  speed: 5,
  heading: 90,
  timestamp,
  ...overrides,
});

describe('sync-queue.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetInfoAsync.mockResolvedValue({ exists: false });
    mockReadAsStringAsync.mockResolvedValue('[]');
    mockWriteAsStringAsync.mockResolvedValue(undefined);
    mockMoveAsync.mockResolvedValue(undefined);
    mockMakeDirectoryAsync.mockResolvedValue(undefined);
    mockDeleteAsync.mockResolvedValue(undefined);
  });

  async function importSyncQueueService() {
    return import('@/services/sync-queue.service');
  }

  describe('enqueueLocation', () => {
    it('creates queue directory and adds first location', async () => {
      const { enqueueLocation } = await importSyncQueueService();
      const snapshot = createSnapshot(1000);
      await enqueueLocation(snapshot);

      expect(mockMakeDirectoryAsync).toHaveBeenCalled();
      expect(mockWriteAsStringAsync).toHaveBeenCalled();
      expect(mockMoveAsync).toHaveBeenCalled();
    });

    it('does not duplicate location with same timestamp and zero attempts', async () => {
      const { enqueueLocation } = await importSyncQueueService();
      mockGetInfoAsync.mockResolvedValue({ exists: true });
      mockReadAsStringAsync.mockResolvedValue(
        JSON.stringify([
          { snapshot: createSnapshot(1000), attempts: 0, lastAttempt: 0, createdAt: 1000 },
        ])
      );

      await enqueueLocation(createSnapshot(1000));

      expect(mockWriteAsStringAsync).not.toHaveBeenCalled();
    });

    it('resets attempts for existing location with previous attempts', async () => {
      const { enqueueLocation } = await importSyncQueueService();
      mockGetInfoAsync.mockResolvedValue({ exists: true });
      mockReadAsStringAsync.mockResolvedValue(
        JSON.stringify([
          { snapshot: createSnapshot(1000), attempts: 3, lastAttempt: 5000, createdAt: 1000 },
        ])
      );

      await enqueueLocation(createSnapshot(1000));

      expect(mockWriteAsStringAsync).toHaveBeenCalled();
      const writeCalls = mockWriteAsStringAsync.mock.calls;
      const lastWrite = JSON.parse(writeCalls[writeCalls.length - 1][1]);
      expect(lastWrite[0].attempts).toBe(0);
      expect(lastWrite[0].lastAttempt).toBe(0);
    });

    it('throws on write failure', async () => {
      const { enqueueLocation } = await importSyncQueueService();
      mockWriteAsStringAsync.mockRejectedValue(new Error('Disk full'));

      await expect(enqueueLocation(createSnapshot(1000))).rejects.toThrow('Disk full');
    });

    it('uses atomic write (temp file then move)', async () => {
      const { enqueueLocation } = await importSyncQueueService();
      await enqueueLocation(createSnapshot(1000));

      expect(mockWriteAsStringAsync).toHaveBeenCalledWith(
        expect.stringContaining('.tmp'),
        expect.any(String)
      );
      expect(mockMoveAsync).toHaveBeenCalledWith({
        from: expect.stringContaining('.tmp'),
        to: expect.stringContaining('pending-locations.json'),
      });
    });
  });

  describe('dequeueLocation', () => {
    it('removes location by timestamp', async () => {
      const { dequeueLocation } = await importSyncQueueService();
      mockGetInfoAsync.mockResolvedValue({ exists: true });
      mockReadAsStringAsync.mockResolvedValue(
        JSON.stringify([
          { snapshot: createSnapshot(1000), attempts: 0, lastAttempt: 0, createdAt: 1000 },
          { snapshot: createSnapshot(2000), attempts: 0, lastAttempt: 0, createdAt: 2000 },
        ])
      );

      await dequeueLocation(1000);

      const writeCalls = mockWriteAsStringAsync.mock.calls;
      const written = JSON.parse(writeCalls[writeCalls.length - 1][1]);
      expect(written.length).toBe(1);
      expect(written[0].snapshot.timestamp).toBe(2000);
    });

    it('does nothing if queue file does not exist', async () => {
      const { dequeueLocation } = await importSyncQueueService();
      mockGetInfoAsync.mockResolvedValue({ exists: false });

      await dequeueLocation(1000);

      expect(mockReadAsStringAsync).not.toHaveBeenCalled();
      expect(mockWriteAsStringAsync).not.toHaveBeenCalled();
    });

    it('throws on write failure', async () => {
      const { dequeueLocation } = await importSyncQueueService();
      mockGetInfoAsync.mockResolvedValue({ exists: true });
      mockReadAsStringAsync.mockResolvedValue(JSON.stringify([{ snapshot: createSnapshot(1000), attempts: 0, lastAttempt: 0, createdAt: 1000 }]));
      mockWriteAsStringAsync.mockRejectedValue(new Error('Write failed'));

      await expect(dequeueLocation(1000)).rejects.toThrow('Write failed');
    });
  });

  describe('incrementAttempt', () => {
    it('increments attempts and updates lastAttempt', async () => {
      const { incrementAttempt } = await importSyncQueueService();
      mockGetInfoAsync.mockResolvedValue({ exists: true });
      mockReadAsStringAsync.mockResolvedValue(
        JSON.stringify([
          { snapshot: createSnapshot(1000), attempts: 2, lastAttempt: 5000, createdAt: 1000 },
        ])
      );

      await incrementAttempt(1000);

      const writeCalls = mockWriteAsStringAsync.mock.calls;
      const written = JSON.parse(writeCalls[writeCalls.length - 1][1]);
      expect(written[0].attempts).toBe(3);
      expect(written[0].lastAttempt).toBeGreaterThan(5000);
    });

    it('does nothing if queue file does not exist', async () => {
      const { incrementAttempt } = await importSyncQueueService();
      mockGetInfoAsync.mockResolvedValue({ exists: false });

      await incrementAttempt(1000);

      expect(mockReadAsStringAsync).not.toHaveBeenCalled();
    });

    it('throws on write failure', async () => {
      const { incrementAttempt } = await importSyncQueueService();
      mockGetInfoAsync.mockResolvedValue({ exists: true });
      mockReadAsStringAsync.mockResolvedValue(JSON.stringify([{ snapshot: createSnapshot(1000), attempts: 0, lastAttempt: 0, createdAt: 1000 }]));
      mockWriteAsStringAsync.mockRejectedValue(new Error('Write failed'));

      await expect(incrementAttempt(1000)).rejects.toThrow('Write failed');
    });
  });

  describe('getPendingLocations', () => {
    it('returns empty array if queue file does not exist', async () => {
      const { getPendingLocations } = await importSyncQueueService();
      mockGetInfoAsync.mockResolvedValue({ exists: false });

      const result = await getPendingLocations();

      expect(result).toEqual([]);
    });

    it('returns parsed queue', async () => {
      const { getPendingLocations } = await importSyncQueueService();
      const queue = [
        { snapshot: createSnapshot(1000), attempts: 0, lastAttempt: 0, createdAt: 1000 },
        { snapshot: createSnapshot(2000), attempts: 1, lastAttempt: 5000, createdAt: 2000 },
      ];
      mockGetInfoAsync.mockResolvedValue({ exists: true });
      mockReadAsStringAsync.mockResolvedValue(JSON.stringify(queue));

      const result = await getPendingLocations();

      expect(result).toEqual(queue);
    });

    it('throws on read failure', async () => {
      const { getPendingLocations } = await importSyncQueueService();
      mockGetInfoAsync.mockResolvedValue({ exists: true });
      mockReadAsStringAsync.mockRejectedValue(new Error('Read failed'));

      await expect(getPendingLocations()).rejects.toThrow('Read failed');
    });
  });

  describe('getPendingCount', () => {
    it('returns count of pending locations', async () => {
      const { getPendingCount } = await importSyncQueueService();
      mockGetInfoAsync.mockResolvedValue({ exists: true });
      mockReadAsStringAsync.mockResolvedValue(
        JSON.stringify([
          { snapshot: createSnapshot(1000), attempts: 0, lastAttempt: 0, createdAt: 1000 },
          { snapshot: createSnapshot(2000), attempts: 1, lastAttempt: 5000, createdAt: 2000 },
        ])
      );

      const count = await getPendingCount();

      expect(count).toBe(2);
    });
  });

  describe('clearQueue', () => {
    it('deletes queue file', async () => {
      const { clearQueue } = await importSyncQueueService();
      await clearQueue();

      expect(mockDeleteAsync).toHaveBeenCalledWith(
        expect.stringContaining('pending-locations.json'),
        { idempotent: true }
      );
    });

    it('throws on delete failure', async () => {
      const { clearQueue } = await importSyncQueueService();
      mockDeleteAsync.mockRejectedValue(new Error('Delete failed'));

      await expect(clearQueue()).rejects.toThrow('Delete failed');
    });
  });
});