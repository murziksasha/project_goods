import { describe, expect, it } from 'vitest';
import {
  isSaleConflictError,
  isSaleOlderThan,
  mergeSaleDetailUpdate,
  pickNewerSale,
} from './sale-version';

const at = (updatedAt?: string | null) => ({ updatedAt });

describe('sale version guard', () => {
  it('detects an older response', () => {
    expect(isSaleOlderThan(at('2026-12-03T10:00:00.000Z'), at('2026-12-03T10:00:01.000Z'))).toBe(true);
    expect(isSaleOlderThan(at('2026-12-03T10:00:01.000Z'), at('2026-12-03T10:00:01.000Z'))).toBe(false);
    expect(isSaleOlderThan(at('2026-12-03T10:00:02.000Z'), at('2026-12-03T10:00:01.000Z'))).toBe(false);
  });

  it('treats missing versions as not older', () => {
    expect(isSaleOlderThan(at(null), at('2026-12-03T10:00:01.000Z'))).toBe(false);
    expect(isSaleOlderThan(at('2026-12-03T10:00:01.000Z'), undefined)).toBe(false);
  });

  it('keeps the newer copy', () => {
    const newer = at('2026-12-03T10:00:02.000Z');
    const older = at('2026-12-03T10:00:01.000Z');
    expect(pickNewerSale(newer, older)).toBe(newer);
    expect(pickNewerSale(older, newer)).toBe(newer);
  });
});

describe('mergeSaleDetailUpdate (order card cache)', () => {
  const entry = { id: 'tl-1' };

  it('ignores an older write response or refetch', () => {
    const current = { updatedAt: '2026-12-03T10:00:02.000Z', timeline: [entry] };
    const older = { updatedAt: '2026-12-03T10:00:01.000Z', timeline: [] };
    expect(mergeSaleDetailUpdate(current, older)).toBe(current);
  });

  it('keeps the live feed when a compact list row of the same version arrives', () => {
    const current = { updatedAt: '2026-12-03T10:00:02.000Z', timeline: [entry] };
    const compactRow = { updatedAt: '2026-12-03T10:00:02.000Z', timeline: [] };
    expect(mergeSaleDetailUpdate(current, compactRow).timeline).toEqual([entry]);
  });

  it('takes a newer version as is', () => {
    const current = { updatedAt: '2026-12-03T10:00:01.000Z', timeline: [entry] };
    const newer = { updatedAt: '2026-12-03T10:00:02.000Z', timeline: [] };
    expect(mergeSaleDetailUpdate(current, newer)).toBe(newer);
    expect(mergeSaleDetailUpdate(undefined, newer)).toBe(newer);
  });
});

describe('isSaleConflictError', () => {
  it('matches the server conflict message rethrown as a plain Error', () => {
    expect(
      isSaleConflictError(new Error('Sale was modified by another user. Reload and try again.')),
    ).toBe(true);
    expect(isSaleConflictError(new Error('Network Error'))).toBe(false);
  });
});
