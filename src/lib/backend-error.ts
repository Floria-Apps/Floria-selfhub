import { t } from './i18n';

/**
 * Mapeia códigos de erro do backend (prefixo `@`) para mensagens i18n.
 * Usado por adaptadores Tauri e server para traduzir erros do core.
 */
export function mapBackendError(error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error);
  if (!message.startsWith('@')) return new Error(message);

  if (message.startsWith('@err.status:')) {
    const status = Number(message.slice('@err.status:'.length));
    return new Error(t('err.status', { status }));
  }
  if (message.startsWith('@nd.refused:')) {
    return new Error(t('nd.refused', { msg: message.slice('@nd.refused:'.length) }));
  }

  const key = message.slice(1);
  return new Error(t(key));
}
