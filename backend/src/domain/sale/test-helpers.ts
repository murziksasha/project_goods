import { vi } from 'vitest';

export const leanResult = <T>(value: T) => ({
  lean: vi.fn().mockResolvedValue(value),
});

export const leanSelectResult = <T>(value: T) => ({
  select: vi.fn().mockReturnValue(leanResult(value)),
});

const defaultSaleDate = new Date('2026-05-31T10:00:00.000Z');

export const withFormatSaleFields = <T extends Record<string, unknown>>(sale: T) => ({
  saleDate: defaultSaleDate,
  client: '507f1f77bcf86cd799439011',
  clientSnapshot: {
    name: 'Client',
    phone: '+380000000000',
    status: 'new',
  },
  recordNumber: 'r000001',
  createdAt: defaultSaleDate,
  updatedAt: defaultSaleDate,
  ...sale,
});
type AtomicSaleUpdateDoc = {
  $set?: Record<string, unknown>;
  $unset?: Record<string, unknown>;
  $push?: Record<string, { $each?: unknown[] }>;
};

/**
 * Flattens a `{ $set, $unset, $push }` Sale update (see atomic-write.ts) into
 * the plain field map the document looks like after the write. `$push`
 * entries are prepended to `base[field]` (newest-first arrays).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose shape for test assertions
type FlatSaleUpdate = Record<string, any>;

export const flattenSaleUpdate = (
  update: AtomicSaleUpdateDoc,
  base?: Record<string, unknown> | null,
): FlatSaleUpdate => {
  const result: FlatSaleUpdate = { ...(update.$set ?? {}) };
  for (const key of Object.keys(update.$unset ?? {})) {
    result[key] = undefined;
  }
  for (const [key, value] of Object.entries(update.$push ?? {})) {
    const existing = Array.isArray(base?.[key]) ? (base?.[key] as unknown[]) : [];
    result[key] = [...(value.$each ?? []), ...existing];
  }
  return result;
};
