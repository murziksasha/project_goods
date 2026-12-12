import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Product } from '../product/model';
import * as financeService from '../finance/service';
import { Sale } from './model';
import {
  returnSale,
  returnSaleLineItem,
  returnSaleLineItemBySerials,
  returnSaleLineItemToStock,
} from './service';
import { leanResult, withFormatSaleFields, flattenSaleUpdate } from './test-helpers';

const T1 = new Date('2026-05-31T09:00:00.000Z');
const T2 = new Date('2026-05-31T10:00:00.000Z');

const lineItem = {
  id: 'li-1',
  kind: 'product',
  productId: '507f1f77bcf86cd799439012',
  name: 'Wireless Mouse',
  price: 350,
  quantity: 1,
  warrantyPeriod: 0,
  serialNumbers: ['S000001'],
};

const buildSale = (kind: 'repair' | 'sale') =>
  withFormatSaleFields({
    _id: '507f1f77bcf86cd799439012',
    id: '507f1f77bcf86cd799439012',
    kind,
    status: 'issued',
    paidAmount: 0,
    quantity: 1,
    salePrice: 350,
    product: null,
    productSnapshot: { name: 'Item', serialNumber: '', article: 'SALE' },
    lineItems: [lineItem],
    discount: { mode: 'amount', value: 0 },
    timeline: [],
  });

let currentSale: any;

const installSpies = () => {
  vi.spyOn(mongoose, 'isValidObjectId').mockImplementation(
    (value: unknown) =>
      typeof value === 'string' && /^[a-f\d]{24}$/i.test(value),
  );
  Object.defineProperty(mongoose.connection, 'readyState', {
    configurable: true,
    get: () => 0,
  });

  vi.spyOn(Sale, 'findById').mockImplementation(
    () => leanResult(currentSale) as never,
  );
  vi.spyOn(Sale, 'findOneAndUpdate').mockImplementation(
    (_filter: unknown, rawUpdate: any) => {
      const update: any = flattenSaleUpdate(rawUpdate, currentSale);
      return leanResult(
        withFormatSaleFields({
          ...currentSale,
          ...update,
          lineItems: update.lineItems ?? currentSale.lineItems,
        }),
      ) as never;
    },
  );
  vi.spyOn(Product, 'findByIdAndUpdate').mockReturnValue(
    leanResult({
      _id: lineItem.productId,
      purchasePlace: 'Service center',
    }) as never,
  );
  vi.spyOn(financeService, 'createFinanceTransaction').mockResolvedValue({
    id: '507f1f77bcf86cd799439088',
    toCashbox: { name: 'Основная' },
    fromCashbox: { name: 'Основная' },
  } as never);
  vi.spyOn(financeService, 'rollbackFinanceTransaction').mockResolvedValue(
    undefined as never,
  );
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  currentSale = buildSale('sale');
  installSpies();
});

describe('returnSaleLineItemToStock', () => {
  it('allows returning product line item to stock for repair orders', async () => {
    currentSale = buildSale('repair');

    await returnSaleLineItemToStock('507f1f77bcf86cd799439011', {
      lineItemId: lineItem.id,
      warehouse: 'Service center',
      author: 'QA',
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(Product.findByIdAndUpdate).toHaveBeenCalledWith(
      lineItem.productId,
      {
        $inc: { quantity: lineItem.quantity },
        $set: { purchasePlace: 'Service center' },
      },
      { returnDocument: 'before' },
    );
    expect(Sale.findOneAndUpdate).toHaveBeenCalled();
  });

  it('keeps return-to-stock flow working for sale orders', async () => {
    currentSale = buildSale('sale');

    await returnSaleLineItemToStock('507f1f77bcf86cd799439011', {
      lineItemId: lineItem.id,
      warehouse: 'Service center',
      author: 'QA',
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(Sale.findOneAndUpdate).toHaveBeenCalled();
  });

  it('rejects stale expectedUpdatedAt with 409 before touching stock', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      updatedAt: T2,
    });

    await expect(
      returnSaleLineItemToStock('507f1f77bcf86cd799439012', {
        lineItemId: lineItem.id,
        warehouse: 'Service center',
        author: 'QA',
        expectedUpdatedAt: T1.toISOString(),
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: 'Sale was modified by another user. Reload and try again.',
    });

    expect(Product.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(Sale.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('atomically sets returned status, issuedBy, returnEvents, and timeline when last product is returned on an unpaid issued sale', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      status: 'issued',
      paidAmount: 0,
      updatedAt: T2,
    });
    const actor = {
      _id: '507f1f77bcf86cd799439077',
      name: 'QA Manager',
      role: 'manager',
      permissions: [],
      allowedCashboxIds: ['507f1f77bcf86cd799439099'],
    };

    const result = await returnSaleLineItemToStock(
      '507f1f77bcf86cd799439012',
      {
        lineItemId: lineItem.id,
        warehouse: 'Service center',
        author: 'QA Manager',
        expectedUpdatedAt: T2.toISOString(),
      },
      actor as never,
    );

    expect(result.status).toBe('returned');
    expect(result.issuedBy).toEqual({
      id: '507f1f77bcf86cd799439077',
      name: 'QA Manager',
      role: 'manager',
    });
    const updateCall = vi.mocked(Sale.findOneAndUpdate).mock.calls[0];
    const rawUpdate = updateCall?.[1] as {
      $set?: Record<string, unknown>;
      $push?: Record<string, { $each?: Array<Record<string, unknown>> }>;
    };
    expect(rawUpdate.$set).toMatchObject({
      status: 'returned',
      issuedBy: '507f1f77bcf86cd799439077',
      issuedBySnapshot: { name: 'QA Manager', role: 'manager' },
      lineItems: [],
      statusTransitions: [
        expect.objectContaining({
          fromStatus: 'issued',
          toStatus: 'returned',
          changedById: '507f1f77bcf86cd799439077',
          changedByName: 'QA Manager',
        }),
      ],
    });
    expect(rawUpdate.$push?.returnEvents?.$each).toHaveLength(1);
    expect(rawUpdate.$push?.timeline?.$each?.[0]?.message).toContain(
      'Returned "Wireless Mouse" to Service center (stock only)',
    );
    expect(rawUpdate.$push?.timeline?.$each?.[0]?.message).toContain(
      'returned',
    );
  });
});

describe('returnSale', () => {
  it('accepts full refund when paidAmount exceeds productTotal due to services', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      paidAmount: 5000,
      lineItems: [
        lineItem, // price 350
        {
          id: 'li-service',
          kind: 'service',
          name: 'Consultation',
          price: 4650,
          quantity: 1,
        },
      ],
    });

    const result = await returnSale('507f1f77bcf86cd799439012', {
      cashboxId: '507f1f77bcf86cd799439099',
      refundAmount: '5000',
      warehouse: 'Service center',
      author: 'Tester',
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(result.status).toBe('returned');
    expect(result.paidAmount).toBe(0);
    expect(financeService.createFinanceTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        note: 'Full return for sale r000001',
      }),
    );
    expect(Product.findByIdAndUpdate).toHaveBeenCalledWith(
      lineItem.productId,
      {
        $inc: { quantity: lineItem.quantity },
        $set: { purchasePlace: 'Service center' },
      },
      { returnDocument: 'before' },
    );
  });

  it('accepts goods-only refund when paidAmount exceeds productTotal due to services', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      paidAmount: 5000,
      lineItems: [
        lineItem, // price 350
        {
          id: 'li-service',
          kind: 'service',
          name: 'Consultation',
          price: 4650,
          quantity: 1,
        },
      ],
    });

    const result = await returnSale('507f1f77bcf86cd799439012', {
      cashboxId: '507f1f77bcf86cd799439099',
      refundAmount: '350',
      warehouse: 'Service center',
      author: 'Tester',
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(result.status).toBe('returned');
    expect(result.paidAmount).toBe(4650);
    expect(financeService.createFinanceTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        note: 'Return for sale r000001',
      }),
    );
    expect(Product.findByIdAndUpdate).toHaveBeenCalledWith(
      lineItem.productId,
      {
        $inc: { quantity: lineItem.quantity },
        $set: { purchasePlace: 'Service center' },
      },
      { returnDocument: 'before' },
    );
  });

  it('uses Full return note when returning an order with only goods', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      paidAmount: 350,
      lineItems: [lineItem],
    });

    const result = await returnSale('507f1f77bcf86cd799439012', {
      cashboxId: '507f1f77bcf86cd799439099',
      refundAmount: '350',
      warehouse: 'Service center',
      author: 'Tester',
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(result.status).toBe('returned');
    expect(result.paidAmount).toBe(0);
    expect(financeService.createFinanceTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        note: 'Full return for sale r000001',
      }),
    );
  });

  it('accepts arbitrary refund strictly between goods-only and paidAmount', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      paidAmount: 5000,
      lineItems: [
        lineItem, // price 350
        {
          id: 'li-service',
          kind: 'service',
          name: 'Consultation',
          price: 4650,
          quantity: 1,
        },
      ],
      updatedAt: T2,
    });

    const result = await returnSale('507f1f77bcf86cd799439012', {
      cashboxId: '507f1f77bcf86cd799439099',
      refundAmount: '4300',
      warehouse: 'Service center',
      author: 'Tester',
      expectedUpdatedAt: T2.toISOString(),
    });

    expect(result.status).toBe('returned');
    expect(result.paidAmount).toBe(700);
    expect(result.lineItems).toHaveLength(1);
    expect(result.lineItems[0]?.kind).toBe('service');
    expect(financeService.createFinanceTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        note: 'Return for sale r000001',
        amount: '4300',
      }),
    );
    expect(financeService.rollbackFinanceTransaction).not.toHaveBeenCalled();
  });

  it('accepts arbitrary partial refund when returning a sale with only goods', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      paidAmount: 350,
      lineItems: [lineItem],
      updatedAt: T2,
    });

    const result = await returnSale('507f1f77bcf86cd799439012', {
      cashboxId: '507f1f77bcf86cd799439099',
      refundAmount: '200',
      warehouse: 'Service center',
      author: 'Tester',
      expectedUpdatedAt: T2.toISOString(),
    });

    expect(result.status).toBe('returned');
    expect(result.paidAmount).toBe(150);
    expect(financeService.createFinanceTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        note: 'Return for sale r000001',
        amount: '200',
      }),
    );
  });

  it('rejects refund amount exceeding paidAmount', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      paidAmount: 5000,
      lineItems: [lineItem],
      updatedAt: T2,
    });

    await expect(
      returnSale('507f1f77bcf86cd799439012', {
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '6000',
        warehouse: 'Service center',
        author: 'Tester',
        expectedUpdatedAt: T2.toISOString(),
      }),
    ).rejects.toThrow('Refund amount is not valid for this return.');
  });

  it('rejects stale expectedUpdatedAt with 409 before touching stock or cashbox', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      paidAmount: 350,
      lineItems: [lineItem],
      updatedAt: T2,
    });

    await expect(
      returnSale('507f1f77bcf86cd799439012', {
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '350',
        warehouse: 'Service center',
        author: 'Tester',
        expectedUpdatedAt: T1.toISOString(),
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: 'Sale was modified by another user. Reload and try again.',
    });

    expect(Product.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(financeService.createFinanceTransaction).not.toHaveBeenCalled();
    expect(Sale.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('records issuedBy and creates a single cashbox refund when expectedUpdatedAt matches', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      paidAmount: 350,
      lineItems: [lineItem],
      updatedAt: T2,
    });
    const actor = {
      _id: '507f1f77bcf86cd799439077',
      name: 'Cashier',
      role: 'owner',
      allowedCashboxIds: [],
    };

    const result = await returnSale(
      '507f1f77bcf86cd799439012',
      {
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '350',
        warehouse: 'Service center',
        author: 'Cashier',
        expectedUpdatedAt: T2.toISOString(),
      },
      actor as never,
    );

    expect(result.status).toBe('returned');
    expect(result.issuedBy).toEqual({
      id: '507f1f77bcf86cd799439077',
      name: 'Cashier',
      role: 'owner',
    });
    const updateCall = vi.mocked(Sale.findOneAndUpdate).mock.calls[0];
    const rawUpdate = updateCall?.[1] as { $set?: Record<string, unknown> };
    expect(rawUpdate.$set).toMatchObject({
      status: 'returned',
      issuedBy: '507f1f77bcf86cd799439077',
      issuedBySnapshot: { name: 'Cashier', role: 'owner' },
    });
    expect(financeService.createFinanceTransaction).toHaveBeenCalledTimes(1);
  });
});

describe('returnSaleLineItem & returnSaleLineItemBySerials version check', () => {
  it('returnSaleLineItem rejects stale expectedUpdatedAt with 409 before touching stock or cashbox', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      paidAmount: 350,
      lineItems: [lineItem],
      updatedAt: T2,
    });

    await expect(
      returnSaleLineItem('507f1f77bcf86cd799439012', {
        lineItemId: lineItem.id,
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '350',
        warehouse: 'Service center',
        author: 'Tester',
        expectedUpdatedAt: T1.toISOString(),
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: 'Sale was modified by another user. Reload and try again.',
    });

    expect(Product.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(financeService.createFinanceTransaction).not.toHaveBeenCalled();
    expect(Sale.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('returnSaleLineItemBySerials rejects stale expectedUpdatedAt with 409 before touching stock or cashbox', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      paidAmount: 350,
      lineItems: [lineItem],
      updatedAt: T2,
    });

    await expect(
      returnSaleLineItemBySerials('507f1f77bcf86cd799439012', {
        lineItemId: lineItem.id,
        serialNumbers: ['S000001'],
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '350',
        warehouse: 'Service center',
        author: 'Tester',
        expectedUpdatedAt: T1.toISOString(),
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: 'Sale was modified by another user. Reload and try again.',
    });

    expect(Product.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(financeService.createFinanceTransaction).not.toHaveBeenCalled();
    expect(Sale.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects missing expectedUpdatedAt with 400 across all return handlers before touching stock or cashbox', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      paidAmount: 350,
      lineItems: [lineItem],
      updatedAt: T2,
    });

    await expect(
      returnSaleLineItem('507f1f77bcf86cd799439012', {
        lineItemId: lineItem.id,
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '350',
        warehouse: 'Service center',
        author: 'Tester',
      }),
    ).rejects.toMatchObject({ statusCode: 400, message: 'expectedUpdatedAt is required.' });

    await expect(
      returnSaleLineItemBySerials('507f1f77bcf86cd799439012', {
        lineItemId: lineItem.id,
        serialNumbers: ['S000001'],
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '350',
        warehouse: 'Service center',
        author: 'Tester',
      }),
    ).rejects.toMatchObject({ statusCode: 400, message: 'expectedUpdatedAt is required.' });

    await expect(
      returnSaleLineItemToStock('507f1f77bcf86cd799439012', {
        lineItemId: lineItem.id,
        warehouse: 'Service center',
        author: 'Tester',
      }),
    ).rejects.toMatchObject({ statusCode: 400, message: 'expectedUpdatedAt is required.' });

    await expect(
      returnSale('507f1f77bcf86cd799439012', {
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '350',
        warehouse: 'Service center',
        author: 'Tester',
      }),
    ).rejects.toMatchObject({ statusCode: 400, message: 'expectedUpdatedAt is required.' });

    expect(Product.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(financeService.createFinanceTransaction).not.toHaveBeenCalled();
  });

  it('supports arbitrary serial return capped by discounted selection share and paidAmount', async () => {
    const twoSerialItem = {
      ...lineItem,
      price: 500,
      quantity: 2,
      serialNumbers: ['S000001', 'S000002'],
    };
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      status: 'issued',
      paidAmount: 800,
      lineItems: [twoSerialItem],
      discount: { mode: 'percent', value: 20 },
      updatedAt: T2,
    });

    // Discounted total = 800; 1/2 selection cap = 400; 250 is allowed
    const result = await returnSaleLineItemBySerials(
      '507f1f77bcf86cd799439012',
      {
        lineItemId: twoSerialItem.id,
        serialNumbers: ['S000001'],
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '250',
        warehouse: 'Service center',
        author: 'Cashier',
        expectedUpdatedAt: T2.toISOString(),
      },
    );

    expect(result.status).toBe('issued');
    expect(result.paidAmount).toBe(550);
    expect(result.lineItems[0]?.quantity).toBe(1);
    expect(result.lineItems[0]?.serialNumbers).toEqual(['S000002']);
    expect(financeService.createFinanceTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: '250',
        note: 'Serial return for sale r000001: Wireless Mouse',
      }),
    );
    expect(financeService.rollbackFinanceTransaction).not.toHaveBeenCalled();
  });

  it('rejects serial return exceeding discounted selection share or paidAmount before warehouse/cashbox', async () => {
    const twoSerialItem = {
      ...lineItem,
      price: 500,
      quantity: 2,
      serialNumbers: ['S000001', 'S000002'],
    };
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      status: 'issued',
      paidAmount: 800,
      lineItems: [twoSerialItem],
      discount: { mode: 'percent', value: 20 },
      updatedAt: T2,
    });

    // 1/2 discounted share = 400 -> 450 must fail
    await expect(
      returnSaleLineItemBySerials('507f1f77bcf86cd799439012', {
        lineItemId: twoSerialItem.id,
        serialNumbers: ['S000001'],
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '450',
        warehouse: 'Service center',
        author: 'Cashier',
        expectedUpdatedAt: T2.toISOString(),
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: 'Refund amount cannot exceed selected serials total or paid amount.',
    });

    // Capped further by paidAmount=300
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      status: 'issued',
      paidAmount: 300,
      lineItems: [twoSerialItem],
      discount: { mode: 'percent', value: 20 },
      updatedAt: T2,
    });
    await expect(
      returnSaleLineItemBySerials('507f1f77bcf86cd799439012', {
        lineItemId: twoSerialItem.id,
        serialNumbers: ['S000001'],
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '350',
        warehouse: 'Service center',
        author: 'Cashier',
        expectedUpdatedAt: T2.toISOString(),
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: 'Refund amount cannot exceed selected serials total or paid amount.',
    });

    expect(Product.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(financeService.createFinanceTransaction).not.toHaveBeenCalled();
  });

  it('auto-marks issued sale returned with transitions and issuedBy when last serial item brings paidAmount to 0', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      status: 'issued',
      paidAmount: 350,
      lineItems: [lineItem],
      updatedAt: T2,
    });
    const actor = {
      _id: '507f1f77bcf86cd799439077',
      name: 'QA Manager',
      role: 'manager',
      permissions: [],
      allowedCashboxIds: ['507f1f77bcf86cd799439099'],
    };

    const result = await returnSaleLineItemBySerials(
      '507f1f77bcf86cd799439012',
      {
        lineItemId: lineItem.id,
        serialNumbers: ['S000001'],
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '350',
        warehouse: 'Service center',
        author: 'QA Manager',
        expectedUpdatedAt: T2.toISOString(),
      },
      actor as never,
    );

    expect(result.status).toBe('returned');
    expect(result.paidAmount).toBe(0);
    expect(result.issuedBy).toEqual({
      id: '507f1f77bcf86cd799439077',
      name: 'QA Manager',
      role: 'manager',
    });
    const updateCall = vi.mocked(Sale.findOneAndUpdate).mock.calls[0];
    const rawUpdate = updateCall?.[1] as {
      $set?: Record<string, unknown>;
      $push?: Record<string, { $each?: Array<Record<string, unknown>> }>;
    };
    expect(rawUpdate.$set).toMatchObject({
      status: 'returned',
      issuedBy: '507f1f77bcf86cd799439077',
      issuedBySnapshot: { name: 'QA Manager', role: 'manager' },
      lineItems: [],
      statusTransitions: [
        expect.objectContaining({
          fromStatus: 'issued',
          toStatus: 'returned',
          changedById: '507f1f77bcf86cd799439077',
        }),
      ],
    });
    expect(rawUpdate.$push?.timeline?.$each?.[0]?.message).toContain(
      'status changed to "returned"',
    );
  });

  it('rolls back finance transaction and stock when returnSaleLineItemBySerials or returnSale fails on Sale write', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      status: 'issued',
      paidAmount: 350,
      lineItems: [lineItem],
      updatedAt: T2,
    });
    vi.spyOn(Sale, 'findOneAndUpdate').mockReturnValue(leanResult(null) as never);
    vi.spyOn(Sale, 'exists').mockResolvedValue({
      _id: '507f1f77bcf86cd799439012',
    } as never);

    await expect(
      returnSaleLineItemBySerials('507f1f77bcf86cd799439012', {
        lineItemId: lineItem.id,
        serialNumbers: ['S000001'],
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '350',
        warehouse: 'Service center',
        author: 'Tester',
        expectedUpdatedAt: T2.toISOString(),
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    expect(financeService.rollbackFinanceTransaction).toHaveBeenCalledTimes(1);
    expect(financeService.rollbackFinanceTransaction).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439088',
    );
    expect(Product.findByIdAndUpdate).toHaveBeenCalledWith(
      lineItem.productId,
      {
        $inc: { quantity: -1 },
        $set: { purchasePlace: 'Service center' },
      },
    );

    vi.clearAllMocks();
    installSpies();
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      status: 'issued',
      paidAmount: 350,
      lineItems: [lineItem],
      updatedAt: T2,
    });
    vi.spyOn(Sale, 'findOneAndUpdate').mockReturnValue({
      lean: vi.fn().mockRejectedValue(new Error('Sale write aborted')),
    } as never);

    await expect(
      returnSale('507f1f77bcf86cd799439012', {
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '200',
        warehouse: 'Service center',
        author: 'Tester',
        expectedUpdatedAt: T2.toISOString(),
      }),
    ).rejects.toThrow('Sale write aborted');

    expect(financeService.rollbackFinanceTransaction).toHaveBeenCalledTimes(1);
    expect(financeService.rollbackFinanceTransaction).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439088',
    );
    expect(Product.findByIdAndUpdate).toHaveBeenCalledWith(
      lineItem.productId,
      {
        $inc: { quantity: -1 },
        $set: { purchasePlace: 'Service center' },
      },
    );
  });

  it('caps returnSaleLineItem by the discounted share of the whole line', async () => {
    const mouse = {
      ...lineItem,
      id: 'li-mouse',
      name: 'Mouse',
      price: 1000,
      quantity: 1,
    };
    const service = {
      id: 'li-service',
      kind: 'service',
      name: 'Setup',
      price: 500,
      quantity: 1,
      warrantyPeriod: 0,
    };
    const discountedSale = withFormatSaleFields({
      ...buildSale('sale'),
      status: 'issued',
      paidAmount: 1350,
      lineItems: [mouse, service],
      discount: { mode: 'percent', value: 10 },
      updatedAt: T2,
    });
    currentSale = discountedSale;

    await expect(
      returnSaleLineItem('507f1f77bcf86cd799439012', {
        lineItemId: mouse.id,
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '1000',
        warehouse: 'Service center',
        author: 'Tester',
        expectedUpdatedAt: T2.toISOString(),
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message:
        'Refund amount cannot exceed the line refundable share or paid amount.',
    });
    expect(Product.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(financeService.createFinanceTransaction).not.toHaveBeenCalled();

    const result = await returnSaleLineItem('507f1f77bcf86cd799439012', {
      lineItemId: mouse.id,
      cashboxId: '507f1f77bcf86cd799439099',
      refundAmount: '900',
      warehouse: 'Service center',
      author: 'Tester',
      expectedUpdatedAt: T2.toISOString(),
    });

    expect(result.paidAmount).toBe(450);
    expect(result.lineItems).toEqual([
      expect.objectContaining({ id: 'li-service', kind: 'service' }),
    ]);
    expect(financeService.createFinanceTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ amount: '900' }),
    );
  });

  it('still accepts the sticker price on returnSaleLineItem when the sale has no discount', async () => {
    const mouse = {
      ...lineItem,
      id: 'li-mouse',
      name: 'Mouse',
      price: 1000,
      quantity: 1,
    };
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      status: 'issued',
      paidAmount: 1000,
      lineItems: [
        mouse,
        {
          id: 'li-service',
          kind: 'service',
          name: 'Setup',
          price: 500,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
      discount: { mode: 'amount', value: 0 },
      updatedAt: T2,
    });

    const result = await returnSaleLineItem('507f1f77bcf86cd799439012', {
      lineItemId: mouse.id,
      cashboxId: '507f1f77bcf86cd799439099',
      refundAmount: '1000',
      warehouse: 'Service center',
      author: 'Tester',
      expectedUpdatedAt: T2.toISOString(),
    });

    expect(result.paidAmount).toBe(0);
    expect(financeService.createFinanceTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ amount: '1000' }),
    );
  });

  it('logs the transaction id when returnSaleLineItem finance rollback fails and still reverts stock', async () => {
    currentSale = withFormatSaleFields({
      ...buildSale('sale'),
      status: 'issued',
      paidAmount: 350,
      lineItems: [lineItem],
      updatedAt: T2,
    });
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Sale, 'findOneAndUpdate').mockReturnValue({
      lean: vi.fn().mockRejectedValue(new Error('Mongo write failed')),
    } as never);
    vi.spyOn(financeService, 'rollbackFinanceTransaction').mockRejectedValue(
      new Error('Rollback failed'),
    );

    await expect(
      returnSaleLineItem('507f1f77bcf86cd799439012', {
        lineItemId: lineItem.id,
        cashboxId: '507f1f77bcf86cd799439099',
        refundAmount: '350',
        warehouse: 'Service center',
        author: 'Tester',
        expectedUpdatedAt: T2.toISOString(),
      }),
    ).rejects.toThrow('Mongo write failed');

    expect(financeService.rollbackFinanceTransaction).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439088',
    );
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(String(errorLog.mock.calls[0]?.[0])).toContain(
      '507f1f77bcf86cd799439088',
    );
    expect(String(errorLog.mock.calls[0]?.[0])).toContain(
      'Cashbox movement remains',
    );
    expect(String(errorLog.mock.calls[0]?.[1])).toContain('Rollback failed');
    expect(Product.findByIdAndUpdate).toHaveBeenCalledWith(
      lineItem.productId,
      {
        $inc: { quantity: -1 },
        $set: { purchasePlace: 'Service center' },
      },
    );
    errorLog.mockRestore();
  });
});