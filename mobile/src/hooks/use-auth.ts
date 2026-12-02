import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { restoreSession, saveToken, clearToken, login as loginApi, type AuthState } from '@/services/auth.service';

export function useAuth() {
  const [authState, setAuthState] = useState<AuthState>({ token: null, user: null, isAuthenticated: false });
  const [isRestoring, setIsRestoring] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    restoreSession().then((state) => {
      setAuthState(state);
      setIsRestoring(false);
    });
  }, []);

  async function login(username: string, password: string): Promise<void> {
    setError(null);
    try {
      const response = await loginApi(username, password);
      await saveToken(response.token);
      setAuthState({ token: response.token, user: response.user, isAuthenticated: true });
      router.replace('/tracking');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed';
      setError(message);
      throw err;
    }
  }

  async function logout(): Promise<void> {
    await clearToken();
    setAuthState({ token: null, user: null, isAuthenticated: false });
    setError(null);
    router.replace('/login');
  }

  function clearError(): void {
    setError(null);
  }

  return {
    ...authState,
    isRestoring,
    error,
    login,
    logout,
    clearError,
  };
}