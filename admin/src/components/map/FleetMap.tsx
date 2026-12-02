"use client";

import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L, { Map as LeafletMap } from "leaflet";

const truckIconUrl = "/assets/truck-marker.svg";
const truckIconSelectedUrl = "/assets/truck-marker-selected.svg";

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

interface MapProps {
  trucks: TruckLocation[];
  selectedTruckId: string | null;
  onTruckSelect: (truckId: string) => void;
  className?: string;
}

function FitBounds({ trucks }: { trucks: TruckLocation[] }) {
  const map = useMap();
  useEffect(() => {
    if (trucks.length > 1) {
      const bounds = L.latLngBounds(
        trucks.map((t) => [t.location.latitude, t.location.longitude])
      );
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
    } else if (trucks.length === 1) {
      map.setView([trucks[0].location.latitude, trucks[0].location.longitude], 15);
    }
  }, [trucks, map]);
  return null;
}

function TruckMarker({
  truck,
  isSelected,
  onClick,
}: {
  truck: TruckLocation;
  isSelected: boolean;
  onClick: () => void;
}) {
  const position = [truck.location.latitude, truck.location.longitude] as [number, number];

  const icon = L.icon({
    iconUrl: isSelected ? truckIconSelectedUrl : truckIconUrl,
    iconSize: [40, 40],
    iconAnchor: [20, 40],
    popupAnchor: [0, -40],
    className: "truck-marker",
  });

  return (
    <Marker position={position} icon={icon} eventHandlers={{ click: onClick }}>
      <Popup className="leaflet-popup-custom">
        <div className="p-1">
          <p className="font-medium text-zinc-900 dark:text-zinc-100">{truck.truck.registrationNumber}</p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{truck.driver.name}</p>
        </div>
      </Popup>
    </Marker>
  );
}

export function FleetMap({ trucks, selectedTruckId, onTruckSelect, className = "" }: MapProps) {
  const [mapReady, setMapReady] = useState(false);
  const mapRef = useRef<LeafletMap | null>(null);

  // Configure Leaflet default icons client-side only
  useEffect(() => {
    delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
      iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
      shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
    });
  }, []);

  // Only set mapReady after mount to avoid SSR issues with Leaflet
  useEffect(() => {
    const timer = setTimeout(() => {
      setMapReady(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  if (!mapReady) {
    return (
      <div className={`h-96 w-full rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center ${className}`}>
        <div className="text-zinc-500 dark:text-zinc-400">Loading map...</div>
      </div>
    );
  }

  if (trucks.length === 0) {
    return (
      <div className={`h-96 w-full rounded-lg bg-zinc-100 dark:bg-zinc-800 flex flex-col items-center justify-center ${className}`}>
        <svg className="w-16 h-16 text-zinc-300 dark:text-zinc-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
        </svg>
        <p className="text-zinc-500 dark:text-zinc-400 text-center px-8">No GPS data available</p>
        <p className="text-sm text-zinc-400 dark:text-zinc-500 text-center px-8">Waiting for truck locations...</p>
      </div>
    );
  }

  return (
    <MapContainer
      ref={mapRef}
      center={[trucks[0].location.latitude, trucks[0].location.longitude]}
      zoom={13}
      scrollWheelZoom={true}
      className={`h-96 w-full rounded-lg ${className}`}
      style={{ zIndex: 0 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds trucks={trucks} />
      {trucks.map((truck) => (
        <TruckMarker
          key={truck.truck.id}
          truck={truck}
          isSelected={selectedTruckId === truck.truck.id}
          onClick={() => onTruckSelect(truck.truck.id)}
        />
      ))}
    </MapContainer>
  );
}