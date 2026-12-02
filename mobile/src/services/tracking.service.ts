import { getToken } from '@/services/auth.service';
import { buildUrl } from '@/lib/api';
import type { LocationSnapshot } from '@/types/tracking';

export interface SubmitLocationRequest {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  speed: number | null;
  heading: number | null;
  timestamp: number;
}

export interface SubmitLocationResponse {
  success: boolean;
  location?: {
    id: string;
    latitude: number;
    longitude: number;
    accuracy: number | null;
    speed: number | null;
    heading: number | null;
    recordedAt: string;
    receivedAt: string;
    driver: { id: string; name: string };
    truck: { id: string; registrationNumber: string };
  };
  error?: string;
}

export async function submitLocation(snapshot: LocationSnapshot): Promise<SubmitLocationResponse> {
  const token = await getToken();
  if (!token) {
    return { success: false, error: 'No authentication token' };
  }

  const requestBody: SubmitLocationRequest = {
    latitude: snapshot.latitude,
    longitude: snapshot.longitude,
    accuracy: snapshot.accuracy,
    speed: snapshot.speed,
    heading: snapshot.heading,
    timestamp: snapshot.timestamp,
  };

  try {
    const response = await fetch(buildUrl('/api/v1/tracking/location'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(requestBody),
    });

    const data = await response.json();

    if (!response.ok) {
      if (response.status === 401) {
        return { success: false, error: 'Unauthorized - token expired or invalid' };
      }
      return { success: false, error: data.error ?? `HTTP ${response.status}` };
    }

    return data;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Network error';
    return { success: false, error: message };
  }
}