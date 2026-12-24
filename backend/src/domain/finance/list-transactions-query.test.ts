import { describe, expect, it } from 'vitest';
import {
  buildFinanceTransactionsFilter,
  FINANCE_TRANSACTIONS_DEFAULT_PAGE_SIZE,
  FINANCE_TRANSACTIONS_DEFAULT_WINDOW_DAYS,
  getDefaultFinanceTransactionsDateFrom,
  hasFinanceTransactionsDateFilter,
  parseListFinanceTransactionsQuery,
} from './list-transactions-query';

describe('list-transactions-query', () => {
  it('applies defaults for empty query', () => {
    expect(parseListFinanceTransactionsQuery({})).toEqual({
      page: 1,
      pageSize: FINANCE_TRANSACTIONS_DEFAULT_PAGE_SIZE,
      sortBy: 'date',
      sortDirection: 'desc',
    });
  });

  it('parses filters, pagination, amount bounds, and clamps page size', () => {
    const options = parseListFinanceTransactionsQuery({
      page: '2',
      pageSize: '500',
      dateFrom: '2026-01-01',
      dateTo: '2026-01-31',
      amountFrom: '100.5',
      amountTo: '250,75',
      type: 'withdraw',
      currency: 'uah',
      fromCashboxId: '111111111111111111111111',
      toCashboxId: '222222222222222222222222',
      cashboxId: '333333333333333333333333',
      note: 'Payment',
      category: 'rent',
      sortBy: 'amount',
      sortDirection: 'asc',
    });

    expect(options.page).toBe(2);
    expect(options.pageSize).toBe(200);
    expect(options.amountFrom).toBe(100.5);
    expect(options.amountTo).toBe(250.75);
    expect(options.currency).toBe('UAH');
    expect(options.type).toBe('withdraw');
    expect(options.category).toBe('rent');
    expect(hasFinanceTransactionsDateFilter(options)).toBe(true);
  });

  it('handles zero and ignores invalid or negative amount query params', () => {
    expect(
      parseListFinanceTransactionsQuery({
        amountFrom: '0',
        amountTo: '0.01',
      }),
    ).toMatchObject({
      amountFrom: 0,
      amountTo: 0.01,
    });

    const invalid = parseListFinanceTransactionsQuery({
      amountFrom: '-10',
      amountTo: 'not-a-number',
    });
    expect(invalid.amountFrom).toBeUndefined();
    expect(invalid.amountTo).toBeUndefined();

    const empty = parseListFinanceTransactionsQuery({
      amountFrom: '   ',
      amountTo: '',
    });
    expect(empty.amountFrom).toBeUndefined();
    expect(empty.amountTo).toBeUndefined();
  });

  it('builds mongo filter with date range, cashbox scope, and amount bounds', () => {
    const filter = buildFinanceTransactionsFilter(
      parseListFinanceTransactionsQuery({
        dateFrom: '2026-03-01',
        dateTo: '2026-03-31',
        amountFrom: '100',
        amountTo: '500.5',
        cashboxId: '111111111111111111111111',
        note: 'order',
        category: 'salary',
      }),
    );

    expect(filter.$or).toEqual([
      { fromCashbox: '111111111111111111111111' },
      { toCashbox: '111111111111111111111111' },
    ]);
    expect(filter.note).toEqual({
      $regex: 'order',
      $options: 'i',
    });
    expect(filter.category).toBe('salary');
    expect(filter.amount).toEqual({
      $gte: 100,
      $lte: 500.5,
    });
    expect(filter.transactionDate).toEqual({
      $gte: new Date('2026-03-01T00:00:00.000Z'),
      $lte: new Date('2026-03-31T23:59:59.999Z'),
    });
  });

  it('builds single-sided amount filters including 0', () => {
    const fromOnly = buildFinanceTransactionsFilter(
      parseListFinanceTransactionsQuery({ amountFrom: '0' }),
      new Date('2026-03-31T12:00:00.000Z'),
    );
    expect(fromOnly.amount).toEqual({ $gte: 0 });

    const toOnly = buildFinanceTransactionsFilter(
      parseListFinanceTransactionsQuery({ amountTo: '250' }),
      new Date('2026-03-31T12:00:00.000Z'),
    );
    expect(toOnly.amount).toEqual({ $lte: 250 });
  });

  it('applies the default 30-day window when neither dateFrom nor dateTo is set', () => {
    const now = new Date('2026-03-31T12:00:00.000Z');
    expect(FINANCE_TRANSACTIONS_DEFAULT_WINDOW_DAYS).toBe(30);
    expect(getDefaultFinanceTransactionsDateFrom(now)).toBe('2026-03-02');

    const filter = buildFinanceTransactionsFilter(
      parseListFinanceTransactionsQuery({}),
      now,
    );
    expect(filter.transactionDate).toEqual({
      $gte: new Date('2026-03-02T00:00:00.000Z'),
    });
  });

  it('does not apply the default 30-day window when dateFrom or dateTo is set', () => {
    const now = new Date('2026-03-31T12:00:00.000Z');

    const onlyFrom = buildFinanceTransactionsFilter(
      parseListFinanceTransactionsQuery({ dateFrom: '2025-01-01' }),
      now,
    );
    expect(onlyFrom.transactionDate).toEqual({
      $gte: new Date('2025-01-01T00:00:00.000Z'),
    });

    const onlyTo = buildFinanceTransactionsFilter(
      parseListFinanceTransactionsQuery({ dateTo: '2025-12-31' }),
      now,
    );
    expect(onlyTo.transactionDate).toEqual({
      $lte: new Date('2025-12-31T23:59:59.999Z'),
    });
  });
});
