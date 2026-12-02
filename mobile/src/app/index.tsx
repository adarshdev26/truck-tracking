import { useEffect } from 'react';
import { router } from 'expo-router';
import { useAuth } from '@/hooks/use-auth';

export default function Index() {
  const { isRestoring, isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isRestoring) {
      router.replace(isAuthenticated ? '/tracking' : '/login');
    }
  }, [isRestoring, isAuthenticated]);

  return null;
}