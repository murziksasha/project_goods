import { afterEach, describe, expect, it } from 'vitest';
import { queryClient, queryKeys } from '../../../shared/api/queryClient';
import type { Sale } from '../model/types';
import { keepNewerSaleDetail } from './saleApi';

const saleId = 'sale-guard-1';
const buildSale = (updatedAt: string, names: string[]) =>
  ({
    id: saleId,
    updatedAt,
    lineItems: names.map((name, index) => ({ id: `li-${index}`, name })),
  }) as unknown as Sale;

afterEach(() => {
  queryClient.removeQueries({ queryKey: queryKeys.saleDetail(saleId) });
});

describe('sale detail stale GET guard', () => {
  it('does not let a GET started before a save overwrite the saved card', async () => {
    let resolveGet: (sale: Sale) => void = () => undefined;
    const staleGet = new Promise<Sale>((resolve) => {
      resolveGet = resolve;
    });
    const fetching = queryClient.fetchQuery({
      queryKey: queryKeys.saleDetail(saleId),
      queryFn: async () => keepNewerSaleDetail(saleId, await staleGet),
    });

    // Own save lands while the GET is in flight.
    const saved = buildSale('2026-12-03T10:00:02.000Z', ['Діагностика', 'Ремонт']);
    queryClient.setQueryData(queryKeys.saleDetail(saleId), saved);
    resolveGet(buildSale('2026-12-03T10:00:01.000Z', ['Діагностика']));
    await fetching;

    const cached = queryClient.getQueryData<Sale>(queryKeys.saleDetail(saleId));
    expect(cached?.lineItems.map((item) => item.name)).toEqual([
      'Діагностика',
      'Ремонт',
    ]);
  });

  it('accepts a newer GET (change from another window)', () => {
    queryClient.setQueryData(
      queryKeys.saleDetail(saleId),
      buildSale('2026-12-03T10:00:01.000Z', ['Діагностика']),
    );
    const fresh = buildSale('2026-12-03T10:00:03.000Z', ['Діагностика', 'Ремонт']);
    expect(keepNewerSaleDetail(saleId, fresh)).toBe(fresh);
  });
});
