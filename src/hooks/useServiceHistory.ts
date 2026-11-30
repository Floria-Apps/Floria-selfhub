import { useInfiniteQuery } from '@tanstack/react-query';
import { historyFor } from '../lib/server-client';
import { isServerMode } from '../lib/transport';
import { useSnapshots } from '../stores/snapshots';
import type { HistorySample } from '../lib/history';

const PAGE_SIZE = 50;
const EMPTY: HistorySample[] = [];

/**
 * Histórico do serviço em modo paginado.
 *
 * - `server`: buscado sob demanda na API (`GET /api/services/:id/history`) e
 *   carregado em páginas conforme o usuário pede "carregar mais".
 * - `tauri`/`web`: lido do armazenamento local, onde o polling já registrou as
 *   amostras — não há paginação porque o histórico é limitado na origem.
 */
export const useServiceHistory = (serviceId: string) => {
  const serverMode = isServerMode();
  const localSamples = useSnapshots((state) => state.history[serviceId] ?? EMPTY);

  const query = useInfiniteQuery({
    queryKey: ['history', serviceId],
    queryFn: ({ pageParam }) => historyFor(serviceId, PAGE_SIZE, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length * PAGE_SIZE,
    enabled: serverMode,
  });

  if (!serverMode) {
    return {
      samples: localSamples,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: async () => {},
    };
  }

  return {
    samples: query.data?.pages.flat() ?? EMPTY,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
  };
};
