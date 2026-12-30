import { apiFetch } from './transport';
import { API_ROUTES } from './api-contract';
import { t } from './i18n';
import type { HistorySample } from './history';

/**
 * Resposta de `GET /api/auth/me` e `POST /api/auth/login`.
 */
interface AuthResponse {
  authenticated: boolean;
}

/**
 * Resposta de `GET /api/services/:id/history`.
 */
interface HistoryResponse {
  samples: {
    at: number;
    health: 'ok' | 'warn' | 'bad';
    stats: { index: number; label: string; value: number; unit: string }[];
  }[];
}

/**
 * Resposta de `GET /api/services/:id/health` (pode ser o estado armazenado
 * ou `{health: "unknown"}`).
 */
interface HealthResponse {
  serviceId?: string;
  health: 'ok' | 'warn' | 'bad' | 'unknown';
  error?: string;
  updatedAt?: number | string;
  responseTimeMs?: number;
}

/**
 * Corpo de `POST /api/services` e `PUT /api/services/:id`.
 * O frontend gera o `id` no lado do cliente (UUID).
 * Credenciais são opcionais: no `update`, só envie se quiser alterar;
 * no `create`, são obrigatórias dependendo do tipo de serviço.
 */
export interface CreateServiceBody {
  id: string;
  type: string;
  name: string;
  baseUrl: string;
  alias?: string;
  slug?: string;
  insecure?: boolean;
  favorite?: boolean;
  group?: string;
  monitoringPaused?: boolean;
  alertsEnabled?: boolean;
  token?: string;
  username?: string;
  password?: string;
}

/**
 * Visão do serviço devolvida pelo servidor (sem credenciais).
 * Campos em camelCase graças a `#[serde(rename_all = "camelCase")]` no Rust.
 */
export interface ServiceView {
  id: string;
  type: string;
  name: string;
  baseUrl: string;
  alias?: string;
  slug?: string;
  insecure: boolean;
  favorite: boolean;
  group?: string;
  monitoringPaused: boolean;
  alertsEnabled: boolean;
}

/**
 * Login com senha do admin. Define cookie de sessão.
 * 200 -> {authenticated: true}, 401 -> credenciais inválidas.
 */
export async function login(password: string): Promise<void> {
  await apiFetch(API_ROUTES.login, {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

/**
 * Logout — destrói a sessão.
 * 204 No Content.
 */
export async function logout(): Promise<void> {
  await apiFetch(API_ROUTES.logout, { method: 'POST' });
}

/**
 * Verifica se há sessão ativa. Rota pública (não requer auth).
 */
export async function me(): Promise<AuthResponse> {
  const res = await apiFetch(API_ROUTES.me);
  return res.json();
}

/**
 * Lista todos os serviços (sem credenciais).
 */
export async function listServices(): Promise<ServiceView[]> {
  const res = await apiFetch(API_ROUTES.services);
  return res.json();
}

/**
 * Cria um novo serviço. O frontend deve gerar o `id` (UUID).
 * Credenciais obrigatórias conforme o tipo de serviço.
 */
export async function createService(body: CreateServiceBody): Promise<ServiceView> {
  const res = await apiFetch(API_ROUTES.services, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return res.json();
}

/**
 * Atualiza um serviço existente.
 * Envie credenciais (token/username/password) APENAS se quiser alterá-las.
 * Se omitidas, o servidor mantém as atuais.
 * Para apagar credenciais, envie string vazia.
 */
export async function updateService(id: string, body: CreateServiceBody): Promise<ServiceView> {
  const res = await apiFetch(API_ROUTES.service(id), {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  return res.json();
}

/**
 * Remove um serviço e seus segredos.
 * 204 No Content.
 */
export async function removeService(id: string): Promise<void> {
  await apiFetch(API_ROUTES.service(id), { method: 'DELETE' });
}

/**
 * Busca histórico do serviço.
 * Aplica i18n nos `label` das stats (o servidor devolve chaves i18n como `nd.playing`).
 */
export async function historyFor(
  id: string,
  limit: number = 50,
  offset: number = 0
): Promise<HistorySample[]> {
  const res = await apiFetch(API_ROUTES.history(id) + `?limit=${limit}&offset=${offset}`);
  const data = (await res.json()) as HistoryResponse;

  return data.samples.map((sample) => ({
    at: sample.at,
    health: sample.health,
    stats: sample.stats.map((stat) => ({
      index: stat.index,
      label: t(stat.label),
      value: stat.value,
      unit: stat.unit,
    })),
  }));
}

/**
 * Busca estado de saúde do serviço.
 * Devolve o estado armazenado ou `{health: "unknown"}` se não houver.
 */
export async function healthFor(id: string): Promise<HealthResponse> {
  const res = await apiFetch(API_ROUTES.health(id));
  return res.json();
}
