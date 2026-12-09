import {
  QueryClient,
  QueryClientProvider,
  focusManager,
  type QueryClientConfig,
} from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { ApiError } from '@/lib/api-client';

const config: QueryClientConfig = {
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: (attempt, error) => {
        if (error instanceof ApiError) {
          // Never retry a permission, validation or session error; only transient ones.
          return error.status === 0 || error.status === 429 || error.status >= 500
            ? attempt < 2
            : false;
        }
        return attempt < 1;
      },
    },
  },
};

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient(config));

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      focusManager.setFocused(status === 'active');
    });
    return () => subscription.remove();
  }, []);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
