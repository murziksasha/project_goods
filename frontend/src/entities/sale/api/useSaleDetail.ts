import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/queryClient';
import { getSaleById, keepNewerSaleDetail } from './saleApi';

export const useSaleDetail = (saleId: string | null, enabled = true) =>
  useQuery({
    queryKey: queryKeys.saleDetail(saleId ?? ''),
    // Guard: a GET started before a newer write (own save, SSE refresh from
    // another window) must not overwrite the newer cached copy.
    queryFn: async () =>
      keepNewerSaleDetail(saleId ?? '', await getSaleById(saleId ?? '')),
    enabled: Boolean(enabled && saleId),
    staleTime: 10_000,
  });
