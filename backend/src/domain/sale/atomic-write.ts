import type { ClientSession } from 'mongoose';
import { Sale, type SaleDocument } from './model';
import { assertNotStale, HttpError } from '../../shared/lib/errors';

/**
 * Atomic Sale writes (see DOCUMENTATION/STATE_MANAGEMENT.md#sale-write-concurrency).
 *
 * - Every write is conditional on the `updatedAt` read at the start of the
 *   request (`findOneAndUpdate({ _id, updatedAt })`). A concurrent write from
 *   another window/user makes the filter miss and the request fails with 409
 *   instead of silently overwriting newer data (lost update).
 * - Append-only arrays (`timeline`, `paymentHistory`, `returnEvents`) are never
 *   rewritten from a snapshot; new entries are added with `$push` at position 0
 *   (newest first), so history cannot be wiped by a stale or compact copy.
 */

export const SALE_CONFLICT_MESSAGE =
  'Sale was modified by another user. Reload and try again.';

export const assertSaleVersionPresent = (expected: unknown) => {
  if (
    expected === undefined ||
    expected === null ||
    String(expected).trim() === ''
  ) {
    throw new HttpError(400, 'expectedUpdatedAt is required.');
  }
  const parsed = new Date(String(expected));
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, 'Invalid expectedUpdatedAt value.');
  }
};

export const requireSaleVersion = (expected: unknown, actual: Date) => {
  if (
    expected === undefined ||
    expected === null ||
    String(expected).trim() === ''
  ) {
    throw new HttpError(400, 'expectedUpdatedAt is required.');
  }
  assertNotStale(expected, actual, 'Sale');
};

export type SaleTimelineEntryInput = {
  id: string;
  kind?: 'manual' | 'system';
  author: string;
  message: string;
  createdAt: Date;
};

type AppendArrays = {
  timeline?: unknown[];
  paymentHistory?: unknown[];
  returnEvents?: unknown[];
};

export type AtomicSaleUpdate = {
  set?: Record<string, unknown>;
  unset?: string[];
  inc?: Record<string, number>;
  prepend?: AppendArrays;
};

const toEntryId = (entry: unknown) =>
  entry && typeof entry === 'object'
    ? String((entry as { id?: unknown }).id ?? '').trim()
    : '';

/**
 * Entries from the payload that are not stored yet (matched by `id`).
 * Accepts both the legacy full array (`[new, ...old]`) and the append-only
 * form (`[new]`); existing entries are never removed or replaced.
 */
export const getNewTimelineEntries = <T>(
  existing: unknown[] | null | undefined,
  incoming: T[] | null | undefined,
): T[] => {
  if (!Array.isArray(incoming) || incoming.length === 0) return [];
  const known = new Set(
    (existing ?? []).map(toEntryId).filter(Boolean),
  );
  const seen = new Set<string>();
  return incoming.filter((entry) => {
    const id = toEntryId(entry);
    if (!id || known.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

export const buildAtomicSaleUpdateDoc = ({
  set = {},
  unset = [],
  inc = {},
  prepend = {},
}: AtomicSaleUpdate) => {
  const doc: Record<string, unknown> = {};
  const cleanSet = Object.fromEntries(
    Object.entries(set).filter(([, value]) => value !== undefined),
  );
  const unsetFields = unset;
  if (Object.keys(cleanSet).length > 0) doc.$set = cleanSet;
  if (unsetFields.length > 0) {
    doc.$unset = Object.fromEntries(unsetFields.map((key) => [key, '']));
  }
  if (Object.keys(inc).length > 0) doc.$inc = inc;
  const push = Object.fromEntries(
    Object.entries(prepend)
      .filter(([, entries]) => Array.isArray(entries) && entries.length > 0)
      .map(([field, entries]) => [
        field,
        { $each: entries, $position: 0 },
      ]),
  );
  if (Object.keys(push).length > 0) doc.$push = push;
  return doc;
};

/**
 * Applies `update` only when the stored `updatedAt` still equals
 * `expectedUpdatedAt`. Pass `expectedUpdatedAt: null` for append-only writes
 * (e.g. live feed comments) that are safe without a version check.
 */
export const updateSaleAtomically = async ({
  saleId,
  expectedUpdatedAt,
  update,
  session,
}: {
  saleId: string;
  expectedUpdatedAt: Date | null;
  update: AtomicSaleUpdate;
  session?: ClientSession | null;
}): Promise<SaleDocument> => {
  const filter: Record<string, unknown> = { _id: saleId };
  if (expectedUpdatedAt) filter.updatedAt = expectedUpdatedAt;
  const updated = await Sale.findOneAndUpdate(
    filter,
    buildAtomicSaleUpdateDoc(update),
    { returnDocument: 'after', runValidators: true, session: session ?? undefined },
  ).lean<SaleDocument | null>();
  if (updated) return updated;

  const exists = await Sale.exists({ _id: saleId });
  if (!exists) throw new HttpError(404, 'Sale not found.');
  throw new HttpError(409, SALE_CONFLICT_MESSAGE);
};

const pickFinancialState = (sale: SaleDocument) =>
  JSON.stringify({
    status: sale.status ?? '',
    paidAmount: sale.paidAmount ?? 0,
    discount: sale.discount ?? null,
    lineItems: sale.lineItems ?? [],
    paymentHistory: (sale.paymentHistory ?? []).map((entry) =>
      toEntryId(entry),
    ),
  });

/**
 * For money flows (payment / refund / return) the finance transaction is
 * already booked when the Sale write runs. If the version check misses only
 * because non-financial fields changed meanwhile (comment, note, kit, master,
 * kanban rank), the write is re-applied on top of the fresh version.
 * Any change of status / paidAmount / discount / lineItems / paymentHistory
 * still fails with 409.
 */
export const updateSaleAtomicallyWithRebase = async ({
  saleId,
  snapshot,
  update,
  session,
  maxAttempts = 3,
}: {
  saleId: string;
  snapshot: SaleDocument;
  update: AtomicSaleUpdate;
  session?: ClientSession | null;
  maxAttempts?: number;
}): Promise<SaleDocument> => {
  const baseline = pickFinancialState(snapshot);
  let expectedUpdatedAt = snapshot.updatedAt;
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await updateSaleAtomically({
        saleId,
        expectedUpdatedAt,
        update,
        session,
      });
    } catch (error) {
      const isConflict =
        error instanceof HttpError && error.statusCode === 409;
      if (!isConflict || attempt >= maxAttempts) throw error;
      const fresh = await Sale.findById(saleId, null, {
        session: session ?? undefined,
      }).lean<SaleDocument | null>();
      if (!fresh) throw new HttpError(404, 'Sale not found.');
      if (pickFinancialState(fresh) !== baseline) throw error;
      expectedUpdatedAt = fresh.updatedAt;
    }
  }
};

const APPEND_ONLY_FIELDS = ['timeline', 'paymentHistory', 'returnEvents'] as const;

/**
 * Converts a legacy "full next document" update (where append-only arrays are
 * written as `[new, ...snapshot]`) into an atomic update: append-only arrays
 * become `$push` of the new head entries, everything else is `$set`.
 */
export const toAtomicSaleUpdate = (
  snapshot: SaleDocument,
  nextDoc: Record<string, unknown>,
): AtomicSaleUpdate => {
  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  const prepend: AppendArrays = {};
  for (const [key, value] of Object.entries(nextDoc)) {
    if ((APPEND_ONLY_FIELDS as readonly string[]).includes(key)) {
      const existing = ((snapshot as unknown as Record<string, unknown>)[key] ??
        []) as unknown[];
      const incoming = Array.isArray(value) ? value : [];
      const withIds = incoming.some((entry) => toEntryId(entry));
      prepend[key as keyof AppendArrays] = withIds
        ? getNewTimelineEntries(existing, incoming)
        : incoming.slice(0, Math.max(incoming.length - existing.length, 0));
      continue;
    }
    if (value === undefined) {
      unset.push(key);
      continue;
    }
    set[key] = value;
  }
  return { set, unset, prepend };
};

/**
 * Read-modify-write for background Sale maintenance (renames, merges): the
 * update is rebuilt from the freshest document and written with the version
 * check, retrying when another writer got in between.
 */
export const updateSaleWithRetry = async <
  T extends { updatedAt?: Date | null },
>({
  saleId,
  snapshot,
  build,
  session,
  maxAttempts = 5,
}: {
  saleId: string;
  snapshot: T;
  build: (current: T) => Record<string, unknown> | null;
  session?: ClientSession | null;
  maxAttempts?: number;
}): Promise<SaleDocument | null> => {
  let current: T | null = snapshot;
  for (let attempt = 1; current; attempt += 1) {
    const nextDoc = build(current);
    if (!nextDoc) return null;
    try {
      return await updateSaleAtomically({
        saleId,
        expectedUpdatedAt: current.updatedAt ?? null,
        update: toAtomicSaleUpdate(
          current as unknown as SaleDocument,
          nextDoc,
        ),
        session,
      });
    } catch (error) {
      const isConflict =
        error instanceof HttpError && error.statusCode === 409;
      if (!isConflict || attempt >= maxAttempts) throw error;
      current = await Sale.findById(saleId, null, {
        session: session ?? undefined,
      }).lean<T | null>();
    }
  }
  return null;
};
