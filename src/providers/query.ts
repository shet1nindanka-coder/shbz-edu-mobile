// The app's single QueryClient. A module-level singleton (not React state) because non-React code — the
// pending-writes queue, the session cleanup — needs the same instance the provider serves.
import type { QueryClient } from '@tanstack/react-query';

import { createAppQueryClient } from '@/services/query';

import { getAppRuntime } from './services';

let client: QueryClient | null = null;

export function getQueryClient(): QueryClient {
  client ??= createAppQueryClient({ endedSessions: () => getAppRuntime().endedSessions() });
  return client;
}
