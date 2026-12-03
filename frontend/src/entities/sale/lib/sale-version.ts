/**
 * Sale version helpers for multi-window safety
 * (see DOCUMENTATION/STATE_MANAGEMENT.md#sale-write-concurrency).
 *
 * Every Sale write bumps `updatedAt`, so a response or refetch with an older
 * `updatedAt` than the cached copy is stale (it was started before a newer
 * write landed) and must not replace the cache.
 */

import { isConflictRequestError } from '../../../shared/lib/request';

type Versioned = { updatedAt?: string | null } | null | undefined;

const toTime = (value: Versioned) => {
  const time = value?.updatedAt ? Date.parse(value.updatedAt) : Number.NaN;
  return Number.isFinite(time) ? time : null;
};

export const isSaleOlderThan = (candidate: Versioned, current: Versioned) => {
  const candidateTime = toTime(candidate);
  const currentTime = toTime(current);
  return (
    candidateTime !== null && currentTime !== null && candidateTime < currentTime
  );
};

export const pickNewerSale = <T extends Versioned>(current: T, incoming: T): T =>
  isSaleOlderThan(incoming, current) ? current : incoming;

/**
 * 409 from a Sale write. API helpers rethrow plain `Error(message)`, so the
 * server message ("... was modified by another user ...") is matched too.
 */
export const isSaleConflictError = (error: unknown) =>
  isConflictRequestError(error) ||
  (error instanceof Error &&
    error.message.toLowerCase().includes('modified by another user'));

type DetailLike = {
  updatedAt?: string | null;
  timeline?: unknown[] | null;
};

/**
 * Next value for the `['saleDetail', id]` cache when a sale arrives from a
 * write response, a list row or an optimistic update:
 * - an older version never replaces a newer card;
 * - a compact list row (same version, timeline stripped) keeps the card's
 *   live feed instead of blanking it.
 */
export const mergeSaleDetailUpdate = <T extends DetailLike>(
  current: T | undefined,
  incoming: T,
): T => {
  if (!current) return incoming;
  if (isSaleOlderThan(incoming, current)) return current;
  if (
    current.updatedAt === incoming.updatedAt &&
    (incoming.timeline ?? []).length === 0 &&
    (current.timeline ?? []).length > 0
  ) {
    return { ...incoming, timeline: current.timeline };
  }
  return incoming;
};
