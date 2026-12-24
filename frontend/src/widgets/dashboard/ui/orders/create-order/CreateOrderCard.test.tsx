import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import type { ReactElement } from 'react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import * as clientApi from '../../../../../entities/client';
import * as clientDeviceApi from '../../../../../entities/client-device';
import * as serviceCatalogApi from '../../../../../entities/service-catalog';
import * as warehouseSettingsApi from '../../../../../entities/warehouse-settings';
import { queryKeys } from '../../../../../shared/api/queryClient';
import type { Employee } from '../../../../../entities/employee';
import type { Product } from '../../../../../entities/product';
import type { Sale } from '../../../../../entities/sale';
import type {
  Client,
  ClientHistory,
} from '../../../../../entities/client';
import type {
  ClientDevice,
  ClientDeviceFormValues,
} from '../../../../../entities/client-device';
import type { ServiceCatalogItem } from '../../../../../entities/service-catalog';
import { CreateOrderCard } from './CreateOrderCard';
import { CreateOrderSidePanel } from './CreateOrderSidePanel';

const { getOccupiedSerialNumbersMock } = vi.hoisted(() => ({
  getOccupiedSerialNumbersMock: vi.fn(async () => ({
    occupied: [] as string[],
  })),
}));

vi.mock('../../../../../entities/sale', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../../../../entities/sale')>();
  return {
    ...actual,
    getOccupiedSerialNumbers: getOccupiedSerialNumbersMock,
  };
});

const {
  createClientMock,
  deleteClientDeviceMock,
  getClientDevicesMock,
  getClientHistoryMock,
  getClientsMock,
  getServiceCatalogItemsMock,
  getWarehouseSettingsMock,
  updateClientDeviceMock,
  warehouseSettingsFixture,
  warehouseSettingsQueryResult,
} = vi.hoisted(() => {
  const fixture = {
    id: 'warehouse-settings-test',
    serviceCenters: [],
    warehouses: [
      {
        id: 'wh-main',
        name: 'Main warehouse',
        isActive: true,
        serviceCenterId: 'sc-1',
        receiptAddress: '',
        receiptPhone: '',
        locations: [{ id: 'loc-1', name: 'Shelf A' }],
      },
    ],
    administrators: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  return {
    createClientMock: vi.fn(),
    getClientsMock: vi.fn<(query?: string) => Promise<Client[]>>(
      async () => [],
    ),
    getClientHistoryMock: vi.fn<
      (clientId: string) => Promise<ClientHistory>
    >(async () => ({
      client: {
        id: 'client-1',
        name: 'Client',
        phone: '+380000000000',
        phones: ['+380000000000'],
        email: '',
        address: '',
        registrationId: '',
        iban: '',
        note: '',
        status: 'new',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      sales: [],
      stats: { totalSales: 0, totalRevenue: 0, totalItemsSold: 0 },
    })),
    getClientDevicesMock: vi.fn<
      (query?: string) => Promise<ClientDevice[]>
    >(async () => []),
    updateClientDeviceMock: vi.fn<
      (
        deviceId: string,
        payload: ClientDeviceFormValues,
      ) => Promise<ClientDevice>
    >(async (deviceId, payload) => ({
      id: deviceId,
      clientId: payload.clientId,
      clientName: payload.clientName,
      clientPhone: payload.clientPhone,
      name: payload.name,
      serialNumber: payload.serialNumber,
      note: payload.note,
      source: payload.source ?? 'repairOrder',
      isActive: payload.isActive ?? true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })),
    deleteClientDeviceMock: vi.fn<
      (deviceId: string) => Promise<{ id: string }>
    >(async (deviceId) => ({
      id: deviceId,
    })),
    getServiceCatalogItemsMock: vi.fn<
      (query?: string) => Promise<ServiceCatalogItem[]>
    >(async () => []),
    getWarehouseSettingsMock: vi.fn(async () => fixture),
    warehouseSettingsFixture: fixture,
    warehouseSettingsQueryResult: {
      data: fixture,
      isLoading: false,
    },
  };
});

vi.mock('../../../../../entities/client', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('../../../../../entities/client')
    >();
  return {
    ...actual,
    createClient: createClientMock,
    getClients: getClientsMock,
    getClientHistory: getClientHistoryMock,
  };
});

vi.mock(
  '../../../../../entities/client-device',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../../../../entities/client-device')
      >();
    return {
      ...actual,
      getClientDevices: getClientDevicesMock,
      updateClientDevice: updateClientDeviceMock,
      deleteClientDevice: deleteClientDeviceMock,
    };
  },
);

vi.mock(
  '../../../../../entities/service-catalog',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../../../../entities/service-catalog')
      >();
    return {
      ...actual,
      getServiceCatalogItems: getServiceCatalogItemsMock,
    };
  },
);

vi.mock(
  '../../../../../entities/warehouse-settings',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../../../../entities/warehouse-settings')
      >();
    return {
      ...actual,
      getWarehouseSettings: getWarehouseSettingsMock,
      useWarehouseSettingsQuery: () => warehouseSettingsQueryResult,
      useUpdateWarehouseSettingsMutation: vi.fn(),
    };
  },
);

const product = (patch: Partial<Product>): Product => ({
  id: 'p1',
  name: 'iPhone 14',
  article: 'IPH-14',
  serialNumber: 'S000003',
  price: 1000,
  salePriceOptions: [1200],
  note: '',
  quantity: 1,
  reservedQuantity: 0,
  freeQuantity: 1,
  isInStock: true,
  purchasePlace: '',
  warehouseId: '',
  locationId: '',
  purchaseDate: null,
  warrantyPeriod: 12,
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...patch,
});

const clientDevice = (
  patch: Partial<ClientDevice> = {},
): ClientDevice => ({
  id: 'device-1',
  clientId: 'client-1',
  clientName: 'Client',
  clientPhone: '+380000000000',
  name: 'Кавомашина Delonghi',
  serialNumber: '',
  note: '',
  source: 'repairOrder',
  isActive: true,
  createdAt: '2026-06-13T00:00:00.000Z',
  updatedAt: '2026-06-13T00:00:00.000Z',
  ...patch,
});

const emptyClientHistory = (client: Client): ClientHistory => ({
  client,
  sales: [],
  stats: { totalSales: 0, totalRevenue: 0, totalItemsSold: 0 },
});

const lookupClient = (patch: {
  id: string;
  name: string;
  phone: string;
  status?: 'new' | 'vip' | 'opt' | 'blacklist' | 'ok' | '';
}): Client => ({
  email: '',
  address: '',
  registrationId: '',
  iban: '',
  note: '',
  status: 'new' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  phones: [patch.phone],
  ...patch,
});

const ownerEmployee: Employee = {
  id: 'employee-1',
  name: 'Owner',
  phone: '+380000000000',
  email: 'owner@example.com',
  username: 'owner',
  role: 'owner',
  permissions: ['orders.manage'],
  isActive: true,
  isRegistered: true,
  note: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const createLocalStorageMock = () => {
  const store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = String(value);
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      Object.keys(store).forEach((key) => {
        delete store[key];
      });
    },
  };
};

Object.defineProperty(window, 'localStorage', {
  value: createLocalStorageMock(),
  configurable: true,
});

const renderCreateOrderCard = (
  initialTab: 'repair' | 'sale',
  onSave = vi.fn(async () => null),
  onOpenClientCard = vi.fn(),
  clients: Parameters<typeof CreateOrderCard>[0]['clients'] = [],
  options: {
    catalogProducts?: Parameters<
      typeof CreateOrderCard
    >[0]['catalogProducts'];
    products?: Product[];
  } = {},
) =>
  render(
    <CreateOrderCard
      isSaving={false}
      employees={[ownerEmployee]}
      currentEmployee={ownerEmployee}
      initialTab={initialTab}
      catalogProducts={options.catalogProducts ?? []}
      products={options.products ?? [product({})]}
      sales={[]}
      clients={clients}
      onClose={vi.fn()}
      onSave={onSave}
      onError={vi.fn()}
      onOpenClientCard={onOpenClientCard}
    />,
  );

const DEBOUNCE_MS = 400;

const advanceDebounce = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
  });
};

const afterDebouncedInput = async (
  action: () => void,
  assertion: () => void,
) => {
  vi.useFakeTimers();
  try {
    action();
    await advanceDebounce();
  } finally {
    vi.useRealTimers();
  }
  await waitFor(assertion, { timeout: 3000 });
};

const renderWithQueryClient = (ui: ReactElement) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity },
    },
  });
  queryClient.setQueryData(
    queryKeys.warehouseSettings,
    warehouseSettingsFixture,
  );

  return render(
    <QueryClientProvider client={queryClient}>
      {ui}
    </QueryClientProvider>,
  );
};

const defaultClientHistory = emptyClientHistory({
  id: 'client-1',
  name: 'Client',
  phone: '+380000000000',
  phones: ['+380000000000'],
  email: '',
  address: '',
  registrationId: '',
  iban: '',
  note: '',
  status: 'new',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const restoreApiMocks = () => {
  getClientsMock.mockImplementation(async () => []);
  getClientHistoryMock.mockImplementation(
    async () => defaultClientHistory,
  );
  getClientDevicesMock.mockImplementation(async () => []);
  getServiceCatalogItemsMock.mockImplementation(async () => []);
  getWarehouseSettingsMock.mockImplementation(
    async () => warehouseSettingsFixture,
  );
  deleteClientDeviceMock.mockImplementation(async (deviceId) => ({
    id: deviceId,
  }));
  updateClientDeviceMock.mockImplementation(
    async (deviceId, payload) => ({
      id: deviceId,
      clientId: payload.clientId,
      clientName: payload.clientName,
      clientPhone: payload.clientPhone,
      name: payload.name,
      serialNumber: payload.serialNumber,
      note: payload.note,
      source: payload.source ?? 'repairOrder',
      isActive: payload.isActive ?? true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }),
  );

  vi.spyOn(clientApi, 'getClients').mockImplementation((query = '') =>
    getClientsMock(query),
  );
  vi.spyOn(clientApi, 'getClientHistory').mockImplementation(
    (clientId) => getClientHistoryMock(clientId),
  );
  vi.spyOn(clientDeviceApi, 'getClientDevices').mockImplementation(
    (query = '') => getClientDevicesMock(query),
  );
  vi.spyOn(clientDeviceApi, 'updateClientDevice').mockImplementation(
    (deviceId, payload) => updateClientDeviceMock(deviceId, payload),
  );
  vi.spyOn(clientDeviceApi, 'deleteClientDevice').mockImplementation(
    (deviceId) => deleteClientDeviceMock(deviceId),
  );
  vi.spyOn(
    serviceCatalogApi,
    'getServiceCatalogItems',
  ).mockImplementation((query = '') =>
    getServiceCatalogItemsMock(query),
  );
  vi.spyOn(
    warehouseSettingsApi,
    'getWarehouseSettings',
  ).mockImplementation(async () => warehouseSettingsFixture);
};

describe('CreateOrderCard', () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    getOccupiedSerialNumbersMock.mockResolvedValue({ occupied: [] });
    getClientsMock.mockReset();
    getClientHistoryMock.mockReset();
    getClientDevicesMock.mockReset();
    getServiceCatalogItemsMock.mockReset();
    getWarehouseSettingsMock.mockReset();
    deleteClientDeviceMock.mockReset();
    updateClientDeviceMock.mockReset();
    restoreApiMocks();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });
  it('renders registered client devices with unbind in the side panel', () => {
    const onUnbindDevice = vi.fn();
    const registeredDevice = clientDevice({
      id: 'device-side-1',
      name: 'USB-C Charger',
      serialNumber: 'S000001',
    });

    render(
      <CreateOrderSidePanel
        hasSelectedClient
        registeredClientDevices={[registeredDevice]}
        unbindingDeviceId={null}
        activeClientRequests={[]}
        activeClientRequestTab='sales'
        selectedFlags={[]}
        onApplyDevice={vi.fn()}
        onUnbindDevice={onUnbindDevice}
        onClientRequestTabChange={vi.fn()}
      />,
    );

    expect(screen.getByText('USB-C Charger')).toBeInTheDocument();
    expect(screen.getByText('S000001')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Unbind' }));
    expect(onUnbindDevice).toHaveBeenCalledWith(registeredDevice);
  });

  it('renders client request history when an existing sale has no product snapshot', () => {
    const legacySale: Sale = {
      id: 'sale-without-product',
      recordNumber: 'S000001',
      saleDate: '2026-01-01T00:00:00.000Z',
      quantity: 1,
      salePrice: 1200,
      kind: 'sale',
      status: 'new',
      paidAmount: 0,
      note: '',
      timeline: [],
      paymentHistory: [],
      lineItems: [
        {
          id: 'line-1',
          kind: 'product',
          name: 'USB-C Charger',
          price: 1200,
          quantity: 1,
          warrantyPeriod: 12,
          serialNumbers: [],
        },
      ],
      client: {
        id: 'client-1',
        name: 'Client',
        phone: '+380000000000',
        status: 'ok',
      },
      product: null,
      manager: null,
      master: null,
      issuedBy: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    render(
      <CreateOrderSidePanel
        hasSelectedClient
        registeredClientDevices={[]}
        unbindingDeviceId={null}
        activeClientRequests={[legacySale]}
        activeClientRequestTab='sales'
        selectedFlags={[]}
        onApplyDevice={vi.fn()}
        onUnbindDevice={vi.fn()}
        onClientRequestTabChange={vi.fn()}
      />,
    );

    expect(screen.getAllByText('USB-C Charger')).toHaveLength(1);
    expect(screen.getByText('S000001')).toBeInTheDocument();
    expect(screen.getByText('01.01.2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'S000001' })).toHaveAttribute('target', '_blank');
    expect(
      document.querySelector('.create-side-requests-list-scrollable'),
    ).toBeNull();
  });

  it('renders all client requests with scroll when there are four or more', () => {
    const clientRequests: Sale[] = Array.from(
      { length: 6 },
      (_, index) => ({
        id: `sale-${index + 1}`,
        recordNumber: `R00000${index + 1}`,
        saleDate: '2026-01-01T00:00:00.000Z',
        quantity: 1,
        salePrice: 1200,
        kind: 'repair',
        status: 'new',
        paidAmount: 0,
        note: '',
        timeline: [],
        paymentHistory: [],
        lineItems: [
          {
            id: `line-${index + 1}`,
            kind: 'product',
            name: `Device ${index + 1}`,
            price: 1200,
            quantity: 1,
            warrantyPeriod: 12,
            serialNumbers: [],
          },
        ],
        client: {
          id: 'client-1',
          name: 'Client',
          phone: '+380000000000',
          status: 'ok',
        },
        product: null,
        manager: null,
        master: null,
        issuedBy: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
    );

    const { container } = render(
      <CreateOrderSidePanel
        hasSelectedClient
        registeredClientDevices={[]}
        unbindingDeviceId={null}
        activeClientRequests={clientRequests}
        activeClientRequestTab='orders'
        selectedFlags={[]}
        onApplyDevice={vi.fn()}
        onUnbindDevice={vi.fn()}
        onClientRequestTabChange={vi.fn()}
      />,
    );

    clientRequests.forEach((sale) => {
      expect(
        screen.getByText(sale.recordNumber!),
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText('01.01.2026')).toHaveLength(6);
    expect(
      container.querySelector(
        '.create-side-requests-list-scrollable',
      ),
    ).not.toBeNull();
  });

  it('resolves catalog suggestion to stock by name and prefills retail price', async () => {
    const stockProduct = product({
      id: 'videx-stock',
      name: 'Videx',
      article: 'CAM-100',
      serialNumber: '',
      price: 500,
      salePriceOptions: [1500, 1200],
    });

    renderCreateOrderCard(
      'sale',
      vi.fn(async () => null),
      vi.fn(),
      [],
      {
        products: [stockProduct],
        catalogProducts: [
          {
            id: 'catalog-videx',
            name: 'Videx',
            note: 'Catalog note',
            isActive: true,
            sourceTags: [],
            lastSeenAt: '2026-01-01T00:00:00.000Z',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    );

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Name, serial or article'),
          {
            target: { value: 'Videx' },
          },
        ),
      () => {
        expect(
          screen.getByRole('button', { name: /Videx/i }),
        ).toBeInTheDocument();
      },
    );

    fireEvent.click(screen.getByRole('button', { name: /Videx/i }));

    expect(screen.getByDisplayValue('1500')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Retail' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Wholesale' }),
    ).toBeInTheDocument();
  });

  it('keeps catalog-only selection without price when stock is missing', async () => {
    renderCreateOrderCard(
      'sale',
      vi.fn(async () => null),
      vi.fn(),
      [],
      {
        products: [],
        catalogProducts: [
          {
            id: 'catalog-only',
            name: 'Catalog only item',
            note: 'Catalog note',
            isActive: true,
            sourceTags: [],
            lastSeenAt: '2026-01-01T00:00:00.000Z',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    );

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Name, serial or article'),
          {
            target: { value: 'Catalog only' },
          },
        ),
      () => {
        expect(
          screen.getByText('Catalog only item'),
        ).toBeInTheDocument();
      },
    );

    fireEvent.click(screen.getByText('Catalog only item'));

    const priceInput = screen
      .getByText('Price')
      .closest('label')
      ?.querySelector('input');
    expect(priceInput).toHaveValue('0');
    expect(
      screen.queryByRole('button', { name: 'Retail' }),
    ).not.toBeInTheDocument();
  });

  it('prefills retail price and product binding for bulk stock without serial', async () => {
    const bulkProduct = product({
      id: 'bulk-1',
      name: 'USB-C Cable',
      article: 'USB-C-01',
      serialNumber: '',
      price: 500,
      salePriceOptions: [1500, 800],
    });

    renderCreateOrderCard(
      'sale',
      vi.fn(async () => null),
      vi.fn(),
      [],
      {
        products: [bulkProduct],
      },
    );

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Name, serial or article'),
          {
            target: { value: 'USB-C' },
          },
        ),
      () => {
        expect(screen.getByText('USB-C Cable')).toBeInTheDocument();
      },
    );

    fireEvent.click(screen.getByText('USB-C Cable'));

    expect(screen.getByDisplayValue('1500')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Retail' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Wholesale' }),
    ).toBeInTheDocument();
  });

  it('falls back to purchase price when retail sale price is missing', async () => {
    const bulkProduct = product({
      id: 'bulk-2',
      name: 'HDMI Adapter',
      article: 'HDMI-01',
      serialNumber: '',
      price: 750,
      salePriceOptions: [0],
    });

    renderCreateOrderCard(
      'sale',
      vi.fn(async () => null),
      vi.fn(),
      [],
      {
        products: [bulkProduct],
      },
    );

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Name, serial or article'),
          {
            target: { value: 'HDMI' },
          },
        ),
      () => {
        expect(screen.getByText('HDMI Adapter')).toBeInTheDocument();
      },
    );

    fireEvent.click(screen.getByText('HDMI Adapter'));

    expect(screen.getByDisplayValue('750')).toBeInTheDocument();
  });

  it('allows quantity greater than 1 for serialized catalog stock without binding serial', async () => {
    const onSave = vi.fn(async () => null);
    const serializedStock = product({
      id: 'aaa-etron-stock',
      name: 'AAA Etron',
      article: 'BAT-AAA',
      serialNumber: 'S000050',
      price: 80,
      salePriceOptions: [100, 90],
    });

    renderCreateOrderCard('sale', onSave, vi.fn(), [], {
      products: [serializedStock],
      catalogProducts: [
        {
          id: 'catalog-aaa-etron',
          name: 'AAA Etron',
          note: 'Catalog note',
          isActive: true,
          sourceTags: [],
          lastSeenAt: '2026-01-01T00:00:00.000Z',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Name, serial or article'),
          {
            target: { value: 'AAA Etron' },
          },
        ),
      () => {
        expect(
          screen.getByRole('button', { name: /AAA Etron/i }),
        ).toBeInTheDocument();
      },
    );

    fireEvent.click(
      screen.getByRole('button', { name: /AAA Etron/i }),
    );

    const quantityInput = screen
      .getByText('Qty')
      .closest('label')
      ?.querySelector('input');
    expect(quantityInput).not.toBeDisabled();

    fireEvent.change(quantityInput!, { target: { value: '3' } });

    expect(screen.getByRole('textbox', { name: 'Price' })).toHaveValue('100');
    expect(screen.getByText('300 UAH')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Save order'));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalled();
    });

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceTab: 'sale',
        saleItems: [
          expect.objectContaining({
            name: 'AAA Etron',
            productId: '',
            serialNumber: '',
            serialNumbers: undefined,
            quantity: '3',
            price: '100',
          }),
        ],
      }),
    );
  });

  it('keeps retail price 50 as the unit price when quantity is set to 4', async () => {
    const onSave = vi.fn(async () => null);
    const panasonicStock = product({
      id: 'panasonic-aaa-stock',
      name: 'AAA Panasonic Alkaline',
      article: 'BAT-PANA',
      serialNumber: '',
      price: 30,
      salePriceOptions: [50, 45],
    });

    renderCreateOrderCard('sale', onSave, vi.fn(), [], {
      products: [panasonicStock],
      catalogProducts: [
        {
          id: 'catalog-panasonic',
          name: 'AAA Panasonic Alkaline',
          note: 'Catalog note',
          isActive: true,
          sourceTags: [],
          lastSeenAt: '2026-01-01T00:00:00.000Z',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Name, serial or article'),
          {
            target: { value: 'Panasonic' },
          },
        ),
      () => {
        expect(
          screen.getByRole('button', { name: /AAA Panasonic Alkaline/i }),
        ).toBeInTheDocument();
      },
    );

    fireEvent.click(
      screen.getByRole('button', { name: /AAA Panasonic Alkaline/i }),
    );

    const quantityInput = screen
      .getByText('Qty')
      .closest('label')
      ?.querySelector('input');
    expect(quantityInput).not.toBeDisabled();

    fireEvent.change(quantityInput!, { target: { value: '4' } });

    expect(screen.getByRole('textbox', { name: 'Price' })).toHaveValue('50');
    expect(screen.getByText('200 UAH')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Save order'));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalled();
    });

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceTab: 'sale',
        saleItems: [
          expect.objectContaining({
            name: 'AAA Panasonic Alkaline',
            quantity: '4',
            price: '50',
          }),
        ],
      }),
    );
  });

  it('saves manually edited unit price at quantity 4 without dividing by quantity', async () => {
    const onSave = vi.fn(async () => null);
    const panasonicStock = product({
      id: 'panasonic-aaa-stock',
      name: 'AAA Panasonic Alkaline',
      article: 'BAT-PANA',
      serialNumber: '',
      price: 30,
      salePriceOptions: [50, 45],
    });

    renderCreateOrderCard('sale', onSave, vi.fn(), [], {
      products: [panasonicStock],
      catalogProducts: [
        {
          id: 'catalog-panasonic',
          name: 'AAA Panasonic Alkaline',
          note: 'Catalog note',
          isActive: true,
          sourceTags: [],
          lastSeenAt: '2026-01-01T00:00:00.000Z',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Name, serial or article'),
          {
            target: { value: 'Panasonic' },
          },
        ),
      () => {
        expect(
          screen.getByRole('button', { name: /AAA Panasonic Alkaline/i }),
        ).toBeInTheDocument();
      },
    );

    fireEvent.click(
      screen.getByRole('button', { name: /AAA Panasonic Alkaline/i }),
    );

    const quantityInput = screen
      .getByText('Qty')
      .closest('label')
      ?.querySelector('input');
    expect(quantityInput).not.toBeDisabled();

    fireEvent.change(quantityInput!, { target: { value: '4' } });

    const priceInput = screen.getByRole('textbox', { name: 'Price' });
    fireEvent.change(priceInput, { target: { value: '80' } });

    expect(screen.getByRole('textbox', { name: 'Price' })).toHaveValue('80');
    expect(screen.getByText('320 UAH')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Save order'));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalled();
    });

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceTab: 'sale',
        saleItems: [
          expect.objectContaining({
            name: 'AAA Panasonic Alkaline',
            quantity: '4',
            price: '80',
          }),
        ],
      }),
    );
  });

  it('binds a warehouse serial product into the sales order payload', async () => {
    const onSave = vi.fn(async () => null);

    renderCreateOrderCard('sale', onSave);

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Name, serial or article'),
          {
            target: { value: 'S000003' },
          },
        ),
      () => {
        expect(screen.getByText('iPhone 14')).toBeInTheDocument();
      },
    );

    fireEvent.click(screen.getByText('iPhone 14'));

    expect(
      screen.queryByRole('button', { name: 'iPhone 14' }),
    ).toBeNull();

    const quantityInput = screen
      .getByText('Qty')
      .closest('label')
      ?.querySelector('input');
    expect(quantityInput).toBeDisabled();
    expect(quantityInput).toHaveValue('1');

    fireEvent.click(screen.getByText('Save order'));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalled();
    });

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceTab: 'sale',
        managerId: 'employee-1',
        saleItems: [
          expect.objectContaining({
            productId: 'p1',
            name: 'iPhone 14',
            serialNumber: 'S000003',
            serialNumbers: ['S000003'],
            quantity: '1',
            price: '1200',
            warrantyPeriod: '12',
          }),
        ],
      }),
    );
  });

  it('hides a serial that occupied-serials reports as bound', async () => {
    getOccupiedSerialNumbersMock.mockResolvedValue({
      occupied: ['S000003'],
    });
    renderCreateOrderCard('sale');

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Name, serial or article'),
          {
            target: { value: 'S000003' },
          },
        ),
      () => {
        expect(getOccupiedSerialNumbersMock).toHaveBeenCalledWith({
          serials: ['S000003'],
        });
        expect(screen.queryByText('iPhone 14')).not.toBeInTheDocument();
      },
    );
  });

  it('hides serialized suggestions when the occupancy request fails', async () => {
    getOccupiedSerialNumbersMock.mockRejectedValue(new Error('offline'));
    renderCreateOrderCard('sale');

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Name, serial or article'),
          {
            target: { value: 'S000003' },
          },
        ),
      () => {
        expect(getOccupiedSerialNumbersMock).toHaveBeenCalled();
        expect(screen.queryByText('iPhone 14')).not.toBeInTheDocument();
      },
    );
  });

  it('uses the workspace tab instead of a persisted tab when opening', () => {
    window.localStorage.setItem(
      'project-goods.create-order-tab',
      'repair',
    );

    renderCreateOrderCard('sale');

    const tablist = within(
      screen
        .getAllByRole('tablist', { name: 'Order type tabs' })
        .at(-1)!,
    );
    expect(
      tablist
        .getAllByRole('button', { name: 'Sales order' })
        .some((button) =>
          button.classList.contains('create-order-tab-active'),
        ),
    ).toBe(true);
    expect(
      tablist
        .getAllByRole('button', { name: 'Repair order' })
        .some((button) =>
          button.classList.contains('create-order-tab-active'),
        ),
    ).toBe(false);
  });

  it('opens on repair when the workspace tab is repair even if sale was persisted', () => {
    window.localStorage.setItem(
      'project-goods.create-order-tab',
      'sale',
    );

    renderCreateOrderCard('repair');

    const tablist = within(
      screen
        .getAllByRole('tablist', { name: 'Order type tabs' })
        .at(-1)!,
    );
    expect(
      tablist
        .getAllByRole('button', { name: 'Repair order' })
        .some((button) =>
          button.classList.contains('create-order-tab-active'),
        ),
    ).toBe(true);
    expect(
      tablist
        .getAllByRole('button', { name: 'Sales order' })
        .some((button) =>
          button.classList.contains('create-order-tab-active'),
        ),
    ).toBe(false);
  });

  it('shows a suggestion when user types an additional phone from loaded clients', async () => {
    const existingClient = {
      id: 'client-existing',
      name: 'Existing Client',
      phone: '+380671112233',
      phones: ['+380671112233', '+380635567090'],
      email: '',
      address: '',
      registrationId: '',
      iban: '',
      note: '',
      status: 'new' as const,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    getClientsMock.mockResolvedValue([]);

    renderCreateOrderCard('repair', vi.fn(), vi.fn(), [
      existingClient,
    ]);

    await afterDebouncedInput(
      () =>
        fireEvent.change(screen.getByPlaceholderText('+380'), {
          target: { value: '063556709' },
        }),
      () => {
        expect(
          screen.getByRole('button', { name: /Existing Client/i }),
        ).toBeInTheDocument();
      },
    );
    expect(screen.getByPlaceholderText('Full name')).toHaveValue('');
  });

  it('auto-selects an existing client when user types an additional phone', async () => {
    const existingClient = {
      id: 'client-existing',
      name: 'Existing Client',
      phone: '+380671112233',
      phones: ['+380671112233', '+380635567090'],
      email: '',
      address: '',
      registrationId: '',
      iban: '',
      note: '',
      status: 'new' as const,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    getClientsMock.mockResolvedValue([existingClient]);

    renderCreateOrderCard('repair', vi.fn(), vi.fn(), [
      existingClient,
    ]);

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '0635567090' },
    });
    fireEvent.change(screen.getByPlaceholderText('Full name'), {
      target: { value: 'Another Name' },
    });
    fireEvent.focus(screen.getByPlaceholderText('Enter device name'));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toHaveValue(
        'Existing Client',
      );
    });
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('adds kit chips with + / Enter and saves leftover kit text as the last item', async () => {
    const onSave = vi.fn(async () => null);
    renderCreateOrderCard('repair', onSave);

    const kitInput = screen.getByRole('textbox', { name: 'Kit' });
    fireEvent.change(kitInput, { target: { value: 'ЗП' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add kit item' }));
    fireEvent.change(kitInput, { target: { value: 'зп' } });
    fireEvent.keyDown(kitInput, { key: 'Enter' });
    fireEvent.change(kitInput, { target: { value: 'чохол' } });
    fireEvent.keyDown(kitInput, { key: 'Enter' });
    expect(screen.getByText('ЗП')).toBeInTheDocument();
    expect(screen.getByText('чохол')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove чохол' }));
    fireEvent.change(kitInput, { target: { value: ' сумка ' } });

    fireEvent.click(screen.getByText('Save order'));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalled();
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ deviceKit: ['ЗП', 'сумка'] }),
    );
  });

  it('shows a soft phone length hint for a new client incomplete phone without blocking save', async () => {
    const onSave = vi.fn(async () => null);
    renderCreateOrderCard('repair', onSave);

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '06355' },
    });
    fireEvent.blur(screen.getByPlaceholderText('+380'));

    expect(
      await screen.findByText(
        /Phone number length may be incorrect/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText('+380')).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    fireEvent.click(screen.getByText('Save order'));
    // Card still invokes save; incomplete phone is soft-only in the form.
    await waitFor(() => {
      expect(onSave).toHaveBeenCalled();
    });
  });

  it('does not show phone length hint when an existing client is selected by phone', async () => {
    const existingClient = {
      id: 'client-existing',
      name: 'Existing Client',
      phone: '+380635567090',
      phones: ['+380635567090'],
      email: '',
      address: '',
      registrationId: '',
      iban: '',
      note: '',
      status: 'new' as const,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    getClientsMock.mockResolvedValue([existingClient]);
    renderCreateOrderCard('repair', vi.fn(), vi.fn(), [
      existingClient,
    ]);

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '0635567090' },
    });
    fireEvent.change(screen.getByPlaceholderText('Full name'), {
      target: { value: 'Another Name' },
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toHaveValue(
        'Existing Client',
      );
    });

    expect(
      screen.queryByText(/Phone number length may be incorrect/i),
    ).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('+380')).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('does not create a new client when focusing Device #1 with a new phone and name', async () => {
    getClientsMock.mockResolvedValue([]);
    createClientMock.mockClear();

    renderCreateOrderCard('repair');

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '0635567090' },
    });
    fireEvent.change(screen.getByPlaceholderText('Full name'), {
      target: { value: 'Brand New Client' },
    });
    fireEvent.focus(screen.getByPlaceholderText('Enter device name'));

    await act(async () => {
      await new Promise((resolve) => {
        window.setTimeout(resolve, 500);
      });
    });

    expect(createClientMock).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText('Full name')).toHaveValue(
      'Brand New Client',
    );
  });

  it('uses an existing exact phone client instead of creating a duplicate for another name', async () => {
    const existingClient = {
      id: 'client-existing',
      name: 'Existing Client',
      phone: '+380635567090',
      phones: ['+380635567090'],
      email: '',
      address: '',
      registrationId: '',
      iban: '',
      note: '',
      status: 'new' as const,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    renderCreateOrderCard('repair', vi.fn(), vi.fn(), [
      existingClient,
    ]);

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '0635567090' },
    });

    fireEvent.change(screen.getByPlaceholderText('Full name'), {
      target: { value: 'Another Name' },
    });
    fireEvent.focus(screen.getByPlaceholderText('Enter device name'));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toHaveValue(
        'Existing Client',
      );
    });
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('shows a blacklist warning while typing a matching repair client phone', async () => {
    const blacklistClient = lookupClient({
      id: 'client-blacklist',
      name: 'Risk Client',
      phone: '+380635567090',
      status: 'blacklist',
    });
    getClientsMock.mockResolvedValue([blacklistClient]);

    renderCreateOrderCard('repair', vi.fn(), vi.fn(), [
      blacklistClient,
    ]);

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '0635567090' },
    });

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: /Open blacklist client card: Risk Client/,
        }),
      ).toHaveTextContent('Client is in blacklist');
    });
  });

  it('keeps the blacklist warning after selecting a client suggestion', async () => {
    const blacklistClient = lookupClient({
      id: 'client-blacklist',
      name: 'Risk Client',
      phone: '+380635567090',
      status: 'blacklist',
    });
    getClientsMock.mockResolvedValue([blacklistClient]);

    renderCreateOrderCard('repair', vi.fn(), vi.fn(), [
      blacklistClient,
    ]);

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '0635567090' },
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toHaveValue(
        'Risk Client',
      );
    });

    // auto-apply exact phone sets selected client (clears suggestions); warning should still be present
    expect(
      screen.getByRole('button', {
        name: /Open blacklist client card: Risk Client/,
      }),
    ).toHaveTextContent('Client is in blacklist');
  });

  it('opens the selected blacklist client card from the warning notice', async () => {
    const onOpenClientCard = vi.fn();
    const blacklistClient = lookupClient({
      id: 'client-blacklist',
      name: 'Risk Client',
      phone: '+380635567090',
      status: 'blacklist',
    });
    getClientsMock.mockResolvedValue([blacklistClient]);

    renderCreateOrderCard(
      'repair',
      vi.fn(async () => null),
      onOpenClientCard,
      [blacklistClient],
    );

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '0635567090' },
    });

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: /Open blacklist client card: Risk Client/,
        }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: /Open blacklist client card: Risk Client/,
      }),
    );

    expect(onOpenClientCard).toHaveBeenCalledWith('client-blacklist');
  });

  it('shows a blacklist warning on the sales order tab', async () => {
    const blacklistClient = lookupClient({
      id: 'client-blacklist',
      name: 'Risk Client',
      phone: '+380635567090',
      status: 'blacklist',
    });
    getClientsMock.mockResolvedValue([blacklistClient]);

    renderCreateOrderCard('sale', vi.fn(), vi.fn(), [
      blacklistClient,
    ]);

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '0635567090' },
    });

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: /Open blacklist client card: Risk Client/,
        }),
      ).toHaveTextContent('Client is in blacklist');
    });
  });

  it('does not show a blacklist warning for a regular client suggestion', async () => {
    const regularClient = lookupClient({
      id: 'client-regular',
      name: 'Regular Client',
      phone: '+380635567090',
      status: 'new',
    });
    getClientsMock.mockResolvedValue([regularClient]);

    renderCreateOrderCard('repair', vi.fn(), vi.fn(), [
      regularClient,
    ]);

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '0635567090' },
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toHaveValue(
        'Regular Client',
      );
    });

    expect(
      screen.queryByRole('button', {
        name: /Open blacklist client card/,
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('blacklist')).not.toBeInTheDocument();
  });

  it('unbinds a removable client device from the create-order side panel', async () => {
    const confirmSpy = vi
      .spyOn(window, 'confirm')
      .mockReturnValue(true);
    const existingClient = lookupClient({
      id: 'client-existing',
      name: 'Existing Client',
      phone: '+380635567090',
    });
    const removableDevice = clientDevice({
      id: 'device-removable',
      clientId: existingClient.id,
      clientName: existingClient.name,
      clientPhone: existingClient.phone,
      name: 'Coffee machine',
      canRemove: true,
      usageCount: 0,
    });
    getClientsMock.mockResolvedValue([existingClient]);
    getClientHistoryMock.mockImplementation(async () =>
      emptyClientHistory(existingClient),
    );
    getClientDevicesMock.mockImplementation(async () => [
      removableDevice,
    ]);
    deleteClientDeviceMock.mockImplementation(async () => ({
      id: removableDevice.id,
    }));

    renderCreateOrderCard('repair', vi.fn(), vi.fn(), [
      existingClient,
    ]);

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '0635567090' },
    });

    await waitFor(
      () => {
        expect(
          screen.getByText('Coffee machine'),
        ).toBeInTheDocument();
      },
      { timeout: 3000 },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Unbind' }));

    await waitFor(
      () => {
        expect(deleteClientDeviceMock).toHaveBeenCalledWith(
          'device-removable',
        );
      },
      { timeout: 3000 },
    );
    expect(
      screen.queryByText('Coffee machine'),
    ).not.toBeInTheDocument();
    confirmSpy.mockRestore();
  });

  it('deactivates a used client device from the create-order side panel', async () => {
    const confirmSpy = vi
      .spyOn(window, 'confirm')
      .mockReturnValue(true);
    const existingClient = lookupClient({
      id: 'client-existing',
      name: 'Existing Client',
      phone: '+380635567090',
    });
    const usedDevice = clientDevice({
      id: 'device-used',
      clientId: existingClient.id,
      clientName: existingClient.name,
      clientPhone: existingClient.phone,
      name: 'Used laptop',
      canRemove: false,
      usageCount: 2,
    });
    getClientsMock.mockResolvedValue([existingClient]);
    getClientHistoryMock.mockImplementation(async () =>
      emptyClientHistory(existingClient),
    );
    getClientDevicesMock.mockImplementation(async () => [usedDevice]);
    updateClientDeviceMock.mockImplementation(async () => ({
      ...usedDevice,
      isActive: false,
    }));

    renderCreateOrderCard('repair', vi.fn(), vi.fn(), [
      existingClient,
    ]);

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '0635567090' },
    });

    await waitFor(
      () => {
        expect(screen.getByText('Used laptop')).toBeInTheDocument();
      },
      { timeout: 3000 },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Unbind' }));

    await waitFor(() => {
      expect(updateClientDeviceMock).toHaveBeenCalledWith(
        'device-used',
        expect.objectContaining({
          isActive: false,
          name: 'Used laptop',
        }),
      );
    });
    expect(screen.queryByText('Used laptop')).not.toBeInTheDocument();
    confirmSpy.mockRestore();
  });

  it('renders repair device suggestions as a compact selectable list', async () => {
    getClientDevicesMock.mockImplementation(async () => [
      clientDevice({
        id: 'coffee-1',
        name: 'Кавомашина Delonghi',
      }),
    ]);

    renderCreateOrderCard('repair');

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Enter device name'),
          {
            target: { value: 'кавома' },
          },
        ),
      () => {
        expect(getClientDevicesMock).toHaveBeenCalled();
        expect(
          screen.getByRole('option', {
            name: /Кавомашина Delonghi/i,
          }),
        ).toBeInTheDocument();
      },
    );

    const suggestion = screen.getByRole('option', {
      name: /Кавомашина Delonghi/i,
    });
    expect(suggestion).toHaveClass('create-device-suggestion-item');
    expect(
      suggestion.closest('.create-device-suggestions'),
    ).not.toBeNull();
    expect(
      suggestion.closest('.modal-suggestions-anchor'),
    ).not.toBeNull();

    fireEvent.click(suggestion);

    expect(
      screen.getByPlaceholderText('Enter device name'),
    ).toHaveValue('Кавомашина Delonghi');
  });

  it('dismisses device suggestions on outside click and reopens after an edit', async () => {
    getClientDevicesMock.mockImplementation(async () => [
      clientDevice({
        id: 'tv-32',
        name: 'Телевізор Samsung 32',
      }),
      clientDevice({
        id: 'tv-55',
        name: 'Телевізор Samsung 55',
      }),
    ]);

    renderCreateOrderCard('repair');

    const deviceInput = screen.getByPlaceholderText(
      'Enter device name',
    );
    await afterDebouncedInput(
      () =>
        fireEvent.change(deviceInput, {
          target: { value: 'Телевізор Samsung' },
        }),
      () => {
        expect(
          screen.getByRole('option', {
            name: /Телевізор Samsung 32/i,
          }),
        ).toBeInTheDocument();
      },
    );

    fireEvent.pointerDown(screen.getByText('Issue from client'));

    expect(
      screen.queryByRole('option', { name: /Телевізор Samsung 32/i }),
    ).not.toBeInTheDocument();
    expect(deviceInput).toHaveValue('Телевізор Samsung');

    fireEvent.pointerDown(deviceInput);
    expect(
      screen.queryByRole('option', { name: /Телевізор Samsung 32/i }),
    ).not.toBeInTheDocument();

    await afterDebouncedInput(
      () =>
        fireEvent.change(deviceInput, {
          target: { value: 'Телевізор Samsung ' },
        }),
      () => {
        expect(
          screen.getByRole('option', {
            name: /Телевізор Samsung 32/i,
          }),
        ).toBeInTheDocument();
      },
    );
  });

  it('does not suggest devices that only match via clientName', async () => {
    getClientDevicesMock.mockImplementation(async () => [
      clientDevice({
        id: 'stabilizer',
        name: 'Стабілізатор напруги',
        clientName: 'Светлана НВЧ піч Delfa',
        serialNumber: '',
      }),
      clientDevice({
        id: 'microwave',
        name: 'НВЧ піч Delfa',
        clientName: 'Светлана',
      }),
    ]);

    renderCreateOrderCard('repair');

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Enter device name'),
          {
            target: { value: 'НВЧ піч Delfa' },
          },
        ),
      () => {
        expect(getClientDevicesMock).toHaveBeenCalled();
      },
    );

    expect(
      screen.queryByText('Стабілізатор напруги'),
    ).not.toBeInTheDocument();
    // Exact name match is treated as existing device, not listed as suggestion.
    expect(
      screen.queryByRole('button', { name: /НВЧ піч Delfa/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/found existing device/i),
    ).toBeInTheDocument();
  });

  it('searches Clients goods globally even when a client is selected', async () => {
    const existingClient = lookupClient({
      id: 'client-selected',
      name: 'Selected Client',
      phone: '+380635567090',
    });
    getClientsMock.mockResolvedValue([existingClient]);
    getClientHistoryMock.mockImplementation(async () =>
      emptyClientHistory(existingClient),
    );
    // Full Clients goods list includes both selected client's own device and other client's coffee machine.
    getClientDevicesMock.mockImplementation(async (query = '') => {
      if (query) return [];
      return [
        clientDevice({
          id: 'own-phone',
          clientId: existingClient.id,
          clientName: existingClient.name,
          name: 'Phone Samsung',
        }),
        clientDevice({
          id: 'other-coffee',
          clientId: 'client-other',
          clientName: 'Other Client',
          name: 'Кавомашина Delonghi',
        }),
      ];
    });

    renderCreateOrderCard('repair', vi.fn(), vi.fn(), [
      existingClient,
    ]);

    fireEvent.change(screen.getByPlaceholderText('+380'), {
      target: { value: '0635567090' },
    });

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Full name')).toHaveValue(
        'Selected Client',
      );
    });

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Enter device name'),
          {
            target: { value: 'кавомашина' },
          },
        ),
      () => {
        expect(
          screen.getByRole('option', {
            name: /Кавомашина Delonghi/i,
          }),
        ).toBeInTheDocument();
      },
    );

    expect(
      screen.queryByText('Other Client'),
    ).not.toBeInTheDocument();
  });

  it('shows all matching Clients goods from full list without using ?query= and hides only exact match', async () => {
    const evo = clientDevice({
      id: 'evo',
      name: 'Кавомашина Delonghi Magnifica Evo',
    });
    const magnifica = clientDevice({
      id: 'magnifica',
      name: 'Кавомашина Delonghi Magnifica',
    });
    const sCapuccino = clientDevice({
      id: 's-capuccino',
      name: 'Кавомашина Delonghi Magnifica S Capuccino',
    });
    const s = clientDevice({
      id: 's',
      name: 'Кавомашина Delonghi Magnifica S',
    });
    const start = clientDevice({
      id: 'start',
      name: 'Кавомашина Delonghi Magnifica Start',
    });
    const plus = clientDevice({
      id: 'plus',
      name: 'Кавомашина Delonghi Magnifica Plus',
    });

    getClientDevicesMock.mockImplementation(async (query = '') => {
      if (query) {
        return [evo];
      }
      return [evo, magnifica, sCapuccino, s, start, plus];
    });

    renderCreateOrderCard('repair');

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Enter device name'),
          {
            target: { value: 'Кавомашина Delonghi Magnifica' },
          },
        ),
      () => {
        expect(
          screen.getByRole('option', {
            name: 'Кавомашина Delonghi Magnifica Evo',
          }),
        ).toBeInTheDocument();
      },
    );

    expect(getClientDevicesMock).toHaveBeenCalledWith('');
    expect(getClientDevicesMock).not.toHaveBeenCalledWith(
      'Кавомашина Delonghi Magnifica',
    );
    expect(
      screen.getByRole('option', {
        name: 'Кавомашина Delonghi Magnifica S Capuccino',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', {
        name: 'Кавомашина Delonghi Magnifica S',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', {
        name: 'Кавомашина Delonghi Magnifica Start',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', {
        name: 'Кавомашина Delonghi Magnifica Plus',
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('option', {
        name: 'Кавомашина Delonghi Magnifica',
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/found existing device/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create new' })).toBeDisabled();
  });

  it('keeps services section collapsed by default on sales tab', () => {
    renderCreateOrderCard('sale');

    expect(
      screen.getByRole('button', { name: /Services/i }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('button', { name: 'Add service' }),
    ).not.toBeInTheDocument();
  });

  it('shows catalog suggestions when searching by product name', async () => {
    renderCreateOrderCard(
      'sale',
      vi.fn(async () => null),
      vi.fn(),
      [],
      {
        catalogProducts: [
          {
            id: 'catalog-1',
            name: 'iPhone 14',
            note: 'Catalog note',
            isActive: true,
            sourceTags: [],
            lastSeenAt: '2026-01-01T00:00:00.000Z',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    );

    await afterDebouncedInput(
      () =>
        fireEvent.change(
          screen.getByPlaceholderText('Name, serial or article'),
          {
            target: { value: 'iPhone' },
          },
        ),
      () => {
        expect(
          screen.getByRole('button', { name: /iPhone 14/i }),
        ).toBeInTheDocument();
        expect(screen.getByText(/Catalog note/)).toBeInTheDocument();
      },
    );
  });

  it('dismisses sale product suggestions on outside click and keeps the typed name', async () => {
    renderCreateOrderCard(
      'sale',
      vi.fn(async () => null),
      vi.fn(),
      [],
      {
        catalogProducts: [
          {
            id: 'catalog-1',
            name: 'iPhone 14',
            note: 'Catalog note',
            isActive: true,
            sourceTags: [],
            lastSeenAt: '2026-01-01T00:00:00.000Z',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    );

    const productInput = screen.getByPlaceholderText(
      'Name, serial or article',
    );
    await afterDebouncedInput(
      () =>
        fireEvent.change(productInput, {
          target: { value: 'iPhone' },
        }),
      () => {
        expect(
          screen.getByRole('button', { name: /iPhone 14/i }),
        ).toBeInTheDocument();
      },
    );

    fireEvent.pointerDown(screen.getByPlaceholderText('Sale notes'));

    expect(
      screen.queryByRole('button', { name: /iPhone 14/i }),
    ).not.toBeInTheDocument();
    expect(productInput).toHaveValue('iPhone');
  });

  it('adds multiple services to the save payload', async () => {
    const onSave = vi.fn(async () => null);
    getServiceCatalogItemsMock.mockImplementation(
      async (query = '') => {
        if (query.toLowerCase().includes('clean')) {
          return [
            {
              id: 'service-1',
              name: 'Screen cleaning',
              price: 150,
              salePriceOptions: [150],
              note: '',
              isActive: true,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ];
        }
        if (query.toLowerCase().includes('diag')) {
          return [
            {
              id: 'service-2',
              name: 'Diagnostics',
              price: 300,
              salePriceOptions: [300],
              note: '',
              isActive: true,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ];
        }
        return [];
      },
    );

    renderCreateOrderCard('sale', onSave);

    fireEvent.click(
      screen.getByRole('button', { name: /Services/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByPlaceholderText('Add service'),
      ).toBeInTheDocument();
    });

    await afterDebouncedInput(
      () => {
        fireEvent.change(screen.getByPlaceholderText('Add service'), {
          target: { value: 'Screen cleaning' },
        });
      },
      () => {
        expect(getServiceCatalogItemsMock).toHaveBeenCalled();
        expect(
          screen.getByText('Screen cleaning'),
        ).toBeInTheDocument();
      },
    );

    fireEvent.click(screen.getByText('Screen cleaning'));
    fireEvent.click(
      document.querySelector('.create-order-add-service-button')!,
    );

    await afterDebouncedInput(
      () => {
        fireEvent.change(screen.getByPlaceholderText('Add service'), {
          target: { value: 'Diagnostics' },
        });
      },
      () => {
        expect(screen.getByText('Diagnostics')).toBeInTheDocument();
      },
    );

    fireEvent.click(screen.getByText('Diagnostics'));
    fireEvent.click(
      document.querySelector('.create-order-add-service-button')!,
    );

    fireEvent.change(
      screen.getByPlaceholderText('Name, serial or article'),
      {
        target: { value: 'Manual product line' },
      },
    );
    const priceInputs = screen.getAllByPlaceholderText('0');
    fireEvent.change(priceInputs[0]!, {
      target: { value: '1200' },
    });

    fireEvent.click(screen.getByText('Save order'));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalled();
    });

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        saleServiceItems: [
          expect.objectContaining({
            serviceId: 'service-1',
            name: 'Screen cleaning',
            price: '150',
          }),
          expect.objectContaining({
            serviceId: 'service-2',
            name: 'Diagnostics',
            price: '300',
          }),
        ],
      }),
    );
  });

  it('attaches catalog id when adding an exact suggestion without clicking it', async () => {
    const onSave = vi.fn(async () => null);
    getServiceCatalogItemsMock.mockImplementation(
      async (query = '') => {
        if (query.toLowerCase().includes('clean')) {
          return [
            {
              id: 'service-1',
              name: 'Screen cleaning',
              price: 150,
              salePriceOptions: [150],
              note: '',
              isActive: true,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ];
        }
        return [];
      },
    );

    renderCreateOrderCard('sale', onSave);

    fireEvent.click(
      screen.getByRole('button', { name: /Services/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByPlaceholderText('Add service'),
      ).toBeInTheDocument();
    });

    await afterDebouncedInput(
      () => {
        fireEvent.change(screen.getByPlaceholderText('Add service'), {
          target: { value: 'screen cleaning' },
        });
      },
      () => {
        expect(
          screen.getByText('Screen cleaning'),
        ).toBeInTheDocument();
      },
    );

    fireEvent.click(
      document.querySelector('.create-order-add-service-button')!,
    );
    fireEvent.click(screen.getByText('Save order'));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalled();
    });

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        saleServiceItems: [
          expect.objectContaining({
            serviceId: 'service-1',
            name: 'screen cleaning',
          }),
        ],
      }),
    );
  });

  it('saves a service-only sales order without product lines', async () => {
    const onSave = vi.fn(async () => null);
    getServiceCatalogItemsMock.mockImplementation(
      async (query = '') => {
        if (query.toLowerCase().includes('clean')) {
          return [
            {
              id: 'service-1',
              name: 'Screen cleaning',
              price: 150,
              salePriceOptions: [150],
              note: '',
              isActive: true,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ];
        }
        return [];
      },
    );

    renderCreateOrderCard('sale', onSave);

    fireEvent.click(
      screen.getByRole('button', { name: /Services/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByPlaceholderText('Add service'),
      ).toBeInTheDocument();
    });

    await afterDebouncedInput(
      () => {
        fireEvent.change(screen.getByPlaceholderText('Add service'), {
          target: { value: 'Screen cleaning' },
        });
      },
      () => {
        expect(
          screen.getByText('Screen cleaning'),
        ).toBeInTheDocument();
      },
    );

    fireEvent.click(screen.getByText('Screen cleaning'));
    fireEvent.click(
      document.querySelector('.create-order-add-service-button')!,
    );
    fireEvent.click(screen.getByText('Save order'));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalled();
    });

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceTab: 'sale',
        saleItems: [],
        saleServiceItems: [
          expect.objectContaining({
            serviceId: 'service-1',
            name: 'Screen cleaning',
            price: '150',
          }),
        ],
      }),
    );
  });

  it('shows retail/wholesale 1/2 toggles when selecting a catalog service with wholesale prices', async () => {
    getServiceCatalogItemsMock.mockImplementation(
      async (query = '') => {
        if (query.toLowerCase().includes('diag')) {
          return [
            {
              id: 'service-1',
              name: 'Diagnostics',
              price: 200,
              salePriceOptions: [150, 100],
              note: '',
              isActive: true,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ];
        }
        return [];
      },
    );

    renderCreateOrderCard('sale');
    fireEvent.click(
      screen.getByRole('button', { name: /Services/i }),
    );

    await afterDebouncedInput(
      () => {
        fireEvent.change(screen.getByPlaceholderText('Add service'), {
          target: { value: 'Diag' },
        });
      },
      () => {
        expect(
          screen.getByRole('button', { name: /Diagnostics/i }),
        ).toBeInTheDocument();
      },
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Diagnostics/i }),
    );

    const servicesSection = document.querySelector(
      '.create-order-sale-services-section',
    );
    expect(servicesSection).toBeTruthy();
    const services = within(servicesSection as HTMLElement);
    expect(services.getByDisplayValue('200')).toBeInTheDocument();
    expect(
      services.getByRole('button', { name: 'Retail' }),
    ).toBeInTheDocument();
    expect(
      services.getByRole('button', { name: 'Wholesale 1' }),
    ).toBeInTheDocument();
    expect(
      services.getByRole('button', { name: 'Wholesale 2' }),
    ).toBeInTheDocument();

    fireEvent.click(
      services.getByRole('button', { name: 'Wholesale 1' }),
    );
    expect(services.getByDisplayValue('150')).toBeInTheDocument();

    fireEvent.click(
      services.getByRole('button', { name: 'Wholesale 2' }),
    );
    expect(services.getByDisplayValue('100')).toBeInTheDocument();
  });

  it('shows rapid sale button only on sales tab and opens modal', () => {
    const onRapidSale = vi.fn(async () => null);

    renderWithQueryClient(
      <CreateOrderCard
        isSaving={false}
        employees={[ownerEmployee]}
        currentEmployee={ownerEmployee}
        initialTab='repair'
        catalogProducts={[]}
        products={[product({})]}
        sales={[]}
        onClose={vi.fn()}
        onSave={vi.fn(async () => null)}
        onRapidSale={onRapidSale}
        onError={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole('button', { name: 'Rapid sale' }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Sales order' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Rapid sale' }),
    );
    expect(
      screen.getByRole('dialog', { name: 'Rapid sale' }),
    ).toBeInTheDocument();
  });

  it('excludes inactive employees from master suggestions', () => {
    const inactiveMaster: Employee = {
      ...ownerEmployee,
      id: 'master-inactive',
      name: 'Inactive Master',
      role: 'master',
      permissions: ['repairs.execute'],
      isActive: false,
    };
    const activeMaster: Employee = {
      ...ownerEmployee,
      id: 'master-active',
      name: 'Active Master',
      role: 'master',
      permissions: ['repairs.execute'],
      isActive: true,
    };

    render(
      <CreateOrderCard
        isSaving={false}
        employees={[ownerEmployee, inactiveMaster, activeMaster]}
        currentEmployee={ownerEmployee}
        initialTab='repair'
        catalogProducts={[]}
        products={[product({})]}
        sales={[]}
        clients={[]}
        onClose={vi.fn()}
        onSave={vi.fn(async () => null)}
        onError={vi.fn()}
        onOpenClientCard={vi.fn()}
      />,
    );

    const masterSelect = screen.getByLabelText('Master');
    const options = within(masterSelect).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Select master',
      'Owner',
      'Active Master',
    ]);
    expect(options.map((option) => option.textContent)).not.toContain(
      'Inactive Master',
    );
  });
});
