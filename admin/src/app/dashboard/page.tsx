"use client";

import { useState } from "react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { SummaryCard } from "@/components/dashboard/SummaryCards";
import { VehicleDetailsPanel } from "@/components/dashboard/VehicleDetailsPanel";
import { FleetMap } from "@/components/map/FleetMap";
import { useLiveTracking } from "@/hooks/useLiveTracking";
import { useAuth } from "@/lib/auth/client";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  const { token } = useAuth();
  const [selectedTruckId, setSelectedTruckId] = useState<string | null>(null);

  const {
    trucks,
    isLoading,
    error,
    lastRefresh,
    totalTrucks,
    trackingTrucks,
    noLocationTrucks,
  } = useLiveTracking({ token });

  const selectedTruck = trucks.find((t) => t.truck.id === selectedTruckId) || null;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 lg:gap-6">
          <SummaryCard
            title="Total Trucks"
            value={totalTrucks}
            subtitle="Active fleet"
            icon="trucks"
          />
          <SummaryCard
            title="Currently Tracking"
            value={trackingTrucks}
            subtitle="Live GPS signal"
            icon="tracking"
          />
          <SummaryCard
            title="No Recent Location"
            value={noLocationTrucks}
            subtitle="Stale or missing data"
            icon="warning"
          />
        </div>

        {/* Main Content: Map + Vehicle Details */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
          {/* Map Section - 2/3 width on desktop */}
          <div className="lg:col-span-2">
            <FleetMap
              trucks={trucks}
              selectedTruckId={selectedTruckId}
              onTruckSelect={setSelectedTruckId}
            />
          </div>

          {/* Vehicle Details Panel - 1/3 width on desktop */}
          <div className="lg:col-span-1">
            <VehicleDetailsPanel
              truck={selectedTruck}
              lastRefresh={lastRefresh}
              isLoading={isLoading}
              error={error}
            />
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}