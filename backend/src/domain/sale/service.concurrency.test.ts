import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CatalogProduct } from '../catalog-product/model';
import * as catalogProductService from '../catalog-product/service';
import { Employee } from '../employee/model';
import * as financeService from '../finance/service';
import { Product } from '../product/model';
import * as serviceCatalogService from '../service-catalog/service';
import { updateSaleAtomicallyWithRebase } from './atomic-write';
import { Sale } from './model';
import { acceptSalePayment, updateSaleWorkspace } from './service';
import { leanResult, leanSelectResult, withFormatSaleFields } from './test-helpers';

/**
 * Multi-window / multi-user races against an in-memory Sale store that honours
 * the `{ _id, updatedAt }` filter and `$set` / `$unset` / `$push` like MongoDB.
 */

const saleId = '507f1f77bcf86cd799439012';
const T1 = new Date('2026-12-03T10:00:00.000Z');
const diag = {
  id: 'li-diag',
  kind: 'service',
  name: 'Діагностика',
  price: 250,
  quantity: 1,
  warrantyPeriod: 1,
  serialNumbers: [],
};
const remont = {
  id: 'li-remont',
  kind: 'service',
  name: 'Ремонт',
  price: 750,
  quantity: 1,
  warrantyPeriod: 1,
  serialNumbers: [],
};
const oldEntry = {
  id: 'tl-old',
  kind: 'manual',
  author: 'Owner',
  message: 'Client called',
  createdAt: new Date('2026-12-02T10:00:00.000Z'),
};

let db: any;
let tick = 0;
const clone = <T>(value: T): T => structuredClone(value);

const applyUpdate = (doc: any, update: any) => {
  const next = { ...doc, ...(update.$set ?? {}) };
  for (const key of Object.keys(update.$unset ?? {})) delete next[key];
  for (const [key, value] of Object.entries<any>(update.$push ?? {})) {
    next[key] = [...value.$each, ...(next[key] ?? [])];
  }
  tick += 1;
  next.updatedAt = new Date(T1.getTime() + tick * 1000);
  return next;
};

const installStore = () => {
  vi.spyOn(Sale, 'findById').mockImplementation(
    () => leanResult(clone(db)) as never,
  );
  vi.spyOn(Sale, 'findOneAndUpdate').mockImplementation(
    (filter: any, update: any) => {
      const matches =
        filter._id === saleId &&
        (!filter.updatedAt ||
          new Date(filter.updatedAt).getTime() === db.updatedAt.getTime());
      if (matches) db = applyUpdate(db, update);
      return leanResult(matches ? clone(db) : null) as never;
    },
  );
  vi.spyOn(Sale, 'exists').mockResolvedValue({ _id: saleId } as never);
};

beforeEach(() => {
  vi.restoreAllMocks();
  tick = 0;
  db = withFormatSaleFields({
    _id: saleId,
    kind: 'repair',
    status: 'new',
    paidAmount: 0,
    salePrice: 0,
    quantity: 1,
    product: null,
    productSnapshot: { article: '', name: 'iPhone', serialNumber: '' },
    timeline: [oldEntry],
    paymentHistory: [],
    lineItems: [diag],
    discount: { mode: 'percent', value: 0 },
    master: null,
    issuedBy: null,
    createdAt: T1,
    updatedAt: T1,
    userNote: '',
    kit: [],
  });
  vi.spyOn(mongoose, 'isValidObjectId').mockImplementation(
    (value: unknown) =>
      typeof value === 'string' && /^[a-f\d]{24}$/i.test(value),
  );
  Object.defineProperty(mongoose.connection, 'readyState', {
    configurable: true,
    get: () => 0,
  });
  vi.spyOn(catalogProductService, 'upsertCatalogProducts').mockResolvedValue(
    undefined as never,
  );
  vi.spyOn(serviceCatalogService, 'attachServiceCatalogIds').mockImplementation(
    async (items) => items,
  );
  vi.spyOn(CatalogProduct, 'countDocuments').mockResolvedValue(0 as never);
  vi.spyOn(Sale, 'find').mockReturnValue(leanSelectResult([]) as never);
  vi.spyOn(Employee, 'findById').mockReturnValue(leanResult(null) as never);
  vi.spyOn(Product, 'findById').mockReturnValue(leanResult(null) as never);
  installStore();
});

const lineNames = () => db.lineItems.map((item: { name: string }) => item.name);

describe('Sale write concurrency (multi-window)', () => {
  it('rejects a stale save with 409 instead of wiping a service added in another window', async () => {
    let releaseB: () => void = () => undefined;
    const gateB = new Promise<void>((resolve) => {
      releaseB = resolve;
    });
    // Window B reads the sale, then stalls before its write.
    vi.spyOn(serviceCatalogService, 'attachServiceCatalogIds').mockImplementation(
      async (items) => {
        if (items.length === 1) await gateB;
        return items;
      },
    );

    const windowB = updateSaleWorkspace(saleId, {
      kind: 'repair',
      status: 'new',
      lineItems: [diag],
      userNote: 'stale window',
      expectedUpdatedAt: T1.toISOString(),
    } as never);
    // Window A adds "Ремонт" on the same version.
    const windowA = await updateSaleWorkspace(saleId, {
      kind: 'repair',
      status: 'new',
      lineItems: [diag, remont],
      expectedUpdatedAt: T1.toISOString(),
    } as never);
    expect(windowA.lineItems.map((item) => item.name)).toEqual([
      'Діагностика',
      'Ремонт',
    ]);

    releaseB();
    await expect(windowB).rejects.toMatchObject({ statusCode: 409 });
    expect(lineNames()).toEqual(['Діагностика', 'Ремонт']);
    expect(db.userNote).toBe('');
  });

  it('note-only save does not rewrite lineItems', async () => {
    await updateSaleWorkspace(saleId, {
      kind: 'repair',
      status: 'new',
      userNote: 'Call before pickup',
      expectedUpdatedAt: T1.toISOString(),
    } as never);

    const update = vi.mocked(Sale.findOneAndUpdate).mock.calls[0][1] as any;
    expect(update.$set).not.toHaveProperty('lineItems');
    expect(update.$set).not.toHaveProperty('status');
    expect(update.$set.userNote).toBe('Call before pickup');
    expect(lineNames()).toEqual(['Діагностика']);
  });

  it('saves userNote with a system timeline entry without touching lineItems or system note', async () => {
    db.note = 'Created with device';
    const noteEntry = {
      id: 'tl-note-1',
      kind: 'system',
      author: 'Manager',
      message: 'Manager updated note.',
      createdAt: new Date('2026-12-03T10:01:00.000Z'),
    };

    const updated = await updateSaleWorkspace(saleId, {
      kind: 'repair',
      status: 'new',
      userNote: 'Call before pickup',
      timeline: [noteEntry],
      expectedUpdatedAt: T1.toISOString(),
    } as never);

    const update = vi.mocked(Sale.findOneAndUpdate).mock.calls[0][1] as any;
    expect(update.$set.userNote).toBe('Call before pickup');
    expect(update.$set).not.toHaveProperty('lineItems');
    expect(update.$set).not.toHaveProperty('note');
    expect(update.$push.timeline.$each).toHaveLength(1);
    expect(update.$push.timeline.$each[0]).toMatchObject({
      id: 'tl-note-1',
      kind: 'system',
      message: 'Manager updated note.',
    });
    expect(updated.userNote).toBe('Call before pickup');
    expect(updated.note).toBe('Created with device');
    expect(db.userNote).toBe('Call before pickup');
    expect(db.note).toBe('Created with device');
    expect(lineNames()).toEqual(['Діагностика']);
    expect(db.timeline.map((entry: { id: string }) => entry.id)).toEqual([
      'tl-note-1',
      'tl-old',
    ]);
  });

  it('rejects a stale userNote + system timeline save with 409 without overwriting userNote', async () => {
    db = applyUpdate(db, { $set: { userNote: 'First note' } });
    const noteEntry = {
      id: 'tl-note-stale',
      kind: 'system',
      author: 'Manager',
      message: 'Manager updated note.',
      createdAt: new Date('2026-12-03T10:02:00.000Z'),
    };

    await expect(
      updateSaleWorkspace(saleId, {
        kind: 'repair',
        status: 'new',
        userNote: 'Second note',
        timeline: [noteEntry],
        expectedUpdatedAt: T1.toISOString(),
      } as never),
    ).rejects.toMatchObject({ statusCode: 409 });

    expect(db.userNote).toBe('First note');
    expect(db.timeline.map((entry: { id: string }) => entry.id)).toEqual([
      'tl-old',
    ]);
  });

  it('keeps both live feed comments sent concurrently from two windows', async () => {
    const commentA = {
      id: 'tl-a',
      kind: 'manual',
      author: 'Owner',
      message: 'From window A',
      createdAt: new Date('2026-12-03T10:01:00.000Z'),
    };
    const commentB = { ...commentA, id: 'tl-b', message: 'From window B' };

    await updateSaleWorkspace(saleId, {
      timeline: [commentA],
      expectedUpdatedAt: T1.toISOString(),
    } as never);
    // Window B still holds version T1 — comments are append-only, no 409.
    await updateSaleWorkspace(saleId, {
      timeline: [commentB],
      expectedUpdatedAt: T1.toISOString(),
    } as never);

    expect(db.timeline.map((entry: { id: string }) => entry.id)).toEqual([
      'tl-b',
      'tl-a',
      'tl-old',
    ]);
  });

  it('does not wipe history when a patch carries a compact/stale timeline', async () => {
    const statusEntry = {
      id: 'tl-status',
      kind: 'system',
      author: 'Owner',
      message: 'Status changed',
      createdAt: new Date('2026-12-03T10:02:00.000Z'),
    };
    await updateSaleWorkspace(saleId, {
      kind: 'repair',
      status: 'in_progress',
      // Built from a compact list row (no timeline) => only the new entry.
      timeline: [statusEntry],
      expectedUpdatedAt: T1.toISOString(),
    } as never);

    expect(db.status).toBe('in_progress');
    expect(db.timeline.map((entry: { id: string }) => entry.id)).toEqual([
      'tl-status',
      'tl-old',
    ]);
  });
});

describe('payment concurrency', () => {
  const paymentPayload = {
    cashboxId: 'cashbox-1',
    amount: '250',
    paymentMethod: 'cash',
    action: 'deposit',
    author: 'Manager',
  };

  beforeEach(() => {
    vi.spyOn(financeService, 'createFinanceTransaction').mockResolvedValue({
      id: '507f1f77bcf86cd799439088',
      toCashbox: { name: 'Main' },
      fromCashbox: { name: 'Main' },
    } as never);
    vi.spyOn(financeService, 'rollbackFinanceTransaction').mockResolvedValue(
      undefined as never,
    );
  });

  it('rejects a payment from a stale window before booking money', async () => {
    db = applyUpdate(db, { $set: { lineItems: [diag, remont] } });

    await expect(
      acceptSalePayment(saleId, {
        ...paymentPayload,
        expectedUpdatedAt: T1.toISOString(),
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(financeService.createFinanceTransaction).not.toHaveBeenCalled();
    expect(db.paidAmount).toBe(0);
  });

  it('accepts a payment on the current version', async () => {
    const updated = await acceptSalePayment(saleId, {
      ...paymentPayload,
      expectedUpdatedAt: T1.toISOString(),
    });
    expect(updated.paidAmount).toBe(250);
    expect(db.paymentHistory).toHaveLength(1);
    expect(db.timeline.at(-1).id).toBe('tl-old');
  });

  it('rebases a money write when only non-financial fields changed meanwhile', async () => {
    const snapshot = clone(db);
    db = applyUpdate(db, { $set: { userNote: 'changed in window B' } });

    const updated = await updateSaleAtomicallyWithRebase({
      saleId,
      snapshot,
      update: { set: { paidAmount: 250 } },
    });
    expect(updated.paidAmount).toBe(250);
    expect(db.userNote).toBe('changed in window B');
  });

  it('keeps 409 when financial fields changed meanwhile', async () => {
    const snapshot = clone(db);
    db = applyUpdate(db, { $set: { lineItems: [diag, remont] } });

    await expect(
      updateSaleAtomicallyWithRebase({
        saleId,
        snapshot,
        update: { set: { paidAmount: 250 } },
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(db.paidAmount).toBe(0);
  });
});
