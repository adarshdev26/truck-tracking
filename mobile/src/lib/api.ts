import Constants from 'expo-constants';

const API_BASE_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_API_BASE_URL ?? process.env.EXPO_PUBLIC_API_BASE_URL;

if (!API_BASE_URL) {
  throw new Error('EXPO_PUBLIC_API_BASE_URL is not configured. Set it in app.json extra or .env');
}

export const apiConfig = {
  baseUrl: API_BASE_URL.replace(/\/$/, ''),
  endpoints: {
    login: '/api/v1/auth/login',
    trackingLocation: '/api/v1/tracking/location',
    trackingLatest: '/api/v1/tracking/latest',
  },
} as const;

export function buildUrl(endpoint: string): string {
  return `${apiConfig.baseUrl}${endpoint}`;
}