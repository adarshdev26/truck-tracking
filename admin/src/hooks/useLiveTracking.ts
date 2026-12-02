"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { getAuthHeaders } from "@/lib/auth/client";

export interface TruckLocation {
  truck: {
    id: string;
    registrationNumber: string;
  };
  driver: {
    id: string;
    name: string;
  };
  location: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    speed: number | null;
    heading: number | null;
    recordedAt: string;
    receivedAt: string;
  };
}

interface UseLiveTrackingOptions {
  token: string | null;
  enabled?: boolean;
  intervalMs?: number;
}

interface UseLiveTrackingReturn {
  trucks: TruckLocation[];
  isLoading: boolean;
  error: string | null;
  lastRefresh: Date | null;
  refresh: () => Promise<void>;
  totalTrucks: number;
  trackingTrucks: number;
  noLocationTrucks: number;
}

const POLLING_INTERVAL_MS = 4000;
const FRESHNESS_THRESHOLD_MS = 60000;

function getNow(): number {
  return Date.now();
}

export function useLiveTracking({
  token,
  enabled = true,
  intervalMs = POLLING_INTERVAL_MS,
}: UseLiveTrackingOptions): UseLiveTrackingReturn {
  const [trucks, setTrucks] = useState<TruckLocation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [now, setNow] = useState<number>(getNow);
  const isFetchingRef = useRef(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Update now state every second for freshness calculation
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(getNow);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchLocations = useCallback(async () => {
    if (!token || !enabled || isFetchingRef.current) return;

    isFetchingRef.current = true;

    try {
      const response = await fetch("/api/v1/tracking/latest", {
        headers: getAuthHeaders(token),
      });

      const data = await response.json();

      if (!data.success) {
        if (response.status === 401) {
          setError("Session expired. Please log in again.");
        } else {
          setError(data.error || "Failed to fetch locations");
        }
        return;
      }

      setTrucks(data.locations || []);
      setError(null);
      setLastRefresh(new Date());
    } catch {
      setError("Network error. Check your connection.");
    } finally {
      isFetchingRef.current = false;
      setIsLoading(false);
    }
  }, [token, enabled]);

  const refresh = useCallback(async () => {
    await fetchLocations();
  }, [fetchLocations]);

  // Initial fetch and polling combined
  useEffect(() => {
    if (!enabled) return;

    // Initial fetch - defer to avoid synchronous state update in effect
    const initialTimer = setTimeout(() => {
      fetchLocations();
    }, 0);

    // Polling
    intervalRef.current = setInterval(() => {
      fetchLocations();
    }, intervalMs);

    return () => {
      clearTimeout(initialTimer);
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [enabled, intervalMs, fetchLocations]);

  // Compute summary stats
  const { totalTrucks, trackingTrucks, noLocationTrucks } = useMemo(() => {
    const total = trucks.length;
    const tracking = trucks.filter((t) => {
      const diff = now - new Date(t.location.recordedAt).getTime();
      return diff <= FRESHNESS_THRESHOLD_MS;
    }).length;
    return {
      totalTrucks: total,
      trackingTrucks: tracking,
      noLocationTrucks: total - tracking,
    };
  }, [trucks, now]);

  return {
    trucks,
    isLoading,
    error,
    lastRefresh,
    refresh,
    totalTrucks,
    trackingTrucks,
    noLocationTrucks,
  };
}