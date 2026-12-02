"use client";

import { format } from "date-fns";

interface TruckLocation {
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

interface VehicleDetailsPanelProps {
  truck: TruckLocation | null;
  lastRefresh: Date | null;
  isLoading: boolean;
  error: string | null;
}

const FRESHNESS_THRESHOLD_MS = 60000; // 1 minute - configurable in one place

function getTrackingStatus(recordedAt: string): "live" | "stale" | "none" {
  const recordedTime = new Date(recordedAt).getTime();
  const now = Date.now();
  const diff = now - recordedTime;

  if (diff <= FRESHNESS_THRESHOLD_MS) return "live";
  return "stale";
}

function formatSpeed(speedMps: number | null): string {
  if (speedMps === null || speedMps === undefined) return "—";
  const kmh = speedMps * 3.6;
  return `${kmh.toFixed(1)} km/h`;
}

function formatHeading(heading: number | null): string {
  if (heading === null || heading === undefined) return "—";
  return `${heading.toFixed(0)}°`;
}

function formatAccuracy(accuracy: number | null): string {
  if (accuracy === null || accuracy === undefined) return "—";
  return `±${accuracy.toFixed(1)} m`;
}

export function VehicleDetailsPanel({ truck, lastRefresh, isLoading, error }: VehicleDetailsPanelProps) {
  if (isLoading && !truck) {
    return (
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 p-5 h-full">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-zinc-200 dark:bg-zinc-700 rounded w-3/4"></div>
          <div className="h-4 bg-zinc-200 dark:bg-zinc-700 rounded w-full"></div>
          <div className="h-4 bg-zinc-200 dark:bg-zinc-700 rounded w-full"></div>
          <div className="h-4 bg-zinc-200 dark:bg-zinc-700 rounded w-full"></div>
          <div className="h-4 bg-zinc-200 dark:bg-zinc-700 rounded w-full"></div>
          <div className="h-4 bg-zinc-200 dark:bg-zinc-700 rounded w-full"></div>
          <div className="h-4 bg-zinc-200 dark:bg-zinc-700 rounded w-full"></div>
          <div className="h-4 bg-zinc-200 dark:bg-zinc-700 rounded w-full"></div>
          <div className="h-4 bg-zinc-200 dark:bg-zinc-700 rounded w-full"></div>
        </div>
      </div>
    );
  }

  if (error && !truck) {
    return (
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 p-5 h-full">
        <div className="text-center py-8">
          <svg className="w-12 h-12 text-zinc-300 dark:text-zinc-600 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <p className="text-zinc-500 dark:text-zinc-400">{error}</p>
        </div>
      </div>
    );
  }

  if (!truck) {
    return (
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 p-5 h-full">
        <div className="text-center py-8">
          <svg className="w-12 h-12 text-zinc-300 dark:text-zinc-600 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
          <p className="text-zinc-500 dark:text-zinc-400">Select a truck to view details</p>
        </div>
      </div>
    );
  }

  const status = getTrackingStatus(truck.location.recordedAt);
  const statusColors = {
    live: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
    stale: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
    none: "bg-zinc-100 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-300",
  };
  const statusLabels = { live: "Live", stale: "Stale", none: "No Location" };

  return (
    <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 p-5 h-full overflow-y-auto">
      <div className="flex items-start justify-between mb-5">
        <div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            {truck.truck.registrationNumber}
          </h3>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{truck.driver.name}</p>
        </div>
        <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${statusColors[status]}`}>
          {statusLabels[status]}
        </span>
      </div>

      <dl className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">Latitude</dt>
            <dd className="text-zinc-900 dark:text-zinc-100 font-mono text-sm mt-1">
              {truck.location.latitude.toFixed(6)}°
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">Longitude</dt>
            <dd className="text-zinc-900 dark:text-zinc-100 font-mono text-sm mt-1">
              {truck.location.longitude.toFixed(6)}°
            </dd>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">Speed</dt>
            <dd className="text-zinc-900 dark:text-zinc-100 font-mono text-sm mt-1">
              {formatSpeed(truck.location.speed)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">Heading</dt>
            <dd className="text-zinc-900 dark:text-zinc-100 font-mono text-sm mt-1">
              {formatHeading(truck.location.heading)}
            </dd>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">GPS Accuracy</dt>
            <dd className="text-zinc-900 dark:text-zinc-100 font-mono text-sm mt-1">
              {formatAccuracy(truck.location.accuracy)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">GPS Time</dt>
            <dd className="text-zinc-900 dark:text-zinc-100 font-mono text-sm mt-1">
              {format(new Date(truck.location.recordedAt), "HH:mm:ss")}
            </dd>
          </div>
        </div>

        <div>
          <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">Server Received</dt>
          <dd className="text-zinc-900 dark:text-zinc-100 font-mono text-sm mt-1">
            {format(new Date(truck.location.receivedAt), "yyyy-MM-dd HH:mm:ss")}
          </dd>
        </div>
      </dl>

      {lastRefresh && (
        <div className="mt-5 pt-4 border-t border-zinc-200 dark:border-zinc-700">
          <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center">
            Last updated: {format(lastRefresh, "HH:mm:ss")}
          </p>
        </div>
      )}
    </div>
  );
}