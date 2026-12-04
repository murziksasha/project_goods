import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as http from '../../../shared/api/http';
import type { Sale, SaleFormValues, SaleWorkspacePayload } from '../model/types';

const { postMock, patchMock, getMock, deleteMock } = vi.hoisted(() => ({
  postMock: vi.fn(),
  patchMock: vi.fn(),
  getMock: vi.fn(),
  deleteMock: vi.fn(),
}));

vi.mock('../../../shared/api/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../shared/api/http')>();
  return { ...actual };
});

const restoreHttpMocks = () => {
  vi.spyOn(http.apiClient, 'post').mockImplementation(postMock);
  vi.spyOn(http.apiClient, 'patch').mockImplementation(patchMock);
  vi.spyOn(http.apiClient, 'get').mockImplementation(getMock);
  vi.spyOn(http.apiClient, 'delete').mockImplementation(deleteMock);
};

let createSale: typeof import('./saleApi').createSale;
let updateSaleWorkspace: typeof import('./saleApi').updateSaleWorkspace;
let updateSaleFavorite: typeof import('./saleApi').updateSaleFavorite;
let deleteSale: typeof import('./saleApi').deleteSale;
let getSales: typeof import('./saleApi').getSales;
let getSaleById: typeof import('./saleApi').getSaleById;
let getOccupiedSerialNumbers: typeof import('./saleApi').getOccupiedSerialNumbers;
let getStockOrderLinks: typeof import('./saleApi').getStockOrderLinks;
let buildSalesListQuery: typeof import('./saleApi').buildSalesListQuery;

beforeEach(async () => {
  vi.restoreAllMocks();
  postMock.mockReset();
  patchMock.mockReset();
  getMock.mockReset();
  deleteMock.mockReset();
  restoreHttpMocks();
  ({
    createSale,
    updateSaleWorkspace,
    updateSaleFavorite,
    deleteSale,
    getSales,
    getSaleById,
    getOccupiedSerialNumbers,
    getStockOrderLinks,
    buildSalesListQuery,
  } = await import('./saleApi'));
});

const sale: Sale = {
  id: 'sale-1',
  recordNumber: 'r000001',
  saleDate: '2026-06-10T10:00:00.000Z',
  quantity: 1,
  salePrice: 100,
  kind: 'sale',
  status: 'new',
  paidAmount: 0,
  note: '',
  timeline: [],
  paymentHistory: [],
  lineItems: [],
  client: {
    id: 'client-1',
    name: 'Client',
    phone: '+380000000000',
    status: 'new',
  },
  product: null,
  manager: null,
  master: null,
  issuedBy: null,
  createdAt: '2026-06-10T10:00:00.000Z',
  updatedAt: '2026-06-10T10:00:00.000Z',
};

const createPayload: SaleFormValues = {
  saleDate: '2026-06-10T10:00:00.000Z',
  clientId: 'client-1',
  productId: '',
  quantity: '1',
  salePrice: '100',
  note: '',
};

const workspacePayload: SaleWorkspacePayload = {
  status: 'issued',
};

describe('saleApi list params', () => {
  it('builds query params for list filters', () => {
    expect(
      buildSalesListQuery({
        kind: 'repair',
        dateFrom: '2026-01-01',
        dateTo: '2026-01-31',
        limit: 100,
        compact: true,
        page: 2,
        pageSize: 30,
        isFavorite: true,
      }),
    ).toEqual({
      kind: 'repair',
      dateFrom: '2026-01-01',
      dateTo: '2026-01-31',
      limit: '100',
      isFavorite: 'true',
      compact: '1',
      page: '2',
      pageSize: '30',
    });
  });

  it('passes list filters to GET /sales', async () => {
    getMock.mockResolvedValueOnce({ data: [sale] });

    await expect(
      getSales({ kind: 'sale', dateFrom: '2026-06-01', limit: 50 }),
    ).resolves.toEqual([sale]);

    expect(getMock).toHaveBeenCalledWith('/sales', {
      params: {
        kind: 'sale',
        dateFrom: '2026-06-01',
        limit: '50',
      },
    });
  });

  it('loads a full sale by id', async () => {
    getMock.mockResolvedValueOnce({ data: sale });
    await expect(getSaleById('sale-1')).resolves.toEqual(sale);
    expect(getMock).toHaveBeenCalledWith('/sales/sale-1');
  });

  it('skips occupied-serials request when the candidate list is empty', async () => {
    await expect(
      getOccupiedSerialNumbers({ excludeSaleId: 'sale-1', serials: ['  '] }),
    ).resolves.toEqual({ occupied: [] });
    expect(getMock).not.toHaveBeenCalled();
  });

  it('loads occupied serials for candidate serials', async () => {
    getMock.mockResolvedValueOnce({ data: { occupied: ['S000031'] } });

    await expect(
      getOccupiedSerialNumbers({
        excludeSaleId: 'sale-1',
        serials: ['S000031', 'S000040'],
      }),
    ).resolves.toEqual({ occupied: ['S000031'] });

    expect(getMock).toHaveBeenCalledWith('/sales/occupied-serials', {
      params: {
        serials: 'S000031,S000040',
        excludeSaleId: 'sale-1',
      },
    });
  });

  it('skips stock-links when no products or serials were requested', async () => {
    await expect(
      getStockOrderLinks({ productIds: ['  '], serials: [] }),
    ).resolves.toEqual({ links: [] });
    expect(postMock).not.toHaveBeenCalled();
  });

  it('posts product ids and serials to stock-links', async () => {
    postMock.mockResolvedValueOnce({
      data: {
        links: [
          {
            productId: '507f1f77bcf86cd799439011',
            serialNumber: 'S000113',
            saleId: '507f191e810c19729de860ea',
            recordNumber: 'r000255',
            kind: 'sale',
            status: 'issued',
          },
        ],
      },
    });

    await expect(
      getStockOrderLinks({
        productIds: ['507f1f77bcf86cd799439011'],
        serials: ['S000113', 'S000113'],
      }),
    ).resolves.toEqual({
      links: [
        {
          productId: '507f1f77bcf86cd799439011',
          serialNumber: 'S000113',
          saleId: '507f191e810c19729de860ea',
          recordNumber: 'r000255',
          kind: 'sale',
          status: 'issued',
        },
      ],
    });
    expect(postMock).toHaveBeenCalledWith('/sales/stock-links', {
      productIds: ['507f1f77bcf86cd799439011'],
      serials: ['S000113'],
    });
  });
});

describe('saleApi response validation', () => {
  it('accepts a create sale response with sale and product', async () => {
    postMock.mockResolvedValueOnce({
      data: { sale, product: null },
    });

    await expect(createSale(createPayload)).resolves.toEqual({
      sale,
      product: null,
    });
  });

  it('rejects a create sale response without a valid sale', async () => {
    postMock.mockResolvedValueOnce({
      data: { product: null },
    });

    await expect(createSale(createPayload)).rejects.toThrow(
      'Unexpected create sale response from API.',
    );
  });

  it('accepts a direct sale workspace update response', async () => {
    patchMock.mockResolvedValueOnce({ data: sale });

    await expect(updateSaleWorkspace('sale-1', workspacePayload)).resolves.toBe(sale);
  });

  it('rejects invalid sale workspace update responses', async () => {
    patchMock.mockResolvedValueOnce({
      data: '<!doctype html><html></html>',
    });

    await expect(updateSaleWorkspace('sale-1', workspacePayload)).rejects.toThrow(
      'Unexpected sale workspace update response from API.',
    );
  });

  it('rejects wrapped sale workspace update responses', async () => {
    patchMock.mockResolvedValueOnce({
      data: { sale },
    });

    await expect(updateSaleWorkspace('sale-1', workspacePayload)).rejects.toThrow(
      'Unexpected sale workspace update response from API.',
    );
  });

  it('sends expectedUpdatedAt body on deleteSale via axios data option', async () => {
    deleteMock.mockResolvedValueOnce({
      data: { id: 'sale-1', restoredProductId: '' },
    });

    await expect(
      deleteSale('sale-1', { expectedUpdatedAt: '2026-06-10T10:00:00.000Z' }),
    ).resolves.toEqual({ id: 'sale-1', restoredProductId: '' });

    expect(deleteMock).toHaveBeenCalledWith('/sales/sale-1', {
      data: { expectedUpdatedAt: '2026-06-10T10:00:00.000Z' },
    });
  });

  it('sends expectedUpdatedAt on updateSaleFavorite', async () => {
    const favored = { ...sale, isFavorite: true };
    patchMock.mockResolvedValueOnce({ data: favored });

    await expect(
      updateSaleFavorite('sale-1', {
        isFavorite: true,
        expectedUpdatedAt: '2026-06-10T10:00:00.000Z',
      }),
    ).resolves.toBe(favored);

    expect(patchMock).toHaveBeenCalledWith('/sales/sale-1/favorite', {
      isFavorite: true,
      expectedUpdatedAt: '2026-06-10T10:00:00.000Z',
    });
  });
});