import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { buildUrl } from '@/lib/api';

const TOKEN_KEY = 'driver_jwt_token';

interface TokenStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

const tokenStorage: TokenStorage = Platform.OS === 'web'
  ? {
      async getItem(key) {
        return window.sessionStorage.getItem(key);
      },
      async setItem(key, value) {
        window.sessionStorage.setItem(key, value);
      },
      async deleteItem(key) {
        window.sessionStorage.removeItem(key);
      },
    }
  : {
      getItem: SecureStore.getItemAsync,
      setItem: SecureStore.setItemAsync,
      deleteItem: SecureStore.deleteItemAsync,
    };

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  token: string;
  user: {
    userId: string;
    username: string;
    role: 'ADMIN' | 'DRIVER';
  };
}

export interface AuthState {
  token: string | null;
  user: LoginResponse['user'] | null;
  isAuthenticated: boolean;
}

export async function login(username: string, password: string): Promise<LoginResponse> {
  const response = await fetch(buildUrl('/api/v1/auth/login'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ username, password }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error ?? 'Login failed');
  }

  if (!data.success || !data.token || !data.user) {
    throw new Error('Invalid login response');
  }

  if (data.user.role !== 'DRIVER') {
    throw new Error('Driver account required');
  }

  return data;
}

export async function saveToken(token: string): Promise<void> {
  await tokenStorage.setItem(TOKEN_KEY, token);
}

export async function getToken(): Promise<string | null> {
  return tokenStorage.getItem(TOKEN_KEY);
}

export async function deleteToken(): Promise<void> {
  await tokenStorage.deleteItem(TOKEN_KEY);
}

export const clearToken = deleteToken;

export async function restoreSession(): Promise<AuthState> {
  try {
    const token = await getToken();
    if (token) {
      return { token, user: null, isAuthenticated: true };
    }
  } catch (error) {
    console.warn('[auth-service] Failed to restore session token:', error);
  }

  return { token: null, user: null, isAuthenticated: false };
}