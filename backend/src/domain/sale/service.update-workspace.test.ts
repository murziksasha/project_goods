import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CatalogProduct } from '../catalog-product/model';
import * as catalogProductService from '../catalog-product/service';
import * as serviceCatalogService from '../service-catalog/service';
import { Employee } from '../employee/model';
import { Product } from '../product/model';
import * as parsers from '../../shared/lib/parsers';
import { Sale } from './model';
import { updateSaleWorkspace } from './service';
import { leanResult, leanSelectResult, withFormatSaleFields, flattenSaleUpdate } from './test-helpers';

const saleId = '507f1f77bcf86cd799439012';

const buildExistingSale = (kind: 'repair' | 'sale') =>
  withFormatSaleFields({
    _id: saleId,
    kind,
    status: 'new',
    paidAmount: 0,
    salePrice: 0,
    quantity: 1,
    product: '507f1f77bcf86cd799439011',
    productSnapshot: {
      article: 'ART-1',
      name: 'System Block',
      serialNumber: '',
    },
    timeline: [],
    paymentHistory: [],
    lineItems: [],
    discount: { mode: 'amount', value: 0 },
    master: null,
    issuedBy: null,
    masterSnapshot: null,
    issuedBySnapshot: null,
    createdAt: new Date('2026-05-23T10:00:00.000Z'),
    updatedAt: new Date('2026-05-23T10:00:00.000Z'),
  });

const lineItem = {
  id: 'li-1',
  kind: 'product',
  productId: '507f1f77bcf86cd799439012',
  name: 'Wireless Mouse',
  price: 150,
  quantity: 1,
  warrantyPeriod: 0,
  serialNumbers: [],
};
const secondLineItem = {
  id: 'li-2',
  kind: 'product',
  productId: '507f1f77bcf86cd799439013',
  name: 'Keyboard',
  price: 220,
  quantity: 1,
  warrantyPeriod: 0,
  serialNumbers: [],
};
const serializedLineItem = {
  id: 'li-serial',
  kind: 'product',
  productId: '507f1f77bcf86cd799439014',
  name: 'Cable Trigger',
  price: 500,
  quantity: 1,
  warrantyPeriod: 0,
  serialNumbers: ['S000020'],
};

let currentSale: any;
let productFindByIdResult: any;
const updateCalls: any[] = [];

const installSpies = () => {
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
  vi.spyOn(Sale, 'findById').mockImplementation(
    () => leanResult(currentSale) as never,
  );
  vi.spyOn(Sale, 'findOneAndUpdate').mockImplementation(
    (_filter: unknown, rawUpdate: any) => {
      const update: any = flattenSaleUpdate(rawUpdate, currentSale);
      updateCalls.push(update);
      return leanResult(
        withFormatSaleFields({ ...currentSale, ...update }),
      ) as never;
    },
  );

  vi.spyOn(Product, 'findById').mockImplementation(
    () => leanResult(productFindByIdResult) as never,
  );
  vi.spyOn(Product, 'findByIdAndUpdate').mockReturnValue(
    leanResult({
      _id: '507f1f77bcf86cd799439012',
      quantity: 9,
      reservedQuantity: 0,
    }) as never,
  );
  vi.spyOn(Employee, 'findById').mockReturnValue(leanResult(null) as never);
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  currentSale = buildExistingSale('repair');
  productFindByIdResult = {
    _id: '507f1f77bcf86cd799439012',
    quantity: 10,
    reservedQuantity: 0,
  };
  updateCalls.length = 0;
  installSpies();
});

describe('updateSaleWorkspace line items', () => {
  it('keeps product line item name for repair orders', async () => {
    currentSale = buildExistingSale('repair');
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'repair',
      status: 'new',
      paidAmount: 0,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [lineItem],
      masterId: '',
      issuedById: '',
    } as never);

    await updateSaleWorkspace(currentSale._id, {
      kind: 'repair',
      status: 'new',
      lineItems: [lineItem],
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(updateCalls[0].lineItems[0].name).toBe('Wireless Mouse');
  });

  it('keeps product line item name for sale orders', async () => {
    currentSale = buildExistingSale('sale');
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'sale',
      status: 'new',
      paidAmount: 0,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [lineItem],
      masterId: '',
      issuedById: '',
    } as never);

    await updateSaleWorkspace(currentSale._id, {
      kind: 'sale',
      status: 'new',
      lineItems: [lineItem],
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(updateCalls[0].lineItems[0].name).toBe('Wireless Mouse');
  });

  it('reopens paid sale to new when adding products that leave unpaid balance', async () => {
    const serviceOnlyLine = {
      id: 'li-svc',
      kind: 'service',
      name: 'Diagnostics',
      price: 100,
      quantity: 1,
      warrantyPeriod: 0,
      serialNumbers: [],
    };
    currentSale = withFormatSaleFields({
      ...buildExistingSale('sale'),
      status: 'paid',
      paidAmount: 100,
      lineItems: [serviceOnlyLine],
    });
    const nextItems = [serviceOnlyLine, lineItem];
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'sale',
      status: 'paid',
      paidAmount: 100,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: nextItems,
      masterId: '',
      issuedById: '',
    } as never);

    await updateSaleWorkspace(currentSale._id, {
      kind: 'sale',
      status: 'paid',
      paidAmount: 100,
      lineItems: nextItems,
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(updateCalls[0].status).toBe('new');
    expect(updateCalls[0].lineItems).toHaveLength(2);
    expect(updateCalls[0].lineItems[1].name).toBe('Wireless Mouse');
  });

  it('rejects issued sale workspace update with unpaid product balance', async () => {
    currentSale = withFormatSaleFields({
      ...buildExistingSale('sale'),
      status: 'issued',
      paidAmount: 100,
      lineItems: [],
    });
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'sale',
      status: 'issued',
      paidAmount: 100,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [lineItem],
      masterId: '',
      issuedById: '',
    } as never);

    await expect(
      updateSaleWorkspace(currentSale._id, {
        kind: 'sale',
        status: 'issued',
        paidAmount: 100,
        lineItems: [lineItem],
        expectedUpdatedAt: currentSale.updatedAt.toISOString(),
      }),
    ).rejects.toThrow('Product shipped but payment has not been received.');
  });

  it('keeps names for multiple product line items', async () => {
    currentSale = buildExistingSale('repair');
    const nextItems = [lineItem, secondLineItem];
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'repair',
      status: 'new',
      paidAmount: 0,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: nextItems,
      masterId: '',
      issuedById: '',
    } as never);

    await updateSaleWorkspace(currentSale._id, {
      kind: 'repair',
      status: 'new',
      lineItems: nextItems,
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(updateCalls[0].lineItems).toHaveLength(2);
    expect(updateCalls[0].lineItems[0].name).toBe('Wireless Mouse');
    expect(updateCalls[0].lineItems[1].name).toBe('Keyboard');
  });

  it('rejects serialized line items with quantity greater than 1', async () => {
    currentSale = buildExistingSale('sale');
    const invalidItem = { ...serializedLineItem, quantity: 2 };
    productFindByIdResult = {
      _id: serializedLineItem.productId,
      quantity: 1,
      reservedQuantity: 0,
      serialNumber: 'S000020',
    };
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'sale',
      status: 'new',
      paidAmount: 0,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [invalidItem],
      masterId: '',
      issuedById: '',
    } as never);

    await expect(
      updateSaleWorkspace(currentSale._id, {
        kind: 'sale',
        status: 'new',
        lineItems: [invalidItem],
        expectedUpdatedAt: currentSale.updatedAt.toISOString(),
      }),
    ).rejects.toThrow(
      'Serialized product line items must contain exactly one serial number and quantity 1.',
    );
  });

  it('rejects serialized line items linked to a different stock product', async () => {
    currentSale = buildExistingSale('sale');
    productFindByIdResult = {
      _id: serializedLineItem.productId,
      quantity: 1,
      reservedQuantity: 0,
      serialNumber: 'S000021',
    };
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'sale',
      status: 'new',
      paidAmount: 0,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [serializedLineItem],
      masterId: '',
      issuedById: '',
    } as never);

    await expect(
      updateSaleWorkspace(currentSale._id, {
        kind: 'sale',
        status: 'new',
        lineItems: [serializedLineItem],
        expectedUpdatedAt: currentSale.updatedAt.toISOString(),
      }),
    ).rejects.toThrow(
      'Serialized product line item must reference the matching stock product.',
    );
  });

  it('rejects quantity greater than 1 for a serialized stock product without a bound serial', async () => {
    currentSale = buildExistingSale('sale');
    const invalidItem = {
      ...serializedLineItem,
      quantity: 2,
      serialNumbers: [],
    };
    productFindByIdResult = {
      _id: serializedLineItem.productId,
      quantity: 2,
      reservedQuantity: 0,
      serialNumber: 'S000020',
    };
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'sale',
      status: 'new',
      paidAmount: 0,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [invalidItem],
      masterId: '',
      issuedById: '',
    } as never);

    await expect(
      updateSaleWorkspace(currentSale._id, {
        kind: 'sale',
        status: 'new',
        lineItems: [invalidItem],
        expectedUpdatedAt: currentSale.updatedAt.toISOString(),
      }),
    ).rejects.toThrow(
      'Serialized stock products cannot be sold with quantity greater than 1.',
    );
  });

  it('decrements stock for repair orders when status becomes issued', async () => {
    currentSale = buildExistingSale('repair');
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'repair',
      status: 'issued',
      paidAmount: 150,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [lineItem],
      masterId: '',
      issuedById: '',
    } as never);

    await updateSaleWorkspace(currentSale._id, {
      kind: 'repair',
      status: 'issued',
      paidAmount: 150,
      lineItems: [lineItem],
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(Product.findByIdAndUpdate).toHaveBeenCalledWith(
      lineItem.productId,
      { $inc: { quantity: -1 } },
      { returnDocument: 'after' },
    );
  });

  it('decrements stock for paid repair orders with bound serials when status becomes issued', async () => {
    currentSale = buildExistingSale('repair');
    productFindByIdResult = {
      _id: serializedLineItem.productId,
      quantity: 1,
      reservedQuantity: 0,
      serialNumber: 'S000020',
    };
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'repair',
      status: 'issued',
      paidAmount: 500,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [serializedLineItem],
      masterId: '',
      issuedById: '',
    } as never);

    await updateSaleWorkspace(currentSale._id, {
      kind: 'repair',
      status: 'issued',
      paidAmount: 500,
      lineItems: [serializedLineItem],
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(Product.findByIdAndUpdate).toHaveBeenCalledWith(
      serializedLineItem.productId,
      { $inc: { quantity: -1 } },
      { returnDocument: 'after' },
    );
  });

  it('rejects repair refusal status while bound serials are still attached', async () => {
    currentSale = buildExistingSale('repair');
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'repair',
      status: 'issuedWithoutRepair',
      paidAmount: 500,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [serializedLineItem],
      masterId: '',
      issuedById: '',
    } as never);

    await expect(
      updateSaleWorkspace(currentSale._id, {
        kind: 'repair',
        status: 'issuedWithoutRepair',
        paidAmount: 500,
        lineItems: [serializedLineItem],
        expectedUpdatedAt: currentSale.updatedAt.toISOString(),
      }),
    ).rejects.toThrow(
      'Refund client payment for bound products and return them to stock first.',
    );
  });

  it('does not decrement stock for repair orders in non-closing status', async () => {
    currentSale = buildExistingSale('repair');
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'repair',
      status: 'inRepair',
      paidAmount: 0,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [lineItem],
      masterId: '',
      issuedById: '',
    } as never);

    await updateSaleWorkspace(currentSale._id, {
      kind: 'repair',
      status: 'inRepair',
      lineItems: [lineItem],
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(Product.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('keeps sale stock behavior unchanged for issued status', async () => {
    currentSale = buildExistingSale('sale');
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'sale',
      status: 'issued',
      paidAmount: 150,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [lineItem],
      masterId: '',
      issuedById: '',
    } as never);

    await updateSaleWorkspace(currentSale._id, {
      kind: 'sale',
      status: 'issued',
      paidAmount: 150,
      lineItems: [lineItem],
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(Product.findByIdAndUpdate).toHaveBeenCalledWith(
      lineItem.productId,
      { $inc: { quantity: -1 } },
      { returnDocument: 'after' },
    );
  });

  it('persists updated master and master snapshot from workspace main info', async () => {
    currentSale = buildExistingSale('repair');
    const master = {
      _id: '507f1f77bcf86cd799439099',
      name: 'Vadim',
      role: 'master',
      permissions: [],
      isActive: true,
    };
    vi.spyOn(Employee, 'findById').mockReturnValue(leanResult(master) as never);
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'repair',
      status: 'new',
      paidAmount: 0,
      deviceName: 'System Block',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [],
      masterId: master._id,
      issuedById: '',
    } as never);

    await updateSaleWorkspace(currentSale._id, {
      kind: 'repair',
      status: 'new',
      masterId: master._id,
      deviceName: 'System Block',
      serialNumber: '',
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(updateCalls[0].master).toBe(master._id);
    expect(updateCalls[0].masterSnapshot).toEqual({
      name: 'Vadim',
      role: 'master',
    });
  });

  it('updates userNote without changing system note', async () => {
    currentSale = withFormatSaleFields({
      ...buildExistingSale('repair'),
      note: '(kits: charger)\nType: repair',
      userNote: '',
    });
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'repair',
      status: 'new',
      paidAmount: 0,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [],
      masterId: '',
      issuedById: '',
      note: '(kits: charger)\nType: repair',
      userNote: 'Call client before pickup',
    } as never);

    await updateSaleWorkspace(currentSale._id, {
      kind: 'repair',
      status: 'new',
      userNote: 'Call client before pickup',
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(updateCalls[0].userNote).toBe('Call client before pickup');
    expect(updateCalls[0].note).toBeUndefined();
  });

  it('allows returned status when products are returned and only services remain paid', async () => {
    const serviceItem = {
      id: 'li-srv',
      kind: 'service',
      name: 'Diagnostics',
      price: 700,
      quantity: 1,
    };
    currentSale = withFormatSaleFields({
      ...buildExistingSale('sale'),
      status: 'returned',
      paidAmount: 700,
      lineItems: [serviceItem],
    });
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'sale',
      status: 'returned',
      paidAmount: 700,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [serviceItem],
      masterId: '',
      issuedById: '',
    } as never);

    await updateSaleWorkspace(currentSale._id, {
      kind: 'sale',
      status: 'returned',
      paidAmount: 700,
      lineItems: [serviceItem],
      expectedUpdatedAt: currentSale.updatedAt.toISOString(),
    });

    expect(updateCalls).toHaveLength(1);
    // Status did not change, so it is not rewritten from the snapshot.
    expect(updateCalls[0].status).toBeUndefined();
    expect(updateCalls[0].paidAmount).toBe(700);
  });

  it('rejects returned status when product line items remain', async () => {
    currentSale = withFormatSaleFields({
      ...buildExistingSale('sale'),
      status: 'returned',
      paidAmount: 0,
      lineItems: [lineItem],
    });
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'sale',
      status: 'returned',
      paidAmount: 0,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [lineItem],
      masterId: '',
      issuedById: '',
    } as never);

    await expect(
      updateSaleWorkspace(currentSale._id, {
        kind: 'sale',
        status: 'returned',
        paidAmount: 0,
        lineItems: [lineItem],
        expectedUpdatedAt: currentSale.updatedAt.toISOString(),
      }),
    ).rejects.toThrow(
      'Sale can be marked returned only after products are returned to stock and client payment is fully refunded.',
    );
  });

  it('rejects returned status when paidAmount exceeds remaining services total', async () => {
    const serviceItem = {
      id: 'li-srv',
      kind: 'service',
      name: 'Diagnostics',
      price: 700,
      quantity: 1,
    };
    currentSale = withFormatSaleFields({
      ...buildExistingSale('sale'),
      status: 'returned',
      paidAmount: 1000,
      lineItems: [serviceItem],
    });
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'sale',
      status: 'returned',
      paidAmount: 1000,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [serviceItem],
      masterId: '',
      issuedById: '',
    } as never);

    await expect(
      updateSaleWorkspace(currentSale._id, {
        kind: 'sale',
        status: 'returned',
        paidAmount: 1000,
        lineItems: [serviceItem],
        expectedUpdatedAt: currentSale.updatedAt.toISOString(),
      }),
    ).rejects.toThrow(
      'Sale can be marked returned only after products are returned to stock and client payment is fully refunded.',
    );
  });
});

describe('updateSaleWorkspace without finance.view', () => {
  const capturedAt = new Date('2026-09-15T12:00:00.000Z');
  const capturedCostSnapshot = {
    status: 'known' as const,
    unitCost: 200,
    totalCost: 200,
    method: 'fixed' as const,
    laborCost: 200,
    directExpenses: 0,
    recordedMinutes: null,
    hourlyCost: null,
    fixedCost: 200,
    capturedAt,
    capturedById: '507f1f77bcf86cd799439070',
    capturedByName: 'Olga Finance',
  };
  const capturedAuditedCost = {
    ...capturedCostSnapshot,
    unitCost: 220,
    totalCost: 220,
  };
  const capturedCostAuditLog = [
    {
      id: 'audit-1',
      previousStatus: 'known' as const,
      previousUnitCost: 200,
      previousTotalCost: 200,
      newStatus: 'known' as const,
      newUnitCost: 220,
      newTotalCost: 220,
      method: 'fixed' as const,
      directExpenses: 0,
      recordedMinutes: null,
      hourlyCost: null,
      fixedCost: 220,
      reason: 'Price correction',
      authorId: '507f1f77bcf86cd799439070',
      authorName: 'Olga Finance',
      changedAt: capturedAt,
    },
  ];
  const costedServiceLine = {
    id: 'li-svc-costed',
    kind: 'service',
    name: 'Diagnostics',
    price: 500,
    quantity: 1,
    warrantyPeriod: 0,
    serialNumbers: [],
    costMethod: 'fixed',
    fixedCost: 200,
    costSnapshot: capturedCostSnapshot,
    auditedCost: capturedAuditedCost,
    costAuditLog: capturedCostAuditLog,
  };
  const masterWithoutFinance = {
    _id: { toString: () => '507f1f77bcf86cd799439080' },
    name: 'Даніїл Євгенович',
    role: 'master',
    permissions: [
      'orders.view',
      'orders.manage',
      'orders.chat',
      'repairs.execute',
      'sales.manage',
      'kanban.use',
      'clients.manage',
      'inventory.manage',
      'finance.transactions.deposit',
      'finance.orders.pay',
    ],
    isActive: true,
  };
  const assignedMaster = {
    _id: '507f1f77bcf86cd799439099',
    name: 'Vadim',
    role: 'master',
    permissions: ['repairs.execute'],
    isActive: true,
  };

  const seedCostedRepair = () => {
    currentSale = withFormatSaleFields({
      ...buildExistingSale('repair'),
      lineItems: [structuredClone(costedServiceLine)],
      firstStockCommittedAt: capturedAt,
    });
  };

  const stubNormalizedPayload = (overrides: Record<string, unknown> = {}) => {
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'repair',
      status: 'new',
      paidAmount: 0,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [],
      masterId: '',
      issuedById: '',
      userNote: '',
      ...overrides,
    } as never);
  };

  const expectStoredCostFieldsUnchanged = () => {
    expect(updateCalls).toHaveLength(1);
    // Patches without lineItems must not rewrite them at all.
    if (updateCalls[0].lineItems === undefined) return;
    const saved = updateCalls[0].lineItems[0];
    expect(saved.costSnapshot).toEqual(capturedCostSnapshot);
    expect(saved.auditedCost).toEqual(capturedAuditedCost);
    expect(saved.costAuditLog).toEqual(capturedCostAuditLog);
  };

  const expectForbidden = async (
    promise: Promise<unknown>,
    message: RegExp,
  ) => {
    await expect(promise).rejects.toMatchObject({
      statusCode: 403,
      message: expect.stringMatching(message),
    });
    expect(updateCalls).toHaveLength(0);
  };

  it('allows a master without finance.view to change only masterId', async () => {
    seedCostedRepair();
    vi.spyOn(Employee, 'findById').mockReturnValue(
      leanResult(assignedMaster) as never,
    );
    stubNormalizedPayload({ masterId: assignedMaster._id });

    await updateSaleWorkspace(
      currentSale._id,
      {
        masterId: assignedMaster._id,
        expectedUpdatedAt: currentSale.updatedAt.toISOString(),
      },
      masterWithoutFinance as never,
    );

    expect(updateCalls[0].master).toBe(assignedMaster._id);
    expectStoredCostFieldsUnchanged();
  });

  it('allows a master without finance.view to change only userNote', async () => {
    seedCostedRepair();
    stubNormalizedPayload({ userNote: 'Call client before pickup' });

    await updateSaleWorkspace(
      currentSale._id,
      {
        userNote: 'Call client before pickup',
        expectedUpdatedAt: currentSale.updatedAt.toISOString(),
      },
      masterWithoutFinance as never,
    );

    expect(updateCalls[0].userNote).toBe('Call client before pickup');
    expectStoredCostFieldsUnchanged();
  });

  it('allows a master without finance.view to append only a timeline chat message', async () => {
    seedCostedRepair();
    const chatEntry = {
      id: 'tl-chat-1',
      kind: 'manual',
      author: 'Даніїл Євгенович',
      message: 'Started diagnostics',
      createdAt: new Date('2026-09-16T08:00:00.000Z'),
    };
    stubNormalizedPayload({ timeline: [chatEntry] });

    await updateSaleWorkspace(
      currentSale._id,
      {
        timeline: [chatEntry],
        expectedUpdatedAt: currentSale.updatedAt.toISOString(),
      },
      masterWithoutFinance as never,
    );

    expect(updateCalls).toHaveLength(1);
    expect(updateCalls[0].timeline).toEqual([chatEntry]);
    // Comment-only patches append to the timeline and never rewrite lineItems.
    expect(updateCalls[0].lineItems).toBeUndefined();
  });

  it('still forbids sending lineItems with a changed costSnapshot', async () => {
    seedCostedRepair();
    const tampered = {
      ...costedServiceLine,
      costSnapshot: { ...capturedCostSnapshot, totalCost: 1 },
    };
    stubNormalizedPayload({ lineItems: [tampered] });

    await expectForbidden(
      updateSaleWorkspace(
        currentSale._id,
        {
          lineItems: [tampered],
          expectedUpdatedAt: currentSale.updatedAt.toISOString(),
        },
        masterWithoutFinance as never,
      ),
      /Direct cost snapshot modifications require .*finance\.view/i,
    );
  });

  it('still forbids sending lineItems with a changed unitCostOverride', async () => {
    seedCostedRepair();
    const tampered = {
      ...costedServiceLine,
      unitCostOverride: 99,
    };
    stubNormalizedPayload({ lineItems: [tampered] });

    await expectForbidden(
      updateSaleWorkspace(
        currentSale._id,
        {
          lineItems: [tampered],
          expectedUpdatedAt: currentSale.updatedAt.toISOString(),
        },
        masterWithoutFinance as never,
      ),
      /Modifying financial cost overrides requires .*finance\.view/i,
    );
  });
});

describe('updateSaleWorkspace expectedUpdatedAt contract', () => {
  it('rejects missing or stale expectedUpdatedAt on normal workspace patches before stock or DB writes', async () => {
    currentSale = buildExistingSale('repair');
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'repair',
      status: 'issued',
      paidAmount: 150,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [],
      paymentHistory: [],
      lineItems: [lineItem],
      masterId: '',
      issuedById: '',
    } as never);

    await expect(
      updateSaleWorkspace(currentSale._id, {
        kind: 'repair',
        status: 'issued',
        paidAmount: 150,
        lineItems: [lineItem],
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: 'expectedUpdatedAt is required.',
    });

    await expect(
      updateSaleWorkspace(currentSale._id, {
        kind: 'repair',
        status: 'issued',
        paidAmount: 150,
        lineItems: [lineItem],
        expectedUpdatedAt: '2026-05-23T09:59:59.000Z',
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
    });

    expect(Product.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(Sale.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('requires expectedUpdatedAt on manual comment patch (400 if absent) while still appending on stale version', async () => {
    currentSale = buildExistingSale('repair');
    const chatEntry = {
      id: 'tl-chat-2',
      kind: 'manual',
      author: 'Manager',
      message: 'Concurrent comment',
      createdAt: new Date('2026-05-23T11:00:00.000Z'),
    };
    vi.spyOn(parsers, 'normalizeSalePayload').mockReturnValue({
      kind: 'repair',
      status: 'new',
      paidAmount: 0,
      deviceName: '',
      serialNumber: '',
      discount: { mode: 'amount', value: 0 },
      timeline: [chatEntry],
      paymentHistory: [],
      lineItems: [],
      masterId: '',
      issuedById: '',
    } as never);

    await expect(
      updateSaleWorkspace(currentSale._id, {
        timeline: [chatEntry],
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: 'expectedUpdatedAt is required.',
    });
    expect(Sale.findOneAndUpdate).not.toHaveBeenCalled();

    await updateSaleWorkspace(currentSale._id, {
      timeline: [chatEntry],
      expectedUpdatedAt: '2026-05-23T09:00:00.000Z',
    });

    expect(Sale.findOneAndUpdate).toHaveBeenCalledTimes(1);
    const [filter, rawUpdate] = vi.mocked(Sale.findOneAndUpdate).mock.calls[0] ?? [];
    expect(filter).toEqual({ _id: currentSale._id });
    expect((rawUpdate as { $push?: unknown }).$push).toBeDefined();
  });
});
