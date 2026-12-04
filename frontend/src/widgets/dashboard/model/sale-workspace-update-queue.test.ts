import { describe, expect, it, vi } from 'vitest';
import type { Sale } from '../../../entities/sale';
import { patchLineItemsById } from './line-item-ops';
import { createSaleWorkspaceUpdateQueue } from './sale-workspace-update-queue';

const lineItem = {
  id: 'item-1',
  kind: 'service' as const,
  name: 'Postage',
  price: 2000,
  quantity: 1,
  warrantyPeriod: 30,
};

const sale = (patch: Partial<Sale> = {}): Sale => ({
  id: 'sale-1',
  recordNumber: 'r000704',
  saleDate: '2026-01-01T00:00:00.000Z',
  quantity: 1,
  salePrice: 2000,
  kind: 'sale',
  status: 'new',
  paidAmount: 0,
  note: '',
  timeline: [],
  paymentHistory: [],
  lineItems: [{ ...lineItem }],
  client: {
    id: 'client-1',
    name: 'Client',
    phone: '+380000000000',
    status: 'ok',
  },
  product: null,
  manager: null,
  master: null,
  issuedBy: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...patch,
});

describe('createSaleWorkspaceUpdateQueue', () => {
  it('serializes overlapping updates and rebases the second on the first response', async () => {
    let current = sale();
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let persistCount = 0;
    const persist = vi.fn(async (latest: Sale, payload: { lineItems?: Sale['lineItems'] }) => {
      persistCount += 1;
      if (persistCount === 1) await firstGate;
      current = {
        ...latest,
        lineItems: payload.lineItems ?? latest.lineItems,
        updatedAt: `2026-01-01T00:00:0${persistCount}.000Z`,
      };
      return current;
    });
    const onError = vi.fn();
    const queue = createSaleWorkspaceUpdateQueue({
      persist,
      getLatestSale: (saleId) =>
        current.id === saleId ? current : undefined,
      onError,
    });

    queue.enqueue('sale-1', (latest) => ({
      lineItems: patchLineItemsById(latest.lineItems, 'item-1', undefined, {
        price: 20,
      }),
    }));
    queue.enqueue('sale-1', (latest) => ({
      lineItems: patchLineItemsById(latest.lineItems, 'item-1', undefined, {
        quantity: 2,
      }),
    }));

    await vi.waitFor(() => {
      expect(persist).toHaveBeenCalledTimes(1);
    });
    releaseFirst();

    await vi.waitFor(() => {
      expect(persist).toHaveBeenCalledTimes(2);
    });

    expect(persist.mock.calls[0]?.[0].updatedAt).toBe(
      '2026-01-01T00:00:00.000Z',
    );
    expect(persist.mock.calls[1]?.[0].updatedAt).toBe(
      '2026-01-01T00:00:01.000Z',
    );
    expect(persist.mock.calls[1]?.[1].lineItems?.[0]).toMatchObject({
      price: 20,
      quantity: 2,
    });
    expect(onError).not.toHaveBeenCalled();
  });

  it('keeps the chain moving after a failed persist', async () => {
    let current = sale();
    const persist = vi
      .fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockImplementation(async (latest: Sale, payload: { lineItems?: Sale['lineItems'] }) => {
        current = {
          ...latest,
          lineItems: payload.lineItems ?? latest.lineItems,
          updatedAt: '2026-01-01T00:00:02.000Z',
        };
        return current;
      });
    const onError = vi.fn();
    const queue = createSaleWorkspaceUpdateQueue({
      persist,
      getLatestSale: () => current,
      onError,
    });

    const firstResult = queue.enqueue('sale-1', () => ({
      lineItems: patchLineItemsById(current.lineItems, 'item-1', undefined, {
        price: 1,
      }),
    }));
    const secondResult = queue.enqueue('sale-1', (latest) => ({
      lineItems: patchLineItemsById(latest.lineItems, 'item-1', undefined, {
        price: 250,
      }),
    }));
    const skippedResult = queue.enqueue('sale-1', () => null);

    await vi.waitFor(() => {
      expect(persist).toHaveBeenCalledTimes(2);
    });
    expect(await firstResult).toBe(false);
    expect(await secondResult).toBe(true);
    expect(await skippedResult).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
    // The sale id lets the workspace reload the card after a 409.
    expect(onError).toHaveBeenCalledWith(expect.any(Error), undefined, 'sale-1');
    expect(persist.mock.calls[1]?.[1].lineItems?.[0]?.price).toBe(250);
  });

  it('waits for async onError reload before running the next queued update', async () => {
    const events: string[] = [];
    let current = sale({ updatedAt: '2026-01-01T00:00:00.000Z' });
    let resolveReload!: () => void;

    const persist = vi
      .fn()
      .mockRejectedValueOnce(new Error('409 conflict'))
      .mockImplementationOnce(async (latest: Sale, payload: { lineItems?: Sale['lineItems'] }) => {
        events.push(`persist2:${latest.updatedAt}`);
        current = {
          ...latest,
          lineItems: payload.lineItems ?? latest.lineItems,
          updatedAt: '2026-01-01T00:00:05.000Z',
        };
        return current;
      });

    const onError = vi.fn(async () => {
      events.push('onError:start');
      await new Promise<void>((resolve) => {
        resolveReload = resolve;
      });
      current = sale({
        updatedAt: '2026-01-01T00:00:04.000Z',
      });
      events.push('onError:end');
    });

    const queue = createSaleWorkspaceUpdateQueue({
      persist,
      getLatestSale: () => current,
      onError,
    });

    const first = queue.enqueue('sale-1', () => {
      events.push('updater1');
      return { lineItems: current.lineItems };
    });
    const second = queue.enqueue('sale-1', (latest) => {
      events.push(`updater2:${latest.updatedAt}`);
      return {
        lineItems: patchLineItemsById(latest.lineItems, 'item-1', undefined, {
          price: 999,
        }),
      };
    });

    await vi.waitFor(() => {
      expect(events).toEqual(['updater1', 'onError:start']);
    });
    expect(persist).toHaveBeenCalledTimes(1);

    resolveReload();

    expect(await first).toBe(false);
    expect(await second).toBe(true);
    expect(events).toEqual([
      'updater1',
      'onError:start',
      'onError:end',
      'updater2:2026-01-01T00:00:04.000Z',
      'persist2:2026-01-01T00:00:04.000Z',
    ]);
  });
});
