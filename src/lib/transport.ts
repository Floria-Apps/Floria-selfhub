/**
 * Modos de transporte do frontend.
 *
 * - `tauri`: app desktop, chamadas via `invoke`.
 * - `web`:   `pnpm dev` no navegador, HTTP direto aos serviços (CORS depende do serviço).
 * - `server`: build servido pelo `floria-server`, dados via API `/api/...`.
 */
export type TransportMode = 'tauri' | 'web' | 'server';

/**
 * Unique source of truth for detecting the Tauri runtime.
 * Checks for the existence of the __TAURI_INTERNALS__ global, which
 * is injected by the webview.
 */
export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export function getTransportMode(): TransportMode {
  if (isTauri()) return 'tauri';
  // Permite forçar o modo via variável de ambiente do Vite.
  const forced = import.meta.env.VITE_TRANSPORT_MODE as string | undefined;
  if (forced === 'server' || forced === 'web') return forced;
  if (import.meta.env.VITE_API_BASE) return 'server';
  // Em dev, o frontend fala direto com os serviços (comportamento atual).
  if (import.meta.env.DEV) return 'web';
  // Build de produção servido pelo floria-server.
  return 'server';
}

export function isServerMode(): boolean {
  return getTransportMode() === 'server';
}

export function isTauriMode(): boolean {
  return getTransportMode() === 'tauri';
}

export function isWebMode(): boolean {
  return getTransportMode() === 'web';
}

/**
 * Base da API do servidor. Vazia em modo tauri/web (não usada).
 */
export function apiBase(): string {
  const explicit = import.meta.env.VITE_API_BASE as string | undefined;
  if (explicit) return explicit.replace(/\/+$/, '');
  return '';
}

/**
 * Erro da API do servidor com status HTTP.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Extracts a human-readable message from an error body.
 * The server's adapter returns `{ error: "@..." }` (i18n key with `@` prefix);
 * other bodies are converted to text.
 */
function errorMessage(status: number, body: unknown): string {
  if (body && typeof body === 'object') {
    const error = (body as { error?: unknown }).error;
    if (typeof error === 'string' && error) return error;
  }
  if (typeof body === 'string' && body) return body;
  return `HTTP ${status}`;
}

/**
 * Fetch fino para a API do servidor. Centraliza credenciais (cookie de sessão)
 * e tratamento de erro HTTP.
 */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const url = `${apiBase()}${path.startsWith('/') ? path : `/${path}`}`;
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = await res.text().catch(() => '');
    }
    throw new ApiError(errorMessage(res.status, body), res.status, body);
  }
  return res;
}
