/**
 * Rotas da API HTTP do `floria-server`.
 *
 * Consumidas pelo `ServerClient` (`lib/server-client.ts`) e pelos adaptadores
 * em modo servidor. Os tipos de payload vivem em `lib/server-client.ts` e nos
 * bindings gerados em `src/types/generated/`.
 */

export const API_ROUTES = {
  services: '/api/services',
  service: (id: string) => `/api/services/${encodeURIComponent(id)}`,
  snapshot: (id: string) => `/api/services/${encodeURIComponent(id)}/snapshot`,
  action: (id: string, actionId: string) =>
    `/api/services/${encodeURIComponent(id)}/actions/${encodeURIComponent(actionId)}`,
  history: (id: string) => `/api/services/${encodeURIComponent(id)}/history`,
  health: (id: string) => `/api/services/${encodeURIComponent(id)}/health`,
  login: '/api/auth/login',
  logout: '/api/auth/logout',
  me: '/api/auth/me',
} as const;
