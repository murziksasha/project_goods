import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Sale } from './model';
import {
  getSaleById,
  listOccupiedSerialNumbers,
  listSales,
  updateSaleFavorite,
} from './list';

vi.mock('../../shared/lib/formatters', () => ({
  formatSale: (sale: {
    _id: { toString: () => string };
    kind: string;
    isFavorite?: boolean;
  }) => ({
    id: sale._id.toString(),
    kind: sale.kind,
    ...(sale.isFavorite !== undefined ? { isFavorite: sale.isFavorite } : {}),
  }),
}));

describe('listSales', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads full list without filters', async () => {
    const lean = vi
      .fn()
      .mockResolvedValue([
        { _id: { toString: () => '1' }, kind: 'sale' },
      ]);
    const sort = vi.fn().mockReturnValue({ lean });
    const find = vi
      .spyOn(Sale, 'find')
      .mockReturnValue({ sort } as never);

    await expect(listSales({})).resolves.toEqual([
      { id: '1', kind: 'sale' },
    ]);
    expect(find).toHaveBeenCalledWith({});
    expect(sort).toHaveBeenCalledWith({ saleDate: -1 });
  });

  it('applies filter and limit', async () => {
    const lean = vi.fn().mockResolvedValue([]);
    const limit = vi.fn().mockReturnValue({ lean });
    const sort = vi.fn().mockReturnValue({ limit });
    vi.spyOn(Sale, 'find').mockReturnValue({ sort } as never);

    await listSales({
      kind: 'repair',
      dateFrom: '2026-01-01',
      dateTo: '2026-01-31',
      limit: '10',
    });

    expect(Sale.find).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'repair',
        saleDate: {
          $gte: new Date('2026-01-01T00:00:00.000Z'),
          $lte: new Date('2026-01-31T23:59:59.999Z'),
        },
      }),
    );
    expect(limit).toHaveBeenCalledWith(10);
  });

  it('applies compact projection when compact=1', async () => {
    const lean = vi.fn().mockResolvedValue([]);
    const select = vi.fn().mockReturnValue({ lean });
    const sort = vi.fn().mockReturnValue({ select });
    vi.spyOn(Sale, 'find').mockReturnValue({ sort } as never);

    await listSales({ compact: '1' });

    expect(select).toHaveBeenCalledWith('-timeline');
  });

  it('returns a paginated envelope when page is set', async () => {
    const lean = vi
      .fn()
      .mockResolvedValue([
        { _id: { toString: () => '1' }, kind: 'repair' },
      ]);
    const limit = vi.fn().mockReturnValue({ lean });
    const skip = vi.fn().mockReturnValue({ limit });
    const select = vi.fn().mockReturnValue({ skip });
    const sort = vi.fn().mockReturnValue({ select });
    vi.spyOn(Sale, 'find').mockReturnValue({ sort } as never);
    vi.spyOn(Sale, 'countDocuments').mockResolvedValue(41);

    await expect(
      listSales({
        kind: 'repair',
        page: '2',
        pageSize: '20',
        compact: '1',
      }),
    ).resolves.toEqual({
      items: [{ id: '1', kind: 'repair' }],
      total: 41,
      page: 2,
      pageSize: 20,
    });
    expect(skip).toHaveBeenCalledWith(20);
    expect(limit).toHaveBeenCalledWith(20);
    expect(select).toHaveBeenCalledWith('-timeline');
  });

  it('uses the same current-item search filter for sale rows and total', async () => {
    const lean = vi.fn().mockResolvedValue([]);
    const limit = vi.fn().mockReturnValue({ lean });
    const skip = vi.fn().mockReturnValue({ limit });
    const sort = vi.fn().mockReturnValue({ skip });
    const find = vi.spyOn(Sale, 'find').mockReturnValue({ sort } as never);
    const count = vi.spyOn(Sale, 'countDocuments').mockResolvedValue(0);

    await listSales({ kind: 'sale', q: 'Cable', page: '1', pageSize: '20' });

    const filter = find.mock.calls[0]?.[0];
    expect(filter).toEqual(
      expect.objectContaining({
        kind: 'sale',
        $or: expect.arrayContaining([
          { 'lineItems.name': { $regex: 'Cable', $options: 'i' } },
        ]),
      }),
    );
    expect(count).toHaveBeenCalledWith(filter);
  });

  it('uses rapid-sale alias matching for both paged rows and total', async () => {
    const lean = vi.fn().mockResolvedValue([]);
    const limit = vi.fn().mockReturnValue({ lean });
    const skip = vi.fn().mockReturnValue({ limit });
    const sort = vi.fn().mockReturnValue({ skip });
    const find = vi.spyOn(Sale, 'find').mockReturnValue({ sort } as never);
    const count = vi.spyOn(Sale, 'countDocuments').mockResolvedValue(0);

    await listSales({ kind: 'sale', q: 'швид', page: '1', pageSize: '20' });

    const filter = find.mock.calls[0]?.[0];
    expect(filter).toEqual(
      expect.objectContaining({
        kind: 'sale',
        $or: expect.arrayContaining([{ isRapidSale: true }]),
      }),
    );
    expect(count).toHaveBeenCalledWith(filter);
  });

  it('loads a full sale by id', async () => {
    const lean = vi.fn().mockResolvedValue({
      _id: { toString: () => 'sale-1' },
      kind: 'repair',
    });
    vi.spyOn(Sale, 'findById').mockReturnValue({ lean } as never);

    await expect(
      getSaleById('507f1f77bcf86cd799439011'),
    ).resolves.toEqual({
      id: 'sale-1',
      kind: 'repair',
    });
  });
});

describe('listOccupiedSerialNumbers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns an empty occupied list when serials are missing', async () => {
    const find = vi.spyOn(Sale, 'find');
    await expect(listOccupiedSerialNumbers({})).resolves.toEqual({
      occupied: [],
    });
    expect(find).not.toHaveBeenCalled();
  });

  it('queries occupancy and skips invalid excludeSaleId', async () => {
    const lean = vi.fn().mockResolvedValue([
      {
        lineItems: [{ kind: 'product', serialNumbers: ['S000031'] }],
      },
    ]);
    const select = vi.fn().mockReturnValue({ lean });
    vi.spyOn(Sale, 'find').mockReturnValue({ select } as never);

    await expect(
      listOccupiedSerialNumbers({
        serials: 's000031,S000032',
        excludeSaleId: 'not-an-id',
      }),
    ).resolves.toEqual({ occupied: ['S000031'] });

    expect(Sale.find).toHaveBeenCalledWith({
      lineItems: {
        $elemMatch: {
          kind: 'product',
          serialNumbers: { $in: ['S000031', 'S000032'] },
        },
      },
    });
  });

  it('passes a valid excludeSaleId through to the occupancy query', async () => {
    const lean = vi.fn().mockResolvedValue([]);
    const select = vi.fn().mockReturnValue({ lean });
    vi.spyOn(Sale, 'find').mockReturnValue({ select } as never);
    const excludeSaleId = '507f1f77bcf86cd799439011';

    await expect(
      listOccupiedSerialNumbers({
        serials: ['S000031'],
        excludeSaleId,
      }),
    ).resolves.toEqual({ occupied: [] });

    expect(Sale.find).toHaveBeenCalledWith({
      lineItems: {
        $elemMatch: {
          kind: 'product',
          serialNumbers: { $in: ['S000031'] },
        },
      },
      _id: { $ne: excludeSaleId },
    });
  });
});

describe('updateSaleFavorite', () => {
  const saleId = '507f1f77bcf86cd799439011';
  const version = new Date('2026-05-31T10:00:00.000Z');

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects missing expectedUpdatedAt with 400 before writing', async () => {
    vi.spyOn(Sale, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: { toString: () => saleId },
        kind: 'sale',
        updatedAt: version,
      }),
    } as never);
    const findOneAndUpdate = vi.spyOn(Sale, 'findOneAndUpdate');

    await expect(
      updateSaleFavorite(saleId, { isFavorite: true }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: 'expectedUpdatedAt is required.',
    });
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('throws 409 on stale expectedUpdatedAt or concurrent version mismatch', async () => {
    vi.spyOn(Sale, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: { toString: () => saleId },
        kind: 'sale',
        updatedAt: version,
      }),
    } as never);
    const findOneAndUpdate = vi.spyOn(Sale, 'findOneAndUpdate').mockReturnValue({
      lean: vi.fn().mockResolvedValue(null),
    } as never);
    vi.spyOn(Sale, 'exists').mockResolvedValue({ _id: saleId } as never);

    await expect(
      updateSaleFavorite(saleId, {
        isFavorite: true,
        expectedUpdatedAt: '2026-05-31T09:59:59.000Z',
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(findOneAndUpdate).not.toHaveBeenCalled();

    await expect(
      updateSaleFavorite(saleId, {
        isFavorite: true,
        expectedUpdatedAt: version.toISOString(),
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { _id: saleId, updatedAt: version },
      { $set: { isFavorite: true } },
      { returnDocument: 'after', runValidators: true },
    );
  });

  it('updates isFavorite atomically when expectedUpdatedAt matches', async () => {
    vi.spyOn(Sale, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: { toString: () => saleId },
        kind: 'sale',
        updatedAt: version,
        isFavorite: false,
      }),
    } as never);
    const findOneAndUpdate = vi.spyOn(Sale, 'findOneAndUpdate').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: { toString: () => saleId },
        kind: 'sale',
        updatedAt: new Date('2026-05-31T10:01:00.000Z'),
        isFavorite: true,
      }),
    } as never);

    await expect(
      updateSaleFavorite(saleId, {
        isFavorite: true,
        expectedUpdatedAt: version.toISOString(),
      }),
    ).resolves.toEqual({
      id: saleId,
      kind: 'sale',
      isFavorite: true,
    });

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { _id: saleId, updatedAt: version },
      { $set: { isFavorite: true } },
      { returnDocument: 'after', runValidators: true },
    );
  });
});
