import { afterEach, describe, expect, it } from 'vitest';
import type {
  Cashbox,
  FinanceTransaction,
  SupplierOrderPaymentQueueItem,
} from '../../../entities/finance';
import {
  canCancelAccountingTransaction,
  canCancelAccountingTransferTransaction,
  canPerformTransferBetweenCashboxes,
  filterFinanceTransactions,
  getAccountingTotals,
  getAccountingCashboxCurrencyRows,
  getAllowedAccountingTransactionCurrencies,
  isCashboxCurrencyUncheckLocked,
  getActiveTransactionFiltersCount,
  normalizeTransactionAmountFilterInput,
  parseTransactionAmountFilter,
  getBalanceAfterByTransactionId,
  getFinanceOverview,
  initialTransactionFilters,
  toFinanceTransactionsListParams,
  normalizeCurrencyActivity,
  findSupplierOrderByTransactionToken,
  findSupplierOrderForQueueItem,
  isAccountingOrderLinkedNote,
  normalizeTransactionOrderToken,
  parseTransactionOrderToken,
  resolveCashboxOperationForm,
  resolveTransactionNoteLink,
  upsertLastOperationByCashbox,
  accountingTabInformationMigrationKey,
  accountingTabStorageKey,
  getStoredAccountingTab,
  isAccountingTab,
  migrateLegacyAccountingTabStorage,
} from './accounting';

const createCashbox = (
  id: string,
  balances: Record<string, number>,
  isArchived = false,
): Cashbox => ({
  id,
  name: `Cashbox ${id}`,
  balances,
  enabledCurrencies: { UAH: true, USD: false },
  isDefault: id === 'cash-1',
  isNonCash: false,
  isArchived,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const createTransaction = (
  patch: Partial<FinanceTransaction>,
): FinanceTransaction => ({
  id: patch.id ?? 'tx-1',
  type: patch.type ?? 'deposit',
  amount: patch.amount ?? 100,
  currency: patch.currency ?? 'UAH',
  fromCashbox: patch.fromCashbox ?? null,
  toCashbox: patch.toCashbox ?? { id: 'cash-1', name: 'Cashbox cash-1' },
  note: patch.note ?? '',
  transactionDate: patch.transactionDate ?? '2026-01-01T10:00:00.000Z',
  status: patch.status ?? 'active',
  isCancellation: patch.isCancellation ?? false,
  cancelsTransactionId: patch.cancelsTransactionId,
  cancellationTransactionId: patch.cancellationTransactionId,
  cancelledAt: patch.cancelledAt,
  createdAt: patch.createdAt ?? '2026-01-01T10:00:00.000Z',
  updatedAt: patch.updatedAt ?? '2026-01-01T10:00:00.000Z',
});

describe('accounting model helpers', () => {
  it('summarizes cashbox totals and finance overview rows', () => {
    const cashboxes = [
      createCashbox('cash-1', { UAH: 100, USD: 5 }),
      createCashbox('cash-2', { UAH: 50, USD: 0 }),
    ];
    const archivedCashbox = createCashbox('cash-3', { UAH: 0, USD: 0 }, true);
    const supplierOrdersQueue: SupplierOrderPaymentQueueItem[] = [
      {
        id: 'order-1',
        orderBaseId: 'base-1',
        number: 'PO-1',
        supplierName: 'Supplier',
        deliveryDate: '',
        total: 75,
        createdAt: '2026-01-01',
      },
    ];

    expect(getAccountingTotals(cashboxes)).toEqual({ UAH: 150, USD: 5 });

    const overview = getFinanceOverview({
      allCashboxes: [...cashboxes, archivedCashbox],
      allCurrencyCodes: ['UAH', 'USD'],
      cashboxes,
      getCurrencyBalance: (cashbox, currency) => cashbox.balances[currency] ?? 0,
      isGlobalCurrencyActive: () => true,
      report: null,
      supplierOrdersQueue,
      transactions: [createTransaction({ id: 'tx-1', amount: 25 })],
    });

    expect(overview.pendingSupplierTotal).toBe(75);
    expect(overview.activeCashboxCount).toBe(2);
    expect(overview.archivedCashboxCount).toBe(1);
    expect(overview.currencyRows.find((row) => row.currency === 'UAH')?.total).toBe(150);
  });

  it('calculates balance after each transaction from current balances', () => {
    const cashboxes = [createCashbox('cash-1', { UAH: 120, USD: 0 })];
    const transactions = [
      createTransaction({
        id: 'latest-deposit',
        type: 'deposit',
        amount: 20,
        toCashbox: { id: 'cash-1', name: 'Main' },
        transactionDate: '2026-01-02T10:00:00.000Z',
      }),
      createTransaction({
        id: 'older-withdraw',
        type: 'withdraw',
        amount: 30,
        fromCashbox: { id: 'cash-1', name: 'Main' },
        toCashbox: null,
        transactionDate: '2026-01-01T10:00:00.000Z',
      }),
    ];

    expect(getBalanceAfterByTransactionId({ cashboxes, transactions })).toEqual({
      'latest-deposit': 120,
      'older-withdraw': 100,
    });
  });

  it('filters, sorts, and counts active transaction filters', () => {
    const matching = createTransaction({
      id: 'matching',
      type: 'withdraw',
      amount: 40,
      fromCashbox: { id: 'cash-1', name: 'Main' },
      toCashbox: null,
      note: 'Payment for order SO-1',
      transactionDate: '2026-01-03T10:00:00.000Z',
    });
    const other = createTransaction({
      id: 'other',
      type: 'deposit',
      amount: 10,
      note: 'Other',
      transactionDate: '2026-01-01T10:00:00.000Z',
    });
    const filters = {
      ...initialTransactionFilters,
      type: 'withdraw' as const,
      note: 'order',
      sortBy: 'amount' as const,
      sortDirection: 'asc' as const,
    };

    expect(
      filterFinanceTransactions({
        filters,
        selectedCashboxId: 'cash-1',
        transactions: [other, matching],
      }),
    ).toEqual([matching]);
    expect(getActiveTransactionFiltersCount(filters)).toBe(2);
  });

  it('maps transaction filters to finance transactions API params including amount bounds', () => {
    expect(
      toFinanceTransactionsListParams({
        filters: {
          ...initialTransactionFilters,
          dateFrom: '2026-01-01',
          dateTo: '2026-01-31',
          amountFrom: '0',
          amountTo: '250.5',
          type: 'transfer',
          currency: 'USD',
          fromCashboxId: 'from-1',
          toCashboxId: 'to-1',
          note: '  manual ',
        },
        page: 2,
        pageSize: 30,
        selectedCashboxId: 'cash-1',
      }),
    ).toEqual({
      page: 2,
      pageSize: 30,
      dateFrom: '2026-01-01',
      dateTo: '2026-01-31',
      amountFrom: 0,
      amountTo: 250.5,
      type: 'transfer',
      currency: 'USD',
      fromCashboxId: 'from-1',
      toCashboxId: 'to-1',
      cashboxId: 'cash-1',
      note: 'manual',
      sortBy: 'date',
      sortDirection: 'desc',
    });
  });

  it('parses, normalizes, counts, and filters transaction amount bounds', () => {
    expect(parseTransactionAmountFilter('100')).toBe(100);
    expect(parseTransactionAmountFilter('250,55')).toBe(250.55);
    expect(parseTransactionAmountFilter('0')).toBe(0);
    expect(parseTransactionAmountFilter('-5')).toBeUndefined();
    expect(parseTransactionAmountFilter('')).toBeUndefined();
    expect(normalizeTransactionAmountFilterInput(' 150,50 ')).toBe('150.5');
    expect(normalizeTransactionAmountFilterInput('-1')).toBe('');

    const t1 = createTransaction({ id: 't1', amount: 100 });
    const t2 = createTransaction({ id: 't2', amount: 250 });
    const t3 = createTransaction({ id: 't3', amount: 500 });

    const rangeFilters = {
      ...initialTransactionFilters,
      amountFrom: '100',
      amountTo: '250',
    };
    expect(
      filterFinanceTransactions({
        filters: rangeFilters,
        selectedCashboxId: '',
        transactions: [t1, t2, t3],
      }).map((tx) => tx.id),
    ).toEqual(['t1', 't2']);
    expect(getActiveTransactionFiltersCount(rangeFilters)).toBe(2);
    expect(
      getActiveTransactionFiltersCount({
        ...initialTransactionFilters,
        amountFrom: '100',
      }),
    ).toBe(1);
  });

  it('normalizes currency activity maps without dropping required defaults', () => {
    expect(normalizeCurrencyActivity({ USD: false }, ['UAH', 'USD'])).toEqual({
      UAH: true,
      USD: false,
    });
  });

  it('locks unchecking a cashbox currency with operations or a positive balance', () => {
    const funded = createCashbox('cash-1', { UAH: 100, USD: 7 });
    const usedEmpty = {
      ...createCashbox('cash-2', { UAH: 0, USD: 0 }),
      hasCurrencyOperations: { UAH: false, USD: true },
    };
    const unusedEmpty = createCashbox('cash-3', { UAH: 0, USD: 0 });

    expect(isCashboxCurrencyUncheckLocked(funded, 'USD')).toBe(true);
    expect(isCashboxCurrencyUncheckLocked(usedEmpty, 'USD')).toBe(true);
    expect(isCashboxCurrencyUncheckLocked(unusedEmpty, 'USD')).toBe(false);
  });

  it('hides disabled empty UAH on USD-only cashboxes', () => {
    const usdOnly = {
      ...createCashbox('cash-usd', { UAH: 0, USD: 0 }),
      enabledCurrencies: { UAH: false, USD: true } as Record<string, boolean>,
    };
    const getCurrencyBalance = (cashbox: Cashbox, currency: string) =>
      cashbox.balances[currency] ?? 0;

    expect(
      getAccountingCashboxCurrencyRows({
        allCurrencyCodes: ['UAH', 'USD'],
        cashbox: usdOnly,
        getCurrencyBalance,
        isCashboxCurrencyActive: (_cashboxId, currency) =>
          usdOnly.enabledCurrencies[currency] === true,
        isGlobalCurrencyActive: () => true,
      }).map((row) => row.currency),
    ).toEqual(['USD']);
  });

  it('hides disabled empty USD balances and shows existing disabled USD as withdraw-only', () => {
    const emptyUsdCashbox = createCashbox('cash-1', { UAH: 100, USD: 0 });
    const fundedUsdCashbox = createCashbox('cash-2', { UAH: 50, USD: 7 });
    const getCurrencyBalance = (cashbox: Cashbox, currency: string) =>
      cashbox.balances[currency] ?? 0;
    const isCashboxCurrencyActive = (cashboxId: string, currency: string) => {
      const cashbox = [emptyUsdCashbox, fundedUsdCashbox].find(
        (item) => item.id === cashboxId,
      );
      return cashbox?.enabledCurrencies[currency] === true;
    };

    expect(
      getAccountingCashboxCurrencyRows({
        allCurrencyCodes: ['UAH', 'USD'],
        cashbox: emptyUsdCashbox,
        getCurrencyBalance,
        isCashboxCurrencyActive,
        isGlobalCurrencyActive: () => true,
      }).map((row) => row.currency),
    ).toEqual(['UAH']);

    expect(
      getAccountingCashboxCurrencyRows({
        allCurrencyCodes: ['UAH', 'USD'],
        cashbox: fundedUsdCashbox,
        getCurrencyBalance,
        isCashboxCurrencyActive,
        isGlobalCurrencyActive: () => true,
      }),
    ).toContainEqual({
      currency: 'USD',
      balance: 7,
      canAccept: false,
      canWithdraw: true,
    });
  });

  it('allows transaction currencies according to per-cashbox currency settings', () => {
    const source = {
      ...createCashbox('cash-1', { UAH: 100, USD: 20 }),
      enabledCurrencies: { UAH: true, USD: true } as Record<string, boolean>,
    };
    const disabledDestination = createCashbox('cash-2', { UAH: 0, USD: 0 });
    const enabledDestination = {
      ...createCashbox('cash-3', { UAH: 0, USD: 0 }),
      enabledCurrencies: { UAH: true, USD: true } as Record<string, boolean>,
    };
    const cashboxes = [source, disabledDestination, enabledDestination];
    const getCurrencyBalance = (cashbox: Cashbox, currency: string) =>
      cashbox.balances[currency] ?? 0;
    const isCashboxCurrencyActive = (cashboxId: string, currency: string) =>
      cashboxes.find((cashbox) => cashbox.id === cashboxId)?.enabledCurrencies[
        currency
      ] === true;

    expect(
      getAllowedAccountingTransactionCurrencies({
        allCurrencyCodes: ['UAH', 'USD'],
        cashboxes,
        fromCashboxId: source.id,
        getCurrencyBalance,
        isCashboxCurrencyActive,
        isGlobalCurrencyActive: () => true,
        toCashboxId: disabledDestination.id,
        type: 'transfer',
      }),
    ).toEqual(['UAH']);

    expect(
      getAllowedAccountingTransactionCurrencies({
        allCurrencyCodes: ['UAH', 'USD'],
        cashboxes,
        fromCashboxId: source.id,
        getCurrencyBalance,
        isCashboxCurrencyActive,
        isGlobalCurrencyActive: () => true,
        toCashboxId: enabledDestination.id,
        type: 'transfer',
      }),
    ).toEqual(['UAH', 'USD']);
  });

  it('allows cancelling an eligible transfer on the same business day', () => {
    const transfer = createTransaction({
      type: 'transfer',
      fromCashbox: { id: 'cash-1', name: 'Main' },
      toCashbox: { id: 'cash-2', name: 'Reserve' },
      transactionDate: '2026-05-31T08:00:00.000Z',
    });

    expect(
      canCancelAccountingTransferTransaction({
        canCreateTransfer: true,
        now: new Date('2026-05-31T20:59:00.000Z'),
        transaction: transfer,
      }),
    ).toBe(true);
  });

  it('hides cancellation for transfers from a previous business day', () => {
    const transfer = createTransaction({
      type: 'transfer',
      fromCashbox: { id: 'cash-1', name: 'Main' },
      toCashbox: { id: 'cash-2', name: 'Reserve' },
      transactionDate: '2026-05-30T08:00:00.000Z',
    });

    expect(
      canCancelAccountingTransferTransaction({
        canCreateTransfer: true,
        now: new Date('2026-05-31T08:00:00.000Z'),
        transaction: transfer,
      }),
    ).toBe(false);
  });

  it('rejects cancellation for ineligible transaction states', () => {
    const transfer = createTransaction({
      type: 'transfer',
      fromCashbox: { id: 'cash-1', name: 'Main' },
      toCashbox: { id: 'cash-2', name: 'Reserve' },
      transactionDate: '2026-05-31T08:00:00.000Z',
    });
    const now = new Date('2026-05-31T12:00:00.000Z');

    expect(
      canCancelAccountingTransferTransaction({
        canCreateTransfer: false,
        now,
        transaction: transfer,
      }),
    ).toBe(false);
    expect(
      canCancelAccountingTransferTransaction({
        canCreateTransfer: true,
        now,
        transaction: { ...transfer, status: 'cancelled' },
      }),
    ).toBe(false);
    expect(
      canCancelAccountingTransferTransaction({
        canCreateTransfer: true,
        now,
        transaction: { ...transfer, isCancellation: true },
      }),
    ).toBe(false);
    expect(
      canCancelAccountingTransferTransaction({
        canCreateTransfer: true,
        now,
        transaction: { ...transfer, cancelsTransactionId: 'tx-old' },
      }),
    ).toBe(false);
    expect(
      canCancelAccountingTransaction({
        canCreateDeposit: true,
        canCreateWithdraw: true,
        canCreateTransfer: true,
        now,
        transaction: { ...transfer, type: 'deposit', toCashbox: { id: 'cash-2', name: 'Reserve' }, fromCashbox: null },
      }),
    ).toBe(true);
    expect(
      canCancelAccountingTransaction({
        canCreateDeposit: true,
        canCreateWithdraw: false,
        canCreateTransfer: false,
        now,
        transaction: { ...transfer, type: 'deposit', toCashbox: { id: 'cash-2', name: 'Reserve' }, fromCashbox: null },
      }),
    ).toBe(true);
    expect(
      canCancelAccountingTransaction({
        canCreateDeposit: false,
        canCreateWithdraw: true,
        canCreateTransfer: false,
        now,
        transaction: { ...transfer, type: 'withdraw', fromCashbox: { id: 'cash-1', name: 'Main' }, toCashbox: null },
      }),
    ).toBe(true);
    expect(
      canCancelAccountingTransaction({
        canCreateDeposit: true,
        canCreateWithdraw: true,
        canCreateTransfer: true,
        now,
        transaction: { ...transfer, note: 'Payment for order SO-1' },
      }),
    ).toBe(false);
    expect(isAccountingOrderLinkedNote('Supplier order payment: SO-1')).toBe(true);
    expect(isAccountingOrderLinkedNote('Оплата за замовлення ПП-77')).toBe(true);
    expect(isAccountingOrderLinkedNote('Return for sale s001: item')).toBe(true);
    expect(isAccountingOrderLinkedNote('Serial return for sale s001: item')).toBe(true);
    expect(isAccountingOrderLinkedNote('Full return for sale s001')).toBe(true);
    expect(
      canCancelAccountingTransaction({
        canCreateDeposit: true,
        canCreateWithdraw: true,
        canCreateTransfer: true,
        now,
        transaction: { ...transfer, note: 'Оплата за замовлення ПП-77' },
      }),
    ).toBe(false);
  });

  it('restores remembered cashbox operation fields when available', () => {
    const cashboxes = [createCashbox('cash-1', { UAH: 100 }), createCashbox('cash-2', { UAH: 50 })];
    const memory = upsertLastOperationByCashbox({}, 'withdraw', {
      fromCashboxId: 'cash-2',
      toCashboxId: '',
      currency: 'UAH',
    });

    expect(
      resolveCashboxOperationForm({
        type: 'withdraw',
        cashboxId: 'cash-2',
        cashboxes,
        memory,
        secondCashboxId: 'cash-1',
      }),
    ).toMatchObject({
      type: 'withdraw',
      fromCashboxId: 'cash-2',
      toCashboxId: '',
      currency: 'UAH',
    });
  });

  it('validates whether a transfer can be performed between two different cashboxes', () => {
    expect(canPerformTransferBetweenCashboxes('cashbox-1', 'cashbox-2')).toBe(true);
    expect(canPerformTransferBetweenCashboxes('cashbox-1', 'cashbox-1')).toBe(false);
    expect(canPerformTransferBetweenCashboxes('cashbox-1', '')).toBe(false);
    expect(canPerformTransferBetweenCashboxes('', 'cashbox-2')).toBe(false);
    expect(canPerformTransferBetweenCashboxes(undefined, 'cashbox-2')).toBe(false);
    expect(canPerformTransferBetweenCashboxes('cashbox-1', undefined)).toBe(false);
  });

  it('parses order token only from documented payment/refund note patterns', () => {
    expect(parseTransactionOrderToken('Payment for order r000066')).toBe('r000066');
    expect(parseTransactionOrderToken('Refund for order ABC-123')).toBe('ABC-123');
    expect(parseTransactionOrderToken('Оплата замовлення SO-42')).toBe('SO-42');
    expect(parseTransactionOrderToken('Оплата за замовлення SO-42')).toBe('SO-42');
    expect(parseTransactionOrderToken('Оплата за замовлення ПП-77')).toBe('ПП-77');
    expect(parseTransactionOrderToken('Supplier order payment: SO-1')).toBe('SO-1');
    expect(parseTransactionOrderToken('payment for order x1')).toBe('x1'); // case insen
    expect(parseTransactionOrderToken('Some other note with order foo')).toBe(null);
    expect(parseTransactionOrderToken('Deposit manual')).toBe(null);
    expect(parseTransactionOrderToken('')).toBe(null);
    expect(parseTransactionOrderToken(null)).toBe(null);
    expect(parseTransactionOrderToken('Payment for order r000066 extra')).toBe('r000066');
  });

  it('normalizes item suffixes and resolves supplier orders from transaction notes', () => {
    expect(normalizeTransactionOrderToken('SO-1-2')).toBe('so-1');
    expect(normalizeTransactionOrderToken('SO-1')).toBe('so-1');
    expect(normalizeTransactionOrderToken('SO-42')).toBe('so-42');
    expect(normalizeTransactionOrderToken('SO-1779142808517')).toBe(
      'so-1779142808517',
    );
    expect(normalizeTransactionOrderToken('SO-1779142808517-1')).toBe(
      'so-1779142808517',
    );

    const supplierOrders = [
      {
        id: 'supplier-1',
        orderBaseId: 'SO-1',
        number: 'SO-1',
      },
    ] as any[];

    expect(
      findSupplierOrderByTransactionToken('SO-1-2', supplierOrders)?.id,
    ).toBe('supplier-1');
    expect(
      resolveTransactionNoteLink({
        note: 'Supplier order payment: SO-1',
        sales: [],
        supplierOrders,
      }),
    ).toEqual({
      kind: 'supplier',
      supplierOrder: supplierOrders[0],
    });
    expect(
      resolveTransactionNoteLink({
        note: 'Payment for order MISSING',
        sales: [],
        supplierOrders,
      }),
    ).toEqual({ kind: 'linked' });
    expect(
      resolveTransactionNoteLink({
        note: 'Manual cash note',
        sales: [],
        supplierOrders,
      }),
    ).toEqual({ kind: 'manual' });
  });

  it('resolves the correct supplier order when multiple SO-* automation numbers exist', () => {
    const supplierOrders = [
      {
        id: 'supplier-1',
        orderBaseId: 'SO-1',
        number: 'SO-1',
      },
      {
        id: 'supplier-5',
        orderBaseId: 'SO-5',
        number: 'SO-5',
      },
      {
        id: 'supplier-9',
        orderBaseId: 'SO-9',
        number: 'SO-9',
      },
    ] as any[];

    expect(
      findSupplierOrderByTransactionToken('SO-5', supplierOrders)?.id,
    ).toBe('supplier-5');
    expect(
      resolveTransactionNoteLink({
        note: 'Payment for order SO-5',
        sales: [],
        supplierOrders,
      }),
    ).toEqual({
      kind: 'supplier',
      supplierOrder: supplierOrders[1],
    });
    expect(
      resolveTransactionNoteLink({
        note: 'Оплата за замовлення SO-9',
        sales: [],
        supplierOrders,
      }),
    ).toEqual({
      kind: 'supplier',
      supplierOrder: supplierOrders[2],
    });
  });

  it('resolves queue item to the matching full order by stable ids, never blank number', () => {
    const first = {
      id: 'mongo-1',
      orderBaseId: 'SO-1784219169682',
      number: '',
      supplierName: 'Supplier A',
    };
    const second = {
      id: 'mongo-2',
      orderBaseId: 'SO-1784271326271',
      number: '',
      supplierName: 'Supplier B',
    };
    const supplierOrders = [first, second] as any[];

    const queueSecond: Pick<
      SupplierOrderPaymentQueueItem,
      'id' | 'orderBaseId' | 'number'
    > = {
      id: 'mongo-2',
      orderBaseId: 'SO-1784271326271',
      number: '',
    };

    expect(findSupplierOrderForQueueItem(queueSecond, supplierOrders)?.id).toBe(
      'mongo-2',
    );
    expect(
      findSupplierOrderForQueueItem(queueSecond, supplierOrders)?.supplierName,
    ).toBe('Supplier B');

    // id wins even when orderBaseId / number would point elsewhere
    expect(
      findSupplierOrderForQueueItem(
        {
          id: 'mongo-2',
          orderBaseId: 'SO-1784219169682',
          number: 'CUSTOM-A',
        },
        [
          {
            id: 'mongo-1',
            orderBaseId: 'SO-1784219169682',
            number: 'CUSTOM-A',
            supplierName: 'Supplier A',
          },
          {
            id: 'mongo-2',
            orderBaseId: 'SO-1784271326271',
            number: 'CUSTOM-B',
            supplierName: 'Supplier B',
          },
        ] as any[],
      )?.id,
    ).toBe('mongo-2');

    // non-empty custom number is valid fallback when id / base miss
    expect(
      findSupplierOrderForQueueItem(
        { id: 'missing-id', orderBaseId: '', number: 'INV-77' },
        [
          { id: 'other', orderBaseId: 'SO-1', number: '' },
          { id: 'target', orderBaseId: 'SO-2', number: 'INV-77' },
        ] as any[],
      )?.id,
    ).toBe('target');

    // empty number never steals the first empty-number order
    expect(
      findSupplierOrderForQueueItem(
        { id: 'missing', orderBaseId: '', number: '' },
        supplierOrders,
      ),
    ).toBeUndefined();

    expect(
      findSupplierOrderForQueueItem(
        {
          id: 'missing',
          orderBaseId: 'SO-1784271326271',
          number: '',
        },
        supplierOrders,
      )?.id,
    ).toBe('mongo-2');
  });
});

describe('accounting tab storage', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('accepts information and reports tabs', () => {
    expect(isAccountingTab('information')).toBe(true);
    expect(isAccountingTab('reports')).toBe(true);
    expect(isAccountingTab('unknown')).toBe(false);
  });

  it('migrates a stored reports tab to information once', () => {
    window.localStorage.setItem(accountingTabStorageKey, 'reports');
    expect(getStoredAccountingTab()).toBe('information');
    expect(window.localStorage.getItem(accountingTabStorageKey)).toBe('information');
    expect(window.localStorage.getItem(accountingTabInformationMigrationKey)).toBe('1');

    window.localStorage.setItem(accountingTabStorageKey, 'reports');
    expect(getStoredAccountingTab()).toBe('reports');
  });

  it('runs storage migration even when the URL already selected a tab', () => {
    window.localStorage.setItem(accountingTabStorageKey, 'reports');
    migrateLegacyAccountingTabStorage();
    expect(window.localStorage.getItem(accountingTabStorageKey)).toBe('information');
    migrateLegacyAccountingTabStorage();
    window.localStorage.setItem(accountingTabStorageKey, 'reports');
    migrateLegacyAccountingTabStorage();
    expect(window.localStorage.getItem(accountingTabStorageKey)).toBe('reports');
  });
});
