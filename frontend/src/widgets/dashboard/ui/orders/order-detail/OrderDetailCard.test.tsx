import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type { CatalogProduct } from '../../../../../entities/catalog-product';
import type { Employee } from '../../../../../entities/employee';
import * as clientDeviceApi from '../../../../../entities/client-device';
import type { ClientDevice } from '../../../../../entities/client-device';
import * as productApi from '../../../../../entities/product';
import type { Product } from '../../../../../entities/product';
import type { ServiceCatalogItem } from '../../../../../entities/service-catalog';
import { defaultPrintForms } from '../../../../../entities/settings';
import type { PrintForm } from '../../../../../entities/settings';
import type { Sale } from '../../../../../entities/sale';
import type { SupplierOrder } from '../../../../../entities/supplier-order';
import * as warehouseSettingsApi from '../../../../../entities/warehouse-settings';
import type { WarehouseSettings } from '../../../../../entities/warehouse-settings';
import { formatCurrency } from '../../../../../shared/lib/format';
import * as clipboard from '../../../../../shared/lib/clipboard';
import {
  OrderDetailCard,
  type OrderDetailCardProps,
} from './OrderDetailCard';
import {
  buildSupplierOrderLinkNote,
  orderDetailSectionsStorageKey,
  type OrderLineItem,
  type OrderStatus,
} from '../workspace/orders-workspace-shared';

const {
  getProductsMock,
  getClientDevicesMock,
  getWarehouseSettingsMock,
  getOccupiedSerialNumbersMock,
  getCashboxesMock,
  paySupplierOrderMock,
  issueSupplierOrderWithoutPaymentMock,
  getServiceCatalogItemsMock,
  createServiceCatalogItemMock,
  updateServiceCatalogItemMock,
} = vi.hoisted(() => ({
  getProductsMock: vi.fn(
    async (_query = ''): Promise<Product[]> => [],
  ),
  getClientDevicesMock: vi.fn(
    async (_query = ''): Promise<ClientDevice[]> => [],
  ),
  getWarehouseSettingsMock: vi.fn(),
  getOccupiedSerialNumbersMock: vi.fn(async () => ({
    occupied: [] as string[],
  })),
  getServiceCatalogItemsMock: vi.fn<
    (query?: string) => Promise<ServiceCatalogItem[]>
  >(async () => []),
  createServiceCatalogItemMock:
    vi.fn<(...args: unknown[]) => Promise<ServiceCatalogItem>>(),
  updateServiceCatalogItemMock: vi.fn(),
  getCashboxesMock: vi.fn(async () => [
    {
      id: 'cashbox-1',
      name: 'Main',
      balances: { UAH: 5000 },
      enabledCurrencies: { UAH: true },
      isDefault: true,
      isArchived: false,
      createdAt: '2026-06-09T09:00:00.000Z',
      updatedAt: '2026-06-09T09:00:00.000Z',
    },
  ]),
  paySupplierOrderMock: vi.fn(async () => undefined),
  issueSupplierOrderWithoutPaymentMock: vi.fn(async () => undefined),
}));

const { supplierOrderModalPrintForms } = vi.hoisted(() => ({
  supplierOrderModalPrintForms: [] as Array<{
    printForms: unknown;
    canTakeOnCharge: boolean;
  }>,
}));

// Records the print forms each SupplierOrderModal receives; renders the real modal.
vi.mock('../modals/SupplierOrderModal', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../modals/SupplierOrderModal')>();
  const RecordingSupplierOrderModal: typeof actual.SupplierOrderModal = (props) => {
    supplierOrderModalPrintForms.push({
      printForms: props.printForms,
      canTakeOnCharge: Boolean(props.onTakeOnCharge),
    });
    return <actual.SupplierOrderModal {...props} />;
  };
  return { ...actual, SupplierOrderModal: RecordingSupplierOrderModal };
});

vi.mock(
  '../../../../../entities/product/api/productApi',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../../../../entities/product')
      >();
    return {
      ...actual,
      getProducts: getProductsMock,
    };
  },
);

vi.mock(
  '../../../../../entities/sale/api/saleApi',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../../../../entities/sale')
      >();
    return {
      ...actual,
      getOccupiedSerialNumbers: getOccupiedSerialNumbersMock,
    };
  },
);

vi.mock(
  '../../../../../entities/client-device/api/clientDeviceApi',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../../../../entities/client-device')
      >();
    return {
      ...actual,
      getClientDevices: getClientDevicesMock,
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
      createServiceCatalogItem: createServiceCatalogItemMock,
      getServiceCatalogItems: getServiceCatalogItemsMock,
      updateServiceCatalogItem: updateServiceCatalogItemMock,
    };
  },
);

vi.mock(
  '../../../../../entities/supplier-order',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../../../../entities/supplier-order')
      >();
    return {
      ...actual,
      cancelSupplierOrder: vi.fn(),
      cancelSupplierOrderItem: vi.fn(),
      createSupplierOrder: vi.fn(),
      takeOnChargeSupplierOrder: vi.fn(),
      updateSupplierOrder: vi.fn(),
    };
  },
);

vi.mock(
  '../../../../../entities/supplier',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../../../../entities/supplier')
      >();
    return {
      ...actual,
      createSupplier: vi.fn(),
      getSuppliers: vi.fn(async () => []),
    };
  },
);

vi.mock('../../../../../entities/finance', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('../../../../../entities/finance')
    >();
  return {
    ...actual,
    getCashboxes: getCashboxesMock,
    paySupplierOrder: paySupplierOrderMock,
    issueSupplierOrderWithoutPayment:
      issueSupplierOrderWithoutPaymentMock,
    useFinancePolicyQuery: () => ({
      data: {
        serviceAuditEnabled: false,
        serviceProfitMode: 'full' as const,
        reportDefaults: {
          period: 'last30' as const,
          source: 'all' as const,
          showCharts: true,
          showTable: true,
        },
        version: 1,
        updatedById: null,
        updatedByName: null,
        updatedAt: null,
      },
      isLoading: false,
      isError: false,
    }),
  };
});

const now = '2026-06-09T09:00:00.000Z';
const PRODUCT_SEARCH_PLACEHOLDER = 'Name, serial or article';

const product = (patch: Partial<Product> = {}): Product => ({
  id: 'product-1',
  name: 'TerraE 30E INR18650 2900mAh',
  article: 'A000001',
  serialNumber: 'S000003',
  price: 70,
  salePriceOptions: [88],
  note: '',
  quantity: 1,
  reservedQuantity: 0,
  freeQuantity: 1,
  isInStock: true,
  purchasePlace: '',
  warehouseId: 'wh-main',
  purchaseDate: now,
  warrantyPeriod: 6,
  isActive: true,
  createdAt: now,
  updatedAt: now,
  ...patch,
});

const catalogProduct = (
  patch: Partial<CatalogProduct> = {},
): CatalogProduct => ({
  id: 'catalog-1',
  name: 'TerraE 30E INR18650 2900mAh',
  note: 'Battery model',
  isActive: true,
  usageCount: 0,
  sourceTags: [],
  lastSeenAt: now,
  createdAt: now,
  updatedAt: now,
  ...patch,
});

const clientDevice = (
  patch: Partial<ClientDevice> = {},
): ClientDevice => ({
  id: 'client-device-1',
  clientId: 'client-1',
  clientName: 'Client',
  clientPhone: '+380000000000',
  name: 'Coffee machine RZTK',
  serialNumber: '',
  note: '',
  source: 'repairOrder',
  isActive: true,
  canRemove: true,
  usageCount: 0,
  createdAt: now,
  updatedAt: now,
  ...patch,
});

const supplierOrder = (
  patch: Partial<SupplierOrder> = {},
): SupplierOrder => ({
  id: 'supplier-order-1',
  orderBaseId: 'SO-1',
  supplierId: 'supplier-1',
  supplierName: 'Supplier',
  deliveryDate: '2026-01-01',
  supplyType: 'standard',
  number: 'SO000001',
  note: '',
  createdBy: 'Admin',
  status: 'request',
  paymentStatus: 'pending',
  receiptStatus: 'new',
  total: 100,
  paid: 0,
  isFavorite: false,
  items: [
    {
      lineId: 'line-1',
      itemIndex: 0,
      productName: 'USB Cable',
      quantity: 1,
      price: 100,
    },
  ],
  createdAt: now,
  updatedAt: now,
  ...patch,
});

const sale = (patch: Partial<Sale> = {}): Sale => ({
  id: 'sale-1',
  recordNumber: 'R000001',
  saleDate: now,
  quantity: 1,
  salePrice: 0,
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
    status: 'ok',
  },
  product: {
    id: '',
    article: '',
    name: '',
    serialNumber: '',
  },
  manager: {
    id: 'employee-1',
    name: 'Manager',
    role: 'manager',
  },
  master: null,
  issuedBy: null,
  createdAt: now,
  updatedAt: now,
  ...patch,
});

const buildCardElement = ({
  printForms = defaultPrintForms,
  products = [product()],
  catalogProducts = [catalogProduct()],
  clientDevices = [],
  onAddLineItem = vi.fn(),
  onReplaceLineItem = vi.fn(),
  onUpdateLineItem = vi.fn(),
  onRemoveLineItem = vi.fn(),
  onDiscountChange = vi.fn(),
  onCreateClientDevice = vi.fn(async () => true),
  onUpdateClientDevice = vi.fn(async () => true),
  onDeleteClientDevice = vi.fn(async () => true),
  onSaveMainInfo = vi.fn(async () => undefined),
  onSaveUserNote = vi.fn(async () => undefined),
  onChangeKit = vi.fn(async () => undefined),
  onError = vi.fn(),
  canAddComment = true,
  isReadOnly = false,
  canCreateOrders = true,
  canManageSupplierOrders = true,
  canPaySupplierOrders = false,
  canIssueSupplierOrdersWithoutPayment = false,
  onCreateOrder = vi.fn(),
  onSupplierOrderCreated = vi.fn(async () => undefined),
  onSuccess = vi.fn(),
  comments = [],
  saleOverride,
  salesOverride,
  onOpenRelatedSale = vi.fn(),
  onOpenClientCard = vi.fn(),
  status,
  statusOptions,
  lineItems = [],
  paidAmount = 0,
  supplierOrders = [],
  employees = [],
  currentEmployee,
}: {
  printForms?: PrintForm[] | null;
  products?: Product[];
  catalogProducts?: CatalogProduct[];
  clientDevices?: ClientDevice[];
  onAddLineItem?: (
    item: Omit<OrderLineItem, 'id'>,
  ) => Promise<boolean> | void;
  onReplaceLineItem?: (
    itemId: string,
    itemIndex: number | undefined,
    nextItems: Omit<OrderLineItem, 'id'>[],
  ) => Promise<boolean> | void;
  onUpdateLineItem?: (
    itemId: string,
    itemIndex: number | undefined,
    patch: Partial<
      Pick<
        OrderLineItem,
        | 'name'
        | 'productId'
        | 'serviceId'
        | 'price'
        | 'quantity'
        | 'warrantyPeriod'
        | 'serialNumbers'
      >
    >,
  ) => Promise<boolean> | void;
  onRemoveLineItem?: (itemId: string, itemIndex?: number) => void;
  onDiscountChange?: (discount: {
    mode: 'percent' | 'amount';
    value: number;
  }) => void;
  onCreateClientDevice?: OrderDetailCardProps['onCreateClientDevice'];
  onUpdateClientDevice?: OrderDetailCardProps['onUpdateClientDevice'];
  onDeleteClientDevice?: OrderDetailCardProps['onDeleteClientDevice'];
  onSaveMainInfo?: OrderDetailCardProps['onSaveMainInfo'];
  onSaveUserNote?: OrderDetailCardProps['onSaveUserNote'];
  onChangeKit?: OrderDetailCardProps['onChangeKit'];
  onError?: (message: string) => void;
  canAddComment?: boolean;
  isReadOnly?: boolean;
  canCreateOrders?: boolean;
  canManageSupplierOrders?: boolean;
  canPaySupplierOrders?: boolean;
  canIssueSupplierOrdersWithoutPayment?: boolean;
  onCreateOrder?: () => void;
  onSupplierOrderCreated?: () => Promise<void>;
  onSuccess?: (message: string) => void;
  comments?: Array<{
    id: string;
    kind?: 'manual' | 'system';
    author: string;
    message: string;
    createdAt: string;
  }>;
  saleOverride?: Partial<Sale>;
  salesOverride?: Sale[];
  onOpenRelatedSale?: (sale: Sale) => void;
  onOpenClientCard?: () => void;
  status?: OrderStatus;
  statusOptions?: Array<{ key: OrderStatus; labelKey: string }>;
  lineItems?: OrderLineItem[];
  paidAmount?: number;
  supplierOrders?: SupplierOrder[];
  employees?: OrderDetailCardProps['employees'];
  currentEmployee?: OrderDetailCardProps['currentEmployee'];
} = {}) => {
  const cardSale = sale(saleOverride);
  const cardStatus = status ?? (cardSale.status as OrderStatus);
  return (
    <OrderDetailCard
      sale={cardSale}
      sales={salesOverride ?? [cardSale]}
      supplierOrders={supplierOrders}
      employees={employees}
      currentEmployee={currentEmployee}
      status={cardStatus}
      statusOptions={
        statusOptions ?? [
          { key: cardStatus, labelKey: 'orders.status.repair.new' },
        ]
      }
      comments={comments}
      lineItems={lineItems}
      products={products}
      printForms={printForms}
      clientDevices={clientDevices}
      catalogProducts={catalogProducts}
      paidAmount={paidAmount}
      isReadOnly={isReadOnly}
      canAddComment={canAddComment}
      canAcceptPayment={true}
      canRefundPayment={true}
      canCreateOrders={canCreateOrders}
      canManageSupplierOrders={canManageSupplierOrders}
      canPaySupplierOrders={canPaySupplierOrders}
      canIssueSupplierOrdersWithoutPayment={
        canIssueSupplierOrdersWithoutPayment
      }
      onCreateOrder={onCreateOrder}
      createOrderHref='/?page=orders&ordersTab=orders&createOrder=repair'
      onClose={vi.fn()}
      onAddComment={vi.fn()}
      onAddLineItem={onAddLineItem}
      onReplaceLineItem={onReplaceLineItem}
      onRemoveLineItem={onRemoveLineItem}
      onUpdateLineItem={onUpdateLineItem}
      onReturnLineItem={vi.fn()}
      onOpenRelatedSale={onOpenRelatedSale}
      onAcceptPayment={vi.fn()}
      onOpenPrint={vi.fn()}
      onRefundPayment={vi.fn()}
      onDiscountChange={onDiscountChange}
      onOpenClientCard={onOpenClientCard}
      onSupplierOrderCreated={onSupplierOrderCreated}
      onCreateClientDevice={onCreateClientDevice}
      onUpdateClientDevice={onUpdateClientDevice}
      onDeleteClientDevice={onDeleteClientDevice}
      onUpdateProductModel={vi.fn(async () => true)}
      onError={onError}
      onSuccess={onSuccess}
      onSaveMainInfo={onSaveMainInfo}
      onSaveUserNote={onSaveUserNote}
      onChangeKit={onChangeKit}
    />
  );
};

const renderCard = (
  options: Parameters<typeof buildCardElement>[0] = {},
) => {
  const {
    onCreateClientDevice = vi.fn(async () => true),
    onOpenRelatedSale = vi.fn(),
    onSaveMainInfo = vi.fn(async () => undefined),
  } = options;
  const result = render(buildCardElement(options));
  return {
    ...result,
    onCreateClientDevice,
    onOpenRelatedSale,
    onSaveMainInfo,
  };
};

const warehouseSettingsFixture: WarehouseSettings = {
  id: 'warehouse-settings-test',
  serviceCenters: [
    {
      id: 'sc-1',
      name: 'Main service center',
      color: '#336699',
      address: '',
      phone: '',
    },
  ],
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
    {
      id: 'wh-second',
      name: 'Second warehouse',
      isActive: true,
      serviceCenterId: 'sc-1',
      receiptAddress: '',
      receiptPhone: '',
      locations: [{ id: 'loc-2', name: 'Shelf B' }],
    },
  ],
  administrators: [],
  createdAt: '2026-06-09T00:00:00.000Z',
  updatedAt: '2026-06-09T00:00:00.000Z',
};

const restoreApiMocks = () => {
  getClientDevicesMock.mockImplementation(async () => []);
  getProductsMock.mockImplementation(async () => []);
  getOccupiedSerialNumbersMock.mockImplementation(async () => ({
    occupied: [],
  }));
  getServiceCatalogItemsMock.mockImplementation(async () => []);
  createServiceCatalogItemMock.mockReset();
  updateServiceCatalogItemMock.mockReset();
  getWarehouseSettingsMock.mockImplementation(
    async () => warehouseSettingsFixture,
  );
  vi.spyOn(productApi, 'getProducts').mockImplementation(
    (query = '') => getProductsMock(query),
  );
  vi.spyOn(clientDeviceApi, 'getClientDevices').mockImplementation(
    (query = '') => getClientDevicesMock(query),
  );
  vi.spyOn(
    warehouseSettingsApi,
    'getWarehouseSettings',
  ).mockImplementation(async () => warehouseSettingsFixture);
};

const createMatchMedia = (matches: boolean) =>
  vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('max-width: 1024px') ? matches : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));

beforeEach(() => {
  vi.useRealTimers();
  restoreApiMocks();
  window.matchMedia = createMatchMedia(false);
});

afterEach(() => {
  cleanup();
  getProductsMock.mockClear();
  getOccupiedSerialNumbersMock.mockClear();
  getClientDevicesMock.mockClear();
  getWarehouseSettingsMock.mockClear();
  getCashboxesMock.mockClear();
  paySupplierOrderMock.mockClear();
  issueSupplierOrderWithoutPaymentMock.mockClear();
  getServiceCatalogItemsMock.mockClear();
  createServiceCatalogItemMock.mockClear();
  updateServiceCatalogItemMock.mockClear();
  vi.useRealTimers();
  window.localStorage.clear();
  document.body.style.overflow = '';
  document.documentElement.style.overflow = '';
});

const waitForSerialBindModal = async () => {
  const modal = await screen.findByRole('dialog', {
    name: /bind serial numbers/i,
  });
  await waitFor(() => {
    expect(within(modal).getByLabelText('Warehouse')).toHaveValue(
      'wh-main',
    );
  });
  return modal;
};

describe('OrderDetailCard create order header action', () => {
  it('shows create order button and calls onCreateOrder when clicked', () => {
    const onCreateOrder = vi.fn();
    renderCard({ onCreateOrder });

    const createOrderButton = screen.getByRole('link', {
      name: 'Create order',
    });
    expect(createOrderButton).toBeInTheDocument();
    expect(createOrderButton).toHaveAttribute(
      'href',
      '/?page=orders&ordersTab=orders&createOrder=repair',
    );

    fireEvent.click(createOrderButton);
    expect(onCreateOrder).toHaveBeenCalledTimes(1);
  });

  it('renders disabled create order button when permission is missing', () => {
    renderCard({ canCreateOrders: false });

    const createOrderButton = screen.getByRole('link', {
      name: 'Create order',
    });
    expect(createOrderButton).toHaveClass(
      'orders-create-button-disabled',
    );
    expect(createOrderButton).toHaveAttribute('href', '#');
    expect(createOrderButton).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});

describe('OrderDetailCard hover copy', () => {
  afterEach(() => vi.restoreAllMocks());

  const field = (label: string) =>
    screen.getByText(label, { selector: '.order-detail-list dt', exact: true })
      .parentElement!;

  const copyFixture: Partial<Sale> = {
    recordNumber: 'r001311',
    client: { id: 'client-1', name: ' Ada Client ', phone: '+380991112233', status: 'ok' },
    product: { id: 'device-1', name: ' Full device model name ', serialNumber: ' SN-123 ', article: '' },
    manager: { id: 'manager-1', name: ' Manager Name ', role: 'manager' },
    issuedBy: { id: 'issuer-1', name: ' Issuer Name ', role: 'manager' },
  };

  describe.each(['repair', 'sale'] as const)('%s card', (kind) => {
    it.each([false, true])('copies each requested value with read-only=%s', async (isReadOnly) => {
      const copySpy = vi.spyOn(clipboard, 'copyTextToClipboard').mockResolvedValue(true);
      const onOpenClientCard = vi.fn();
      const onSaveMainInfo = vi.fn(async () => undefined);
      renderCard({
        saleOverride: { ...copyFixture, kind },
        isReadOnly,
        onOpenClientCard,
        onSaveMainInfo,
      });

      const targets: Array<[HTMLElement, string]> = [
        [screen.getByRole('heading', { name: 'r001311' }), 'r001311'],
        [field('Client'), 'Ada Client'],
        [field('Phone'), '+380991112233'],
        [field(kind === 'repair' ? 'Manager' : 'Created order'), 'Manager Name'],
        [field(kind === 'repair' ? 'Issued' : 'Issued order'), 'Issuer Name'],
      ];
      if (kind === 'repair') {
        targets.push([field('Device'), 'Full device model name'], [field('S/N'), 'SN-123']);
        expect(screen.getByLabelText('Change device')).toHaveProperty('disabled', isReadOnly);
        expect(within(field('Master')).queryByRole('button', { name: 'Copy' })).toBeNull();
      }
      expect(within(field('Created')).queryByRole('button', { name: 'Copy' })).toBeNull();

      for (const [target, expected] of targets) {
        fireEvent.click(within(target).getByRole('button', { name: 'Copy' }));
        await waitFor(() => expect(copySpy).toHaveBeenLastCalledWith(expected));
      }
      expect(onOpenClientCard).not.toHaveBeenCalled();
      expect(onSaveMainInfo).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).toBeNull();

      const phone = within(field('Phone')).getByRole('link', { name: '099 111 22 33' });
      expect(phone).toHaveAttribute('href', 'tel:0991112233');
      fireEvent.click(screen.getByRole('button', { name: 'Ada Client' }));
      expect(onOpenClientCard).toHaveBeenCalledTimes(1);
      expect(copySpy).toHaveBeenCalledTimes(targets.length);
    });

    it.each([
      ['+38 (063) 556-70-90', 'tel:0635567090'],
      ['380635567090', 'tel:0635567090'],
      ['063 556 70 90', 'tel:0635567090'],
      ['+48 (123) 456-789', 'tel:+48123456789'],
    ])('dials %j without changing its clipboard value', async (phone, href) => {
      const copySpy = vi.spyOn(clipboard, 'copyTextToClipboard').mockResolvedValue(true);
      renderCard({
        saleOverride: {
          ...copyFixture,
          kind,
          client: { id: 'client-1', name: 'Ada Client', phone, status: 'ok' },
        },
      });
      const phoneField = field('Phone');
      expect(within(phoneField).getByRole('link')).toHaveAttribute('href', href);
      fireEvent.click(within(phoneField).getByRole('button', { name: 'Copy' }));
      await waitFor(() => expect(copySpy).toHaveBeenCalledWith(phone));
    });

    it.each(['', '   ', '-', '—', 'r------'])('omits copy controls and phone links for placeholder %j', (empty) => {
      renderCard({
        saleOverride: {
          kind,
          recordNumber: empty,
          client: { id: 'client-1', name: empty, phone: empty, status: 'ok' },
          product: { id: '', name: empty, serialNumber: empty, article: '' },
          manager: { id: 'manager-1', name: empty, role: 'manager' },
          issuedBy: { id: 'issuer-1', name: empty, role: 'manager' },
        },
      });
      const card = screen.getByRole('article', { name: kind === 'repair' ? 'Order card' : 'Sale card' });
      expect(within(card).queryByRole('button', { name: 'Copy' })).toBeNull();
      expect(within(field('Phone')).queryByRole('link')).toBeNull();
      expect(screen.getByRole('heading', { name: 'r------' })).toBeInTheDocument();
    });
  });

  it('copies stored client data in an opened rapid sale', async () => {
    const copySpy = vi.spyOn(clipboard, 'copyTextToClipboard').mockResolvedValue(true);
    renderCard({ saleOverride: { ...copyFixture, isRapidSale: true } });
    fireEvent.click(within(field('Client')).getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(copySpy).toHaveBeenCalledWith('Ada Client'));
  });

  it.each(['name', 'Change'])('keeps the device %s action separate from copying', (action) => {
    const copySpy = vi.spyOn(clipboard, 'copyTextToClipboard').mockResolvedValue(true);
    renderCard({ saleOverride: { ...copyFixture, kind: 'repair' } });
    fireEvent.click(action === 'name'
      ? screen.getByLabelText('Change device')
      : within(field('Device')).getByRole('button', { name: 'Change' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(copySpy).not.toHaveBeenCalled();
  });

  it('copies the unsaved device draft and stops offering the cleared serial', async () => {
    const copySpy = vi.spyOn(clipboard, 'copyTextToClipboard').mockResolvedValue(true);
    const onSaveMainInfo = vi.fn(async () => undefined);
    renderCard({
      saleOverride: { ...copyFixture, kind: 'repair' },
      clientDevices: [clientDevice({ name: 'Replacement tablet' })],
      onSaveMainInfo,
    });
    fireEvent.click(screen.getByLabelText('Change device'));
    fireEvent.click(screen.getByLabelText('Clear S/N for this order'));
    fireEvent.click(screen.getByRole('button', { name: /Replacement tablet/ }));

    fireEvent.click(within(field('Device')).getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(copySpy).toHaveBeenCalledWith('Replacement tablet'));
    expect(within(field('S/N')).queryByRole('button', { name: 'Copy' })).toBeNull();
    expect(field('S/N')).toHaveTextContent('-');
    expect(onSaveMainInfo).not.toHaveBeenCalled();
    expect(screen.getByText('Save changes')).toBeInTheDocument();
  });
});

describe('OrderDetailCard repair device replacement', () => {
  const repairSale: Partial<Sale> = {
    kind: 'repair',
    status: 'new',
    product: {
      id: 'device-snapshot',
      article: '',
      name: 'Old device',
      serialNumber: 'SN-OLD',
    },
  };

  it('syncs the displayed device name when the sale snapshot is refreshed', () => {
    const { rerender } = renderCard({ saleOverride: repairSale });

    expect(screen.getByLabelText('Change device')).toHaveTextContent(
      'Old device',
    );

    rerender(
      buildCardElement({
        saleOverride: {
          ...repairSale,
          product: {
            id: 'device-snapshot',
            article: '',
            name: 'Correct device',
            serialNumber: 'SN-OLD',
          },
        },
      }),
    );

    expect(screen.getByLabelText('Change device')).toHaveTextContent(
      'Correct device',
    );
  });

  it('shows the device change action only for repair orders', () => {
    renderCard({ saleOverride: repairSale });

    expect(
      screen.getByLabelText('Change device'),
    ).toBeInTheDocument();

    cleanup();
    renderCard();

    expect(
      screen.queryByLabelText('Change device'),
    ).not.toBeInTheDocument();
  });

  it('lists only active devices for the current client', () => {
    renderCard({
      saleOverride: repairSale,
      clientDevices: [
        clientDevice({ id: 'active-1', name: 'Espresso machine' }),
        clientDevice({
          id: 'inactive-1',
          name: 'Inactive grinder',
          isActive: false,
        }),
        clientDevice({
          id: 'other-client',
          clientId: 'client-2',
          name: 'Other client phone',
        }),
      ],
    });

    fireEvent.click(screen.getByLabelText('Change device'));

    expect(screen.getByText('Espresso machine')).toBeInTheDocument();
    expect(
      screen.queryByText('Inactive grinder'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Other client phone'),
    ).not.toBeInTheDocument();
  });

  it('finds active devices through the same lookup used by create order', async () => {
    const lookupDevice = clientDevice({
      id: 'lookup-device',
      clientId: 'another-client',
      name: 'Lookup RZTK coffee machine',
    });
    getClientDevicesMock.mockImplementation(async (query = '') =>
      query.trim().length >= 2 ? [lookupDevice] : [],
    );
    renderCard({
      saleOverride: repairSale,
      clientDevices: [],
    });

    fireEvent.click(screen.getByLabelText('Change device'));
    fireEvent.change(
      screen.getByPlaceholderText('Search client devices'),
      {
        target: { value: 'Lookup RZTK coffee machine' },
      },
    );

    expect(
      await screen.findByRole(
        'button',
        {
          name: /Lookup RZTK coffee machine/,
        },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
    expect(getClientDevicesMock).toHaveBeenCalledWith(
      'Lookup RZTK coffee machine',
    );
  });

  it('selects an existing client device and saves it as order main info', async () => {
    const onSaveMainInfo = vi.fn(async () => undefined);
    renderCard({
      saleOverride: repairSale,
      clientDevices: [
        clientDevice({ id: 'device-new', name: 'New client laptop' }),
      ],
      onSaveMainInfo,
    });

    fireEvent.click(screen.getByLabelText('Change device'));
    fireEvent.click(
      screen.getByRole('button', { name: /New client laptop/ }),
    );
    fireEvent.click(screen.getByText('Save changes'));

    await waitFor(() => {
      expect(onSaveMainInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          deviceName: 'New client laptop',
          serialNumber: 'SN-OLD',
        }),
      );
    });
  });

  it('unbinds a removable client device without applying it to the order draft', async () => {
    const confirmSpy = vi
      .spyOn(window, 'confirm')
      .mockReturnValue(true);
    const onDeleteClientDevice = vi.fn(async () => true);
    const onSaveMainInfo = vi.fn(async () => undefined);
    renderCard({
      saleOverride: repairSale,
      clientDevices: [
        clientDevice({ id: 'device-new', name: 'New client laptop' }),
      ],
      onDeleteClientDevice,
      onSaveMainInfo,
    });

    fireEvent.click(screen.getByLabelText('Change device'));
    fireEvent.click(screen.getByRole('button', { name: 'Unbind' }));

    await waitFor(() => {
      expect(onDeleteClientDevice).toHaveBeenCalledWith('device-new');
    });
    expect(onSaveMainInfo).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('deactivates a used client device when unbind is confirmed', async () => {
    const confirmSpy = vi
      .spyOn(window, 'confirm')
      .mockReturnValue(true);
    const onUpdateClientDevice = vi.fn(async () => true);
    renderCard({
      saleOverride: repairSale,
      clientDevices: [
        clientDevice({
          id: 'device-used',
          name: 'Used laptop',
          canRemove: false,
          usageCount: 2,
        }),
      ],
      onUpdateClientDevice,
    });

    fireEvent.click(screen.getByLabelText('Change device'));
    fireEvent.click(screen.getByRole('button', { name: 'Unbind' }));

    await waitFor(() => {
      expect(onUpdateClientDevice).toHaveBeenCalledWith(
        'device-used',
        expect.objectContaining({
          isActive: false,
          name: 'Used laptop',
        }),
      );
    });
    confirmSpy.mockRestore();
  });

  it('creates a new client device and applies it to the order draft', async () => {
    const onCreateClientDevice = vi.fn(async () => true);
    const onSaveMainInfo = vi.fn(async () => undefined);
    renderCard({
      saleOverride: repairSale,
      onCreateClientDevice,
      onSaveMainInfo,
    });

    fireEvent.click(screen.getByLabelText('Change device'));
    fireEvent.change(screen.getByPlaceholderText('Device name'), {
      target: { value: 'Brand new kettle' },
    });
    fireEvent.click(screen.getByText('Create and apply'));
    fireEvent.click(await screen.findByText('Save changes'));

    expect(onCreateClientDevice).toHaveBeenCalledWith(
      expect.objectContaining({
        clientId: 'client-1',
        clientName: 'Client',
        clientPhone: '+380000000000',
        name: 'Brand new kettle',
        serialNumber: '',
        source: 'repairOrder',
        isActive: true,
      }),
    );
    expect(onSaveMainInfo).toHaveBeenCalledWith(
      expect.objectContaining({
        deviceName: 'Brand new kettle',
        serialNumber: 'SN-OLD',
      }),
    );
  });

  it('clears order serial only when the modal checkbox is enabled', async () => {
    const onSaveMainInfo = vi.fn(async () => undefined);
    renderCard({
      saleOverride: repairSale,
      clientDevices: [
        clientDevice({
          id: 'device-new',
          name: 'Replacement tablet',
        }),
      ],
      onSaveMainInfo,
    });

    fireEvent.click(screen.getByLabelText('Change device'));
    fireEvent.click(
      screen.getByLabelText('Clear S/N for this order'),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Replacement tablet/ }),
    );
    fireEvent.click(screen.getByText('Save changes'));

    await waitFor(() => {
      expect(onSaveMainInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          deviceName: 'Replacement tablet',
          serialNumber: '',
        }),
      );
    });
  });

  it('renders long device names inside the change control', () => {
    renderCard({
      saleOverride: {
        ...repairSale,
        product: {
          id: 'long-device',
          article: '',
          name: 'Very long customer device name with additional model details and color',
          serialNumber: '',
        },
      },
    });

    expect(screen.getByLabelText('Change device')).toHaveTextContent(
      'Very long customer device name with additional model details and color',
    );
  });
});

describe('OrderDetailCard product entry', () => {
  it('adds a catalog Product List item as a quantity line without serials', async () => {
    const onAddLineItem = vi.fn();
    const onError = vi.fn();
    renderCard({ onAddLineItem, onError, products: [] });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'TerraE' },
      },
    );
    await waitFor(() => {
      expect(screen.getByText(/Product List/)).toBeInTheDocument();
    });
    const catalogSuggestion = screen
      .getAllByRole('button')
      .find(
        (button) =>
          (button.classList.contains('create-suggestion-item') ||
            Boolean(button.closest('.create-suggestion-item'))) &&
          button.textContent?.includes('Product List'),
      );
    expect(catalogSuggestion).toBeTruthy();
    fireEvent.click(catalogSuggestion!);
    fireEvent.change(screen.getByPlaceholderText('Qty'), {
      target: { value: '4' },
    });
    fireEvent.click(screen.getByText('Add product'));

    expect(onError).not.toHaveBeenCalledWith(
      expect.stringContaining('one serial per line'),
    );
    expect(onAddLineItem).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'product',
        catalogProductId: 'catalog-1',
        productId: undefined,
        name: 'TerraE 30E INR18650 2900mAh',
        price: 0,
        quantity: 4,
        warrantyPeriod: 0,
        serialNumbers: undefined,
      }),
    );
  });

  it('keeps exact serial selection as an atomic stock shortcut', async () => {
    const onAddLineItem = vi.fn();
    renderCard({ catalogProducts: [], onAddLineItem });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'S000003' },
      },
    );
    await waitFor(() => {
      expect(
        screen.getByText('TerraE 30E INR18650 2900mAh'),
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('TerraE 30E INR18650 2900mAh'));

    expect(onAddLineItem).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'product',
        productId: 'product-1',
        name: 'TerraE 30E INR18650 2900mAh',
        price: 88,
        quantity: 1,
        warrantyPeriod: 0,
        serialNumbers: ['S000003'],
      }),
    );
  });

  it('hides a serial that occupied-serials reports as bound', async () => {
    getOccupiedSerialNumbersMock.mockResolvedValue({
      occupied: ['S000003'],
    });
    renderCard({ catalogProducts: [] });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'S000003' },
      },
    );

    await waitFor(() => {
      expect(getOccupiedSerialNumbersMock).toHaveBeenCalledWith({
        serials: ['S000003'],
      });
      expect(
        screen.queryByText('Searching products...'),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.queryByText('TerraE 30E INR18650 2900mAh'),
    ).not.toBeInTheDocument();
  });

  it('hides serialized suggestions when the occupancy request fails', async () => {
    getOccupiedSerialNumbersMock.mockRejectedValue(new Error('offline'));
    renderCard({ catalogProducts: [] });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'S000003' },
      },
    );

    await waitFor(() => {
      expect(getOccupiedSerialNumbersMock).toHaveBeenCalled();
      expect(
        screen.queryByText('Searching products...'),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.queryByText('TerraE 30E INR18650 2900mAh'),
    ).not.toBeInTheDocument();
  });

  it('does not attach an occupied serialized unit from a catalog name', async () => {
    getOccupiedSerialNumbersMock.mockResolvedValue({
      occupied: ['S000140'],
    });
    renderCard({
      products: [
        product({
          id: 'svod-stock',
          name: 'SVOD Decalcification',
          serialNumber: 'S000140',
          salePriceOptions: [250],
        }),
      ],
      catalogProducts: [
        catalogProduct({
          id: 'catalog-svod',
          name: 'SVOD Decalcification',
        }),
      ],
    });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'SVOD' },
      },
    );

    await waitFor(() => {
      expect(getOccupiedSerialNumbersMock).toHaveBeenCalledWith({
        serials: ['S000140'],
      });
      expect(
        screen.getByRole('button', { name: /SVOD Decalcification/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /SVOD Decalcification/i }),
    );

    expect(screen.queryByDisplayValue('250')).not.toBeInTheDocument();
  });

  it('shows stock suggestions with warehouse when searching by article', async () => {
    renderCard({ catalogProducts: [] });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'A000001' },
      },
    );

    await waitFor(() => {
      expect(
        screen.getByText('TerraE 30E INR18650 2900mAh'),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('Main warehouse')).toBeInTheDocument();
    expect(screen.getByText(/A000001/)).toBeInTheDocument();
  });

  it('resolves catalog suggestion to matching bulk stock and prefills retail price', async () => {
    const bulkStock = product({
      id: 'videx-stock',
      name: 'Videx',
      article: 'CAM-100',
      serialNumber: '',
      price: 500,
      salePriceOptions: [1500, 1200],
      warrantyPeriod: 12,
    });

    renderCard({
      products: [bulkStock],
      catalogProducts: [
        catalogProduct({
          id: 'catalog-videx',
          name: 'Videx',
          note: 'Catalog note',
        }),
      ],
    });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'Videx' },
      },
    );

    await waitFor(
      () => {
        expect(
          screen.getByRole('button', { name: /Videx/i }),
        ).toBeInTheDocument();
      },
      { timeout: 3000 },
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

  it('renders retail/wholesale toggles in the price column header when adding a product', async () => {
    const bulkStock = product({
      id: 'product-videx-bulk',
      name: 'Videx',
      article: 'CAM-100',
      serialNumber: '',
      salePriceOptions: [1500, 1200],
    });
    const { container } = renderCard({
      products: [bulkStock],
      catalogProducts: [
        catalogProduct({
          id: 'catalog-videx',
          name: 'Videx',
          note: 'Catalog note',
        }),
      ],
    });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'Videx' },
      },
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Videx/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Videx/i }));

    const priceHeader = container.querySelector(
      '.order-detail-table-price-header',
    );
    expect(
      priceHeader?.querySelector('.product-sale-price-tier-toggle'),
    ).toBeTruthy();
    expect(
      container.querySelector(
        '.order-detail-table-entry-row .product-sale-price-tier-toggle',
      ),
    ).toBeNull();
  });

  it('renders retail/wholesale toggles in the price column header when editing an existing line item', async () => {
    const bulkStock = product({
      id: 'product-videx-bulk',
      name: 'Videx',
      article: 'CAM-100',
      serialNumber: '',
      salePriceOptions: [1500, 1200],
    });
    const { container } = renderCard({
      products: [bulkStock],
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          productId: 'product-videx-bulk',
          name: 'Videx',
          price: 1500,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });

    fireEvent.focus(screen.getByDisplayValue('1500'));

    const priceHeader = container.querySelector(
      '.order-detail-table-price-header',
    );
    expect(
      priceHeader?.querySelector('.product-sale-price-tier-toggle'),
    ).toBeTruthy();
    expect(
      container.querySelector(
        '.order-detail-table-entry-row .product-sale-price-tier-toggle',
      ),
    ).toBeNull();
  });

  it('renders retail/wholesale 1/2 toggles in the price column header when adding a service', async () => {
    getServiceCatalogItemsMock.mockResolvedValue([
      {
        id: 'svc-diag',
        name: 'Diagnostics',
        price: 200,
        salePriceOptions: [150, 100],
        note: '',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    const { container } = renderCard();

    fireEvent.click(
      screen.getByRole('button', { name: /Services/i }),
    );
    fireEvent.change(screen.getByPlaceholderText('Add service'), {
      target: { value: 'Diag' },
    });

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Diagnostics/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Diagnostics/i }),
    );

    expect(screen.getByDisplayValue('200')).toBeInTheDocument();
    const servicesPanel = container.querySelector(
      '.order-detail-line-items-panel:not(.order-detail-products-panel)',
    );
    const priceHeader = servicesPanel?.querySelector(
      '.order-detail-table-price-header',
    );
    expect(
      priceHeader?.querySelector('.product-sale-price-tier-toggle'),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Retail' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Wholesale 1' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Wholesale 2' }),
    ).toBeInTheDocument();
    expect(
      servicesPanel?.querySelector(
        '.order-detail-table-entry-row .product-sale-price-tier-toggle',
      ),
    ).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'Wholesale 1' }),
    );
    expect(screen.getByDisplayValue('150')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Wholesale 2' }),
    );
    expect(screen.getByDisplayValue('100')).toBeInTheDocument();
  });

  it('renders wholesale toggles in the price column header when editing an existing service line', async () => {
    getServiceCatalogItemsMock.mockResolvedValue([
      {
        id: 'svc-diag',
        name: 'Diagnostics',
        price: 200,
        salePriceOptions: [150, 100],
        note: '',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    const { container } = renderCard({
      lineItems: [
        {
          id: 'line-item-s1',
          kind: 'service',
          serviceId: 'svc-diag',
          name: 'Diagnostics',
          price: 200,
          quantity: 1,
          warrantyPeriod: 1,
        },
      ],
    });

    await waitFor(() => {
      expect(getServiceCatalogItemsMock).toHaveBeenCalled();
    });

    fireEvent.focus(screen.getByDisplayValue('200'));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Wholesale 1' }),
      ).toBeInTheDocument();
    });

    const servicesPanel = container.querySelector(
      '.order-detail-line-items-panel:not(.order-detail-products-panel)',
    );
    const priceHeader = servicesPanel?.querySelector(
      '.order-detail-table-price-header',
    );
    expect(
      priceHeader?.querySelector('.product-sale-price-tier-toggle'),
    ).toBeTruthy();
    expect(
      servicesPanel?.querySelector(
        '.order-detail-table-entry-row .product-sale-price-tier-toggle',
      ),
    ).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'Wholesale 2' }),
    );
    expect(screen.getByDisplayValue('100')).toBeInTheDocument();
  });

  it('hides W2 when the catalog service only has wholesale 1', async () => {
    getServiceCatalogItemsMock.mockResolvedValue([
      {
        id: 'svc-diag',
        name: 'Diagnostics',
        price: 200,
        salePriceOptions: [150],
        note: '',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    renderCard({
      lineItems: [
        {
          id: 'line-item-s1',
          kind: 'service',
          serviceId: 'svc-diag',
          name: 'Diagnostics',
          price: 200,
          quantity: 1,
          warrantyPeriod: 1,
        },
      ],
    });

    await waitFor(() => {
      expect(getServiceCatalogItemsMock).toHaveBeenCalled();
    });

    fireEvent.focus(screen.getByDisplayValue('200'));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Wholesale 1' }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: 'Wholesale 2' }),
    ).not.toBeInTheDocument();
  });

  it('shows catalog suggestions when searching by product name', async () => {
    renderCard({ products: [] });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'TerraE' },
      },
    );

    await waitFor(() => {
      expect(screen.getByText(/Product List/)).toBeInTheDocument();
    });
    expect(screen.queryByText(/A000001/)).not.toBeInTheDocument();
  });

  it('auto-binds serial when selecting a stock suggestion that has a serial number', async () => {
    const onAddLineItem = vi.fn();
    renderCard({ catalogProducts: [], onAddLineItem });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'A000001' },
      },
    );
    await waitFor(() => {
      expect(
        screen.getByText('TerraE 30E INR18650 2900mAh'),
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('TerraE 30E INR18650 2900mAh'));

    expect(onAddLineItem).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'product',
        productId: 'product-1',
        name: 'TerraE 30E INR18650 2900mAh',
        quantity: 1,
        serialNumbers: ['S000003'],
      }),
    );
  });

  it('catalog suggestion with serialized stock pre-fills entry without immediate add', async () => {
    const onAddLineItem = vi.fn();
    const serializedStock = product({
      id: 'videx-stock',
      name: 'Videx',
      serialNumber: 'S000099',
      price: 500,
      salePriceOptions: [1500, 1200],
    });

    renderCard({
      products: [serializedStock],
      catalogProducts: [
        catalogProduct({
          id: 'catalog-videx',
          name: 'Videx',
        }),
      ],
      onAddLineItem,
    });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'Videx' },
      },
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Videx/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Videx/i }));

    // Should pre-fill entry row without calling onAddLineItem
    expect(onAddLineItem).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('1500')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Videx')).toBeInTheDocument();
  });

  it('Add product after catalog pre-fill does not auto-bind serial', async () => {
    const onAddLineItem = vi.fn();
    const serializedStock = product({
      id: 'videx-stock',
      name: 'Videx',
      serialNumber: 'S000099',
      price: 500,
      salePriceOptions: [1500, 1200],
    });

    renderCard({
      products: [serializedStock],
      catalogProducts: [
        catalogProduct({
          id: 'catalog-videx',
          name: 'Videx',
        }),
      ],
      onAddLineItem,
    });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'Videx' },
      },
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Videx/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Videx/i }));

    // Click Add product button
    fireEvent.click(
      screen.getByRole('button', { name: 'Add product' }),
    );

    expect(onAddLineItem).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'product',
        name: 'Videx',
        price: 1500,
        quantity: 1,
        serialNumbers: undefined,
      }),
    );
  });

  it('adds serialized catalog pre-fill with quantity greater than 1 without productId', async () => {
    const onAddLineItem = vi.fn();
    const onError = vi.fn();
    const serializedStock = product({
      id: 'videx-stock',
      name: 'Videx',
      serialNumber: 'S000099',
      price: 500,
      salePriceOptions: [1500, 1200],
    });

    renderCard({
      products: [serializedStock],
      catalogProducts: [
        catalogProduct({
          id: 'catalog-videx',
          name: 'Videx',
        }),
      ],
      onAddLineItem,
      onError,
    });

    fireEvent.change(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
      {
        target: { value: 'Videx' },
      },
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Videx/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Videx/i }));
    fireEvent.change(screen.getByPlaceholderText('Qty'), {
      target: { value: '2' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Add product' }),
    );

    expect(onError).not.toHaveBeenCalledWith(
      expect.stringContaining('one serial per line'),
    );
    expect(onAddLineItem).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'product',
        name: 'Videx',
        price: 1500,
        productId: undefined,
        quantity: 2,
        serialNumbers: undefined,
      }),
    );
  });

  it('filters serial bind modal list by selected warehouse', async () => {
    const stockProducts = [
      product({
        id: 'product-1',
        serialNumber: 'S000003',
        warehouseId: 'wh-main',
      }),
      product({
        id: 'product-2',
        serialNumber: 'S000004',
        warehouseId: 'wh-second',
      }),
    ];
    getProductsMock.mockImplementation(async () => stockProducts);

    renderCard({
      products: stockProducts,
      catalogProducts: [],
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          productId: undefined,
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 2,
          warrantyPeriod: 6,
          serialNumbers: [],
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Serials\s*0\/2/i }),
    );

    const modal = await waitForSerialBindModal();

    await waitFor(() => {
      expect(
        within(modal).getByRole('button', { name: /\[ \] S000003/i }),
      ).toBeInTheDocument();
      expect(
        within(modal).queryByRole('button', {
          name: /\[ \] S000004/i,
        }),
      ).not.toBeInTheDocument();
    });

    fireEvent.change(within(modal).getByLabelText('Warehouse'), {
      target: { value: 'wh-second' },
    });

    await waitFor(() => {
      expect(
        within(modal).getByRole('button', { name: /\[ \] S000004/i }),
      ).toBeInTheDocument();
      expect(
        within(modal).queryByRole('button', {
          name: /\[ \] S000003/i,
        }),
      ).not.toBeInTheDocument();
    });
  });

  it('hides serials bound to other orders from the bind modal and auto-select', async () => {
    const stockProducts = [
      product({
        id: 'product-bound',
        serialNumber: 'S000031',
        purchaseDate: '2026-01-01T00:00:00.000Z',
      }),
      product({
        id: 'product-free',
        serialNumber: 'S000040',
        purchaseDate: '2026-02-01T00:00:00.000Z',
      }),
    ];
    getProductsMock.mockImplementation(async () => stockProducts);
    getOccupiedSerialNumbersMock.mockImplementation(async () => ({
      occupied: ['S000031'],
    }));

    renderCard({
      products: stockProducts,
      catalogProducts: [],
      salesOverride: [
        sale({
          id: 'sale-1',
          lineItems: [],
        }),
      ],
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          productId: undefined,
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 2,
          warrantyPeriod: 6,
          serialNumbers: [],
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Serials\s*0\/2/i }),
    );

    const modal = await waitForSerialBindModal();

    await waitFor(() => {
      expect(
        within(modal).getByRole('button', { name: /\[ \] S000040/i }),
      ).toBeInTheDocument();
    });
    expect(
      within(modal).queryByRole('button', { name: /S000031/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(modal).getByRole('button', {
        name: 'Auto-select oldest',
      }),
    );

    expect(
      within(modal).getByText('S000040', {
        selector: '.serial-bind-selected-item strong',
      }),
    ).toBeInTheDocument();
    expect(
      within(modal).queryByText('S000031', {
        selector: '.serial-bind-selected-item strong',
      }),
    ).not.toBeInTheDocument();
  });

  it('hides serials already bound on other lines of the opened card', async () => {
    const stockProducts = [
      product({ id: 'product-1', serialNumber: 'S000031' }),
      product({ id: 'product-2', serialNumber: 'S000040' }),
    ];
    getProductsMock.mockImplementation(async () => stockProducts);
    getOccupiedSerialNumbersMock.mockImplementation(async () => ({
      occupied: [],
    }));

    renderCard({
      products: stockProducts,
      catalogProducts: [],
      lineItems: [
        {
          id: 'line-bound',
          kind: 'product',
          productId: 'product-1',
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 1,
          warrantyPeriod: 6,
          serialNumbers: ['S000031'],
        },
        {
          id: 'line-open',
          kind: 'product',
          productId: undefined,
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 2,
          warrantyPeriod: 6,
          serialNumbers: [],
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Toggle TerraE 30E INR18650 2900mAh group (3)',
      }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Serials\s*0\/2/i }),
    );

    const modal = await waitForSerialBindModal();

    await waitFor(() => {
      expect(
        within(modal).getByRole('button', { name: /\[ \] S000040/i }),
      ).toBeInTheDocument();
    });
    expect(
      within(modal).queryByRole('button', { name: /S000031/i }),
    ).not.toBeInTheDocument();
  });

  it('keeps the current line serial visible in the bind modal', async () => {
    const stockProducts = [
      product({ id: 'product-1', serialNumber: 'S000031' }),
    ];
    getProductsMock.mockImplementation(async () => stockProducts);
    getOccupiedSerialNumbersMock.mockImplementation(async () => ({
      occupied: [],
    }));

    renderCard({
      products: stockProducts,
      catalogProducts: [],
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          productId: 'product-1',
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 1,
          warrantyPeriod: 6,
          serialNumbers: ['S000031'],
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Serials\s*1\/1/i }),
    );

    const modal = await waitForSerialBindModal();

    await waitFor(() => {
      expect(
        within(modal).getByRole('button', { name: /\[x\] S000031/i }),
      ).toBeInTheDocument();
    });
  });

  it('binds selected serials without showing the manual serial textarea', async () => {
    const onReplaceLineItem = vi.fn();
    const stockProducts = [
      product({ id: 'product-1', serialNumber: 'S000003' }),
      product({ id: 'product-2', serialNumber: 'S000004' }),
    ];
    getProductsMock.mockImplementation(async () => stockProducts);

    renderCard({
      products: stockProducts,
      catalogProducts: [],
      onReplaceLineItem,
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          productId: undefined,
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 2,
          warrantyPeriod: 6,
          serialNumbers: [],
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Serials\s*0\/2/i }),
    );

    const modal = await waitForSerialBindModal();

    await waitFor(() => {
      expect(
        within(modal).getByRole('button', { name: /\[ \] S000003/i }),
      ).toBeInTheDocument();
      expect(
        within(modal).getByRole('button', { name: /\[ \] S000004/i }),
      ).toBeInTheDocument();
    });
    expect(within(modal).queryByRole('textbox')).toBeNull();

    fireEvent.click(
      within(modal).getByRole('button', { name: /\[ \] S000003/i }),
    );
    await waitFor(() => {
      expect(
        within(modal).getByRole('button', { name: /\[x\] S000003/i }),
      ).toBeInTheDocument();
      expect(
        within(modal).getByText('S000003', {
          selector: '.serial-bind-selected-item strong',
        }),
      ).toBeInTheDocument();
    });
    fireEvent.click(
      within(modal).getByRole('button', { name: /\[ \] S000004/i }),
    );
    await waitFor(() => {
      expect(
        within(modal).getByRole('button', { name: /\[x\] S000004/i }),
      ).toBeInTheDocument();
      expect(
        within(modal).getAllByText(/S00000[34]/, {
          selector: '.serial-bind-selected-item strong',
        }),
      ).toHaveLength(2);
    });

    const selectedRemoveButton = within(modal).getAllByRole(
      'button',
      {
        name: 'Remove',
      },
    )[0];
    fireEvent.click(selectedRemoveButton);
    await waitFor(() => {
      expect(
        within(modal).getAllByText(/S00000[34]/, {
          selector: '.serial-bind-selected-item strong',
        }),
      ).toHaveLength(1);
    });

    fireEvent.click(
      within(modal).getByRole('button', { name: 'Clear selected' }),
    );
    await waitFor(() => {
      expect(
        within(modal).queryByText(/S00000[34]/, {
          selector: '.serial-bind-selected-item strong',
        }),
      ).not.toBeInTheDocument();
    });

    await waitFor(() => {
      expect(
        within(modal).getByRole('button', { name: /\[ \] S000004/i }),
      ).toBeInTheDocument();
    });
    fireEvent.click(
      within(modal).getByRole('button', { name: /\[ \] S000004/i }),
    );
    fireEvent.click(
      within(modal).getByRole('button', { name: 'Save' }),
    );

    expect(onReplaceLineItem).toHaveBeenCalledWith(
      'line-item-1',
      undefined,
      [
        expect.objectContaining({
          kind: 'product',
          productId: 'product-2',
          name: 'TerraE 30E INR18650 2900mAh',
          quantity: 1,
          serialNumbers: ['S000004'],
        }),
        expect.objectContaining({
          kind: 'product',
          productId: undefined,
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 1,
          warrantyPeriod: 6,
          serialNumbers: [],
        }),
      ],
    );
  });

  it('preserves catalogProductId and unbound remainder on partial split, and skips success toast when save fails', async () => {
    const onReplaceLineItem = vi.fn(async () => false);
    const onSuccess = vi.fn();
    const stockProducts = [
      product({ id: 'product-1', serialNumber: 'S000003' }),
      product({ id: 'product-2', serialNumber: 'S000004' }),
    ];
    getProductsMock.mockImplementation(async () => stockProducts);

    renderCard({
      products: stockProducts,
      catalogProducts: [],
      onReplaceLineItem,
      onSuccess,
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          productId: undefined,
          catalogProductId: 'catalog-1',
          name: 'TerraE 30E INR18650 2900mAh',
          price: 37,
          quantity: 3,
          warrantyPeriod: 6,
          serialNumbers: [],
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Serials\s*0\/3/i }),
    );
    const modal = await waitForSerialBindModal();
    await waitFor(() => {
      expect(
        within(modal).getByRole('button', { name: /\[ \] S000003/i }),
      ).toBeInTheDocument();
    });
    fireEvent.click(
      within(modal).getByRole('button', { name: /\[ \] S000003/i }),
    );
    fireEvent.click(
      within(modal).getByRole('button', { name: 'Save' }),
    );

    await waitFor(() => {
      expect(onReplaceLineItem).toHaveBeenCalledWith(
        'line-item-1',
        undefined,
        [
          expect.objectContaining({
            kind: 'product',
            productId: 'product-1',
            catalogProductId: 'catalog-1',
            price: 37,
            quantity: 1,
            serialNumbers: ['S000003'],
          }),
          expect.objectContaining({
            kind: 'product',
            productId: undefined,
            catalogProductId: 'catalog-1',
            price: 37,
            quantity: 2,
            warrantyPeriod: 6,
            serialNumbers: [],
          }),
        ],
      );
    });
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('keeps multi-quantity line intact when saving zero selected serials', async () => {
    const onReplaceLineItem = vi.fn();
    const onUpdateLineItem = vi.fn(async () => true);
    const onSuccess = vi.fn();
    const stockProducts = [
      product({ id: 'product-1', serialNumber: 'S000003' }),
    ];
    getProductsMock.mockImplementation(async () => stockProducts);

    renderCard({
      products: stockProducts,
      catalogProducts: [],
      onReplaceLineItem,
      onUpdateLineItem,
      onSuccess,
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          productId: undefined,
          name: 'TerraE 30E INR18650 2900mAh',
          price: 37,
          quantity: 3,
          warrantyPeriod: 6,
          serialNumbers: [],
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Serials\s*0\/3/i }),
    );
    const modal = await waitForSerialBindModal();
    fireEvent.click(
      within(modal).getByRole('button', { name: 'Save' }),
    );

    expect(onReplaceLineItem).not.toHaveBeenCalled();
    expect(onUpdateLineItem).toHaveBeenCalledWith(
      'line-item-1',
      undefined,
      {
        productId: undefined,
        serialNumbers: [],
      },
    );
    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledWith('Serial numbers updated.');
    });
  });

  it('disables Serials button in read-only mode even when serials are bound', () => {
    renderCard({
      isReadOnly: true,
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          productId: 'product-1',
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 1,
          warrantyPeriod: 6,
          serialNumbers: ['S000003'],
        },
      ],
    });

    expect(
      screen.getByRole('button', { name: /Serials\s*1\/1/i }),
    ).toBeDisabled();
  });

  it('clears productId when bound serials are removed from a single line item', async () => {
    const onUpdateLineItem = vi.fn();
    const stockProducts = [
      product({ id: 'product-1', serialNumber: 'S000003' }),
    ];
    getProductsMock.mockImplementation(async () => stockProducts);

    renderCard({
      products: stockProducts,
      catalogProducts: [],
      onUpdateLineItem,
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          productId: 'product-1',
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 1,
          warrantyPeriod: 6,
          serialNumbers: ['S000003'],
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Serials\s*1\/1/i }),
    );

    const modal = await waitForSerialBindModal();
    fireEvent.click(
      within(modal).getByRole('button', { name: 'Clear selected' }),
    );
    fireEvent.click(
      within(modal).getByRole('button', { name: 'Save' }),
    );

    expect(onUpdateLineItem).toHaveBeenCalledWith(
      'line-item-1',
      undefined,
      expect.objectContaining({
        productId: undefined,
        serialNumbers: [],
      }),
    );
  });

  it('opens the existing supplier order from a bind-modal serial row without closing bind', async () => {
    const linkedOrder = supplierOrder({
      id: 'so-1',
      number: 'SO-1',
      orderBaseId: 'SO-1',
      items: [
        {
          lineId: 'line-1',
          itemIndex: 0,
          productName: 'TerraE 30E INR18650 2900mAh',
          quantity: 1,
          price: 250,
          receiptStatus: 'received',
        },
      ],
    });
    const stockProducts = [
      product({
        id: 'product-1',
        serialNumber: 'S000003',
        price: 250,
        supplierOrderId: 'so-1',
        supplierOrderItemIndex: 0,
      }),
    ];
    getProductsMock.mockImplementation(async () => stockProducts);

    renderCard({
      products: stockProducts,
      catalogProducts: [],
      supplierOrders: [linkedOrder],
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          productId: undefined,
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 1,
          warrantyPeriod: 6,
          serialNumbers: [],
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Serials\s*0\/1/i }),
    );

    const bindModal = await waitForSerialBindModal();
    const supplierNumberButton = await within(bindModal).findByRole(
      'button',
      { name: 'SO-1' },
    );
    fireEvent.click(supplierNumberButton);

    expect(
      await screen.findByRole('heading', {
        name: 'Order from supplier',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('dialog', { name: /bind serial numbers/i }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByDisplayValue('SO-1')).toBeInTheDocument();
    });
  });

  it('keeps an existing product row when its price input is cleared', () => {
    const onUpdateLineItem = vi.fn();
    const onRemoveLineItem = vi.fn();
    renderCard({
      onUpdateLineItem,
      onRemoveLineItem,
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          name: 'Existing part',
          price: 650,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });

    const priceInput = screen.getByDisplayValue('650');
    fireEvent.change(priceInput, {
      target: { value: '' },
    });

    expect(priceInput).toHaveValue('');
    expect(onUpdateLineItem).not.toHaveBeenCalled();
    expect(onRemoveLineItem).not.toHaveBeenCalled();
  });

  it('updates existing product prices only from valid editable number states', () => {
    const onUpdateLineItem = vi.fn();
    renderCard({
      onUpdateLineItem,
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          name: 'Existing part',
          price: 650,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });

    const priceInput = screen.getByDisplayValue('650');
    fireEvent.change(priceInput, { target: { value: '0' } });
    fireEvent.change(priceInput, { target: { value: '1.3' } });
    fireEvent.change(priceInput, { target: { value: '1,3' } });

    expect(onUpdateLineItem).not.toHaveBeenCalled();
    fireEvent.blur(priceInput);
    expect(onUpdateLineItem).toHaveBeenCalledTimes(1);
    expect(onUpdateLineItem).toHaveBeenCalledWith(
      'line-item-1',
      undefined,
      {
        price: 1.3,
      },
    );
  });

  it('commits an existing line-item price after idle debounce', () => {
    vi.useFakeTimers();
    const onUpdateLineItem = vi.fn();
    renderCard({
      onUpdateLineItem,
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'service',
          name: 'Postage',
          price: 2000,
          quantity: 1,
          warrantyPeriod: 30,
        },
      ],
    });

    const priceInput = screen.getByDisplayValue('2000');
    fireEvent.change(priceInput, { target: { value: '200000' } });
    expect(onUpdateLineItem).not.toHaveBeenCalled();
    vi.advanceTimersByTime(399);
    expect(onUpdateLineItem).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onUpdateLineItem).toHaveBeenCalledTimes(1);
    expect(onUpdateLineItem).toHaveBeenCalledWith(
      'line-item-1',
      undefined,
      { price: 200000 },
    );
  });

  it('shows bound product serials in a column before price without the S/N label', () => {
    renderCard({
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          name: 'Serialized part',
          price: 650,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['R0035752'],
        },
      ],
    });

    const serialHeader = screen.getByText('Serial number');
    const priceHeader = screen.getAllByText('Price')[0];
    expect(
      serialHeader.compareDocumentPosition(priceHeader) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const serial = screen.getByText('R0035752');
    expect(
      serial.closest('.order-line-item-serial-cell'),
    ).not.toBeNull();
    expect(serial.closest('.order-line-item-price-cell')).toBeNull();
    expect(
      screen
        .getByDisplayValue('650')
        .closest('.order-line-item-price-cell'),
    ).not.toBeNull();
    expect(screen.queryByText(/S\/N:/)).not.toBeInTheDocument();
  });

  it('collapses identical sale-card products and shows grouped quantity', () => {
    renderCard({
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          catalogProductId: 'catalog-1',
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['S000001'],
        },
        {
          id: 'line-item-2',
          kind: 'product',
          catalogProductId: 'catalog-1',
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['S000002'],
        },
      ],
    });

    const groupToggle = screen.getByRole('button', {
      name: 'Toggle TerraE 30E INR18650 2900mAh group (2)',
    });
    expect(groupToggle).toHaveAttribute('aria-expanded', 'false');
    expect(groupToggle).toHaveTextContent('\u00d72');
    expect(
      groupToggle.querySelector('.order-line-item-group-price'),
    ).toHaveTextContent(/88,00/);
    expect(
      groupToggle.querySelector('.order-line-item-group-qty'),
    ).toHaveTextContent('2');
    expect(
      groupToggle.querySelector('.order-line-item-group-total'),
    ).toHaveTextContent(/176,00/);
    expect(screen.queryByText('S000001')).not.toBeInTheDocument();
    expect(screen.queryByText('S000002')).not.toBeInTheDocument();

    fireEvent.click(groupToggle);
    expect(groupToggle).toHaveAttribute('aria-expanded', 'true');
    expect(
      groupToggle.querySelector('.order-line-item-group-price'),
    ).toBeNull();
    expect(
      groupToggle.querySelector('.order-detail-section-summary'),
    ).toHaveTextContent(/176,00/);
    expect(screen.getByText('S000001')).toBeInTheDocument();
    expect(screen.getByText('S000002')).toBeInTheDocument();
  });

  it('collapses identical repair-card products and shows grouped quantity', () => {
    renderCard({
      saleOverride: { kind: 'repair', status: 'clientApproved' },
      status: 'clientApproved',
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          name: 'Existing part',
          price: 10,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['R1'],
        },
        {
          id: 'line-item-2',
          kind: 'product',
          name: 'Existing part',
          price: 10,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['R2'],
        },
      ],
    });

    const groupToggle = screen.getByRole('button', {
      name: 'Toggle Existing part group (2)',
    });
    expect(groupToggle).toHaveAttribute('aria-expanded', 'false');
    expect(groupToggle).toHaveTextContent('\u00d72');
    expect(
      groupToggle.querySelector('.order-line-item-group-price'),
    ).toHaveTextContent(/10,00/);
    expect(
      groupToggle.querySelector('.order-line-item-group-qty'),
    ).toHaveTextContent('2');
    expect(
      groupToggle.querySelector('.order-line-item-group-total'),
    ).toHaveTextContent(/20,00/);
    expect(screen.queryByText('R1')).not.toBeInTheDocument();

    fireEvent.click(groupToggle);
    expect(
      groupToggle.querySelector('.order-detail-section-summary'),
    ).toHaveTextContent(/20,00/);
    expect(screen.getByText('R1')).toBeInTheDocument();
    expect(screen.getByText('R2')).toBeInTheDocument();
  });

  it('does not group distinct product lines', () => {
    renderCard({
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          name: 'Cable',
          price: 10,
          quantity: 1,
          warrantyPeriod: 0,
        },
        {
          id: 'line-item-2',
          kind: 'product',
          name: 'Case',
          price: 20,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });

    expect(
      screen.queryByRole('button', { name: /group \(2\)/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Cable' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Case' }),
    ).toBeInTheDocument();
  });

  it('shows em-dash on price cell and group total on action cell when unit prices differ', () => {
    renderCard({
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          name: 'Existing part',
          price: 10,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['R1'],
        },
        {
          id: 'line-item-2',
          kind: 'product',
          name: 'Existing part',
          price: 25,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['R2'],
        },
      ],
    });

    const groupToggle = screen.getByRole('button', {
      name: 'Toggle Existing part group (2)',
    });
    expect(
      groupToggle.querySelector('.order-line-item-group-price'),
    ).toHaveTextContent('\u2014');
    expect(
      groupToggle.querySelector('.order-line-item-group-qty'),
    ).toHaveTextContent('2');
    expect(
      groupToggle.querySelector('.order-line-item-group-total'),
    ).toHaveTextContent(/35,00/);

    fireEvent.click(groupToggle);
    expect(
      groupToggle.querySelector('.order-detail-section-summary'),
    ).toHaveTextContent(/35,00/);
  });

  it('expands a product group when a new matching line is added', () => {
    const groupedItems: OrderLineItem[] = [
      {
        id: 'line-item-1',
        kind: 'product',
        catalogProductId: 'catalog-1',
        name: 'TerraE 30E INR18650 2900mAh',
        price: 88,
        quantity: 1,
        warrantyPeriod: 0,
        serialNumbers: ['S000001'],
      },
      {
        id: 'line-item-2',
        kind: 'product',
        catalogProductId: 'catalog-1',
        name: 'TerraE 30E INR18650 2900mAh',
        price: 88,
        quantity: 1,
        warrantyPeriod: 0,
        serialNumbers: ['S000002'],
      },
    ];
    const { rerender } = renderCard({ lineItems: groupedItems });

    expect(
      screen.getByRole('button', {
        name: 'Toggle TerraE 30E INR18650 2900mAh group (2)',
      }),
    ).toHaveAttribute('aria-expanded', 'false');

    rerender(
      buildCardElement({
        lineItems: [
          ...groupedItems,
          {
            id: 'line-item-3',
            kind: 'product',
            catalogProductId: 'catalog-1',
            name: 'TerraE 30E INR18650 2900mAh',
            price: 88,
            quantity: 1,
            warrantyPeriod: 0,
            serialNumbers: ['S000003'],
          },
        ],
      }),
    );

    expect(
      screen.getByRole('button', {
        name: 'Toggle TerraE 30E INR18650 2900mAh group (3)',
      }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('S000003')).toBeInTheDocument();
  });

  it('opens the product model modal in serial mode when clicking a matching bound serial', async () => {
    renderCard({
      products: [
        product({
          id: 'serialized-product',
          name: 'Serialized part',
          serialNumber: 'R0035752',
        }),
      ],
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          productId: 'serialized-product',
          name: 'Serialized part',
          price: 650,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['R0035752'],
        },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: 'R0035752' }));

    const dialog = await screen.findByRole('dialog', {
      name: 'Serialized part',
    });
    expect(dialog).toBeInTheDocument();
    expect(
      within(dialog).getByText('Product model'),
    ).toBeInTheDocument();
    // Serial click pre-selects that serial for print (printSelectedCount, not printSerialNumber).
    expect(
      within(dialog).getByRole('button', {
        name: 'Print 1 selected serial numbers',
      }),
    ).toBeInTheDocument();
  });

  it('opens the product model modal without serial print mode from a product name click', async () => {
    renderCard({
      products: [
        product({
          id: 'product-model',
          name: 'Existing part',
          serialNumber: 'R0035752',
        }),
      ],
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          productId: 'product-model',
          name: 'Existing part',
          price: 650,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['R0035752'],
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Existing part' }),
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Existing part',
    });
    expect(dialog).toBeInTheDocument();
    expect(
      within(dialog).getByText('Product model'),
    ).toBeInTheDocument();
    // Name click does not pre-select a serial for print.
    expect(
      within(dialog).queryByRole('button', {
        name: 'Print 1 selected serial numbers',
      }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', {
        name: 'Select serials to print',
      }),
    ).toBeInTheDocument();
  });

  it('toggles discount mode from label badge and field control', () => {
    const onDiscountChange = vi.fn();
    renderCard({
      onDiscountChange,
      saleOverride: {
        discount: { mode: 'percent', value: 5 },
      },
    });

    const discountModeButtons = screen.getAllByRole('button', {
      name: 'Toggle discount mode',
    });
    expect(discountModeButtons).toHaveLength(2);

    fireEvent.click(discountModeButtons[0]);
    expect(onDiscountChange).toHaveBeenCalledWith({
      mode: 'amount',
      value: 5,
    });

    onDiscountChange.mockClear();
    fireEvent.click(discountModeButtons[1]);
    expect(onDiscountChange).toHaveBeenCalledWith({
      mode: 'percent',
      value: 5,
    });
  });

  it('keeps discount percent input editable while accepting comma and dot decimals', () => {
    const onDiscountChange = vi.fn();
    const { container } = renderCard({
      onDiscountChange,
      saleOverride: {
        discount: { mode: 'percent', value: 1 },
      },
    });
    const discountInput = container.querySelector<HTMLInputElement>(
      '.order-payment-discount-control input',
    );

    expect(discountInput).not.toBeNull();
    fireEvent.change(discountInput!, { target: { value: '1,' } });
    expect(discountInput).toHaveValue('1,');
    fireEvent.change(discountInput!, { target: { value: '1.3' } });
    fireEvent.change(discountInput!, { target: { value: '1,3' } });

    expect(onDiscountChange).not.toHaveBeenCalled();
    fireEvent.blur(discountInput!);
    expect(onDiscountChange).toHaveBeenCalledTimes(1);
    expect(onDiscountChange).toHaveBeenCalledWith({
      mode: 'percent',
      value: 1.3,
    });
  });

  it('keeps repair products editable in client approved status', () => {
    renderCard({
      saleOverride: { kind: 'repair', status: 'clientApproved' },
      status: 'clientApproved',
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          name: 'Existing part',
          price: 10,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });

    // Products auto-open when product lines exist — do not toggle closed.
    expect(
      screen.getByRole('button', { name: /Products/i }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
    ).not.toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Add product' }),
    ).not.toBeDisabled();
  });

  it('locks repair products when the card is read-only even in an editable status', async () => {
    const onAddLineItem = vi.fn();
    const onSuccess = vi.fn();
    renderCard({
      isReadOnly: true,
      onAddLineItem,
      onSuccess,
      catalogProducts: [],
      saleOverride: { kind: 'repair', status: 'ready' },
      status: 'ready',
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Products/i }),
    );

    expect(
      screen.queryByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add product' }),
    ).not.toBeInTheDocument();
    expect(onAddLineItem).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('locks issued repair service prices and hides add-row', () => {
    renderCard({
      saleOverride: { kind: 'repair', status: 'issued' },
      status: 'issued',
      lineItems: [
        {
          id: 'svc-1',
          kind: 'service',
          name: 'Diagnostics',
          price: 2500,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });

    expect(screen.getByDisplayValue('2500')).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Add service' }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText('Discount')).toBeDisabled();
    expect(
      screen.getByLabelText(/repair status/i),
    ).not.toBeDisabled();
  });

  it('exposes keyboard focus path for repair status select', () => {
    renderCard({
      saleOverride: { kind: 'repair', status: 'new' },
      status: 'new',
    });

    const statusSelect = screen.getByLabelText(/repair status/i);
    statusSelect.focus();
    expect(statusSelect).toHaveFocus();
    fireEvent.keyDown(statusSelect, { key: 'ArrowDown' });
    expect(statusSelect).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('opens order card products when product lines exist', () => {
    renderCard({
      saleOverride: { kind: 'repair', status: 'clientApproved' },
      status: 'clientApproved',
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          name: 'Existing part',
          price: 10,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });

    expect(
      screen.getByRole('button', { name: /Products/i }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
    ).toBeInTheDocument();
  });

  it('keeps order card products collapsed when there are no product lines', () => {
    renderCard({
      saleOverride: { kind: 'repair', status: 'clientApproved' },
      status: 'clientApproved',
      lineItems: [],
    });

    expect(
      screen.getByRole('button', { name: /Products/i }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
    ).not.toBeInTheDocument();
  });

  it('opens order card products even when localStorage has productsOpen false', () => {
    window.localStorage.setItem(
      orderDetailSectionsStorageKey,
      JSON.stringify({
        'sale-1': { productsOpen: false },
      }),
    );
    renderCard({
      saleOverride: {
        id: 'sale-1',
        kind: 'repair',
        status: 'clientApproved',
      },
      status: 'clientApproved',
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          name: 'Existing part',
          price: 10,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });

    expect(
      screen.getByRole('button', { name: /Products/i }),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps sale card products open by default', () => {
    renderCard();

    expect(
      screen.getByRole('button', { name: /Products/i }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
    ).toBeInTheDocument();
  });

  it('keeps sale card services collapsed when there are no service lines', () => {
    renderCard({
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          name: 'Phone',
          price: 10,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });

    expect(
      screen.getByRole('button', { name: /Services/i }),
    ).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows qty and pre-discount totals on products and services headers', () => {
    renderCard({
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          catalogProductId: 'catalog-1',
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['S000001'],
        },
        {
          id: 'line-item-2',
          kind: 'product',
          catalogProductId: 'catalog-1',
          name: 'TerraE 30E INR18650 2900mAh',
          price: 88,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['S000002'],
        },
        {
          id: 'line-item-s1',
          kind: 'service',
          name: 'Setup',
          price: 50,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });

    const productsHeader = screen.getByRole('button', {
      name: /Products/i,
    });
    expect(
      within(productsHeader).getByText('\u00d72'),
    ).toBeInTheDocument();
    expect(
      within(productsHeader).getByText(/176,00/),
    ).toBeInTheDocument();

    const servicesHeader = screen.getByRole('button', {
      name: /Services/i,
    });
    expect(
      within(servicesHeader).getByText('\u00d71'),
    ).toBeInTheDocument();
    expect(
      within(servicesHeader).getByText(/50,00/),
    ).toBeInTheDocument();
  });

  it('hides section header totals when the section is empty', () => {
    renderCard({
      lineItems: [
        {
          id: 'line-item-1',
          kind: 'product',
          name: 'Phone',
          price: 10,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });

    const servicesHeader = screen.getByRole('button', {
      name: /Services/i,
    });
    expect(
      servicesHeader.querySelector('.order-detail-section-summary'),
    ).toBeNull();
    expect(servicesHeader).not.toHaveTextContent(formatCurrency(0));
  });

  it('opens sale card services when service lines exist', () => {
    renderCard({
      lineItems: [
        {
          id: 'line-item-s1',
          kind: 'service',
          name: 'Setup',
          price: 50,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });

    expect(
      screen.getByRole('button', { name: /Services/i }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Setup')).toBeInTheDocument();
  });

  it('opens create-service editor when an order service is missing from catalog', async () => {
    const onError = vi.fn();
    const onUpdateLineItem = vi.fn();
    createServiceCatalogItemMock.mockResolvedValue({
      id: 'svc-new',
      name: 'ремонт',
      price: 750,
      salePriceOptions: [],
      note: '',
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    renderCard({
      onError,
      onUpdateLineItem,
      lineItems: [
        {
          id: 'line-item-s1',
          kind: 'service',
          name: 'ремонт',
          price: 750,
          quantity: 1,
          warrantyPeriod: 30,
        },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: 'ремонт' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Create service' }),
      ).toBeInTheDocument();
    });
    expect(onError).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('ремонт')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(createServiceCatalogItemMock).toHaveBeenCalled();
      expect(onUpdateLineItem).toHaveBeenCalledWith(
        'line-item-s1',
        undefined,
        expect.objectContaining({
          name: 'ремонт',
          serviceId: 'svc-new',
          price: 750,
        }),
      );
    });
  });

  it('edits a catalog service matched by case-insensitive name', async () => {
    getServiceCatalogItemsMock.mockResolvedValue([
      {
        id: 'svc-1',
        name: 'Ремонт',
        price: 750,
        salePriceOptions: [],
        note: '',
        isActive: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);

    renderCard({
      lineItems: [
        {
          id: 'line-item-s1',
          kind: 'service',
          name: 'ремонт',
          price: 750,
          quantity: 1,
          warrantyPeriod: 30,
        },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: 'ремонт' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Ремонт' }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('heading', { name: 'Create service' }),
    ).not.toBeInTheDocument();
  });

  it('syncs catalog service name to the line without overwriting price or warranty', async () => {
    const catalogService: ServiceCatalogItem = {
      id: 'svc-1',
      name: 'ремонт',
      price: 500,
      salePriceOptions: [],
      note: '',
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    getServiceCatalogItemsMock.mockResolvedValue([catalogService]);
    updateServiceCatalogItemMock.mockResolvedValue({
      ...catalogService,
      name: 'Ремонт',
    });

    const onUpdateLineItem = vi.fn();
    const onSuccess = vi.fn();
    const onError = vi.fn();

    renderCard({
      onUpdateLineItem,
      onSuccess,
      onError,
      paidAmount: 1000,
      status: 'refinement',
      lineItems: [
        {
          id: 'line-item-s1',
          kind: 'service',
          serviceId: 'svc-1',
          name: 'ремонт',
          price: 750,
          quantity: 1,
          warrantyPeriod: 30,
        },
        {
          id: 'line-item-s2',
          kind: 'service',
          name: 'Діагностика телевізора',
          price: 250,
          quantity: 1,
          warrantyPeriod: 30,
        },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: 'ремонт' }));

    const dialog = await waitFor(() => screen.getByRole('dialog'));
    const nameInput = within(dialog).getByDisplayValue('ремонт');
    fireEvent.change(nameInput, { target: { value: 'Ремонт' } });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save' }),
    );

    await waitFor(() => {
      expect(updateServiceCatalogItemMock).toHaveBeenCalledWith(
        'svc-1',
        expect.objectContaining({ name: 'Ремонт' }),
      );
      expect(onUpdateLineItem).toHaveBeenCalledWith(
        'line-item-s1',
        undefined,
        {
          name: 'Ремонт',
          serviceId: 'svc-1',
        },
      );
    });
    expect(onUpdateLineItem.mock.calls[0]?.[2]).not.toHaveProperty(
      'price',
    );
    expect(onUpdateLineItem.mock.calls[0]?.[2]).not.toHaveProperty(
      'warrantyPeriod',
    );
    expect(onSuccess).toHaveBeenCalledWith('Service updated.');
    expect(onError).not.toHaveBeenCalled();
  });

  it('restores saved section state from localStorage', () => {
    window.localStorage.setItem(
      orderDetailSectionsStorageKey,
      JSON.stringify({
        'sale-1': {
          productsOpen: true,
          servicesOpen: false,
          liveFeedOpen: true,
          mainInfoOpen: false,
        },
      }),
    );

    renderCard({
      saleOverride: { kind: 'repair', status: 'clientApproved' },
      status: 'clientApproved',
    });

    expect(
      screen.getByRole('button', { name: /Products/i }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER),
    ).toBeInTheDocument();
  });

  it('disables live feed composer without orders.chat permission', () => {
    renderCard({ canAddComment: false });

    expect(screen.getByPlaceholderText('Comment')).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Add' }),
    ).toBeDisabled();
  });

  it('collapses live feed by default on compact layout', () => {
    window.matchMedia = createMatchMedia(true);

    renderCard();

    expect(
      screen.getByRole('button', { name: /Live feed/i }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByPlaceholderText('Comment'),
    ).not.toBeInTheDocument();
  });

  it('expands live feed on compact layout when toggle is clicked', () => {
    window.matchMedia = createMatchMedia(true);

    renderCard();

    fireEvent.click(
      screen.getByRole('button', { name: /Live feed/i }),
    );

    expect(
      screen.getByRole('button', { name: /Live feed/i }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByPlaceholderText('Comment'),
    ).toBeInTheDocument();
  });

  it('collapses main information on compact layout when toggle is clicked', () => {
    window.matchMedia = createMatchMedia(true);

    renderCard();

    expect(
      screen.getByRole('button', { name: /Main information/i }),
    ).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(
      screen.getByRole('button', { name: /Main information/i }),
    );

    expect(
      screen.getByRole('button', { name: /Main information/i }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByText('000 000 00 00'),
    ).not.toBeInTheDocument();
  });

  it('does not persist section defaults until the user toggles a section', () => {
    window.matchMedia = createMatchMedia(true);

    renderCard();

    expect(
      window.localStorage.getItem(orderDetailSectionsStorageKey),
    ).toBeNull();
  });

  it('persists only the section the user toggled', () => {
    window.matchMedia = createMatchMedia(true);

    renderCard();
    fireEvent.click(
      screen.getByRole('button', { name: /Live feed/i }),
    );

    const stored = JSON.parse(
      window.localStorage.getItem(orderDetailSectionsStorageKey) ??
        '{}',
    );

    expect(stored['sale-1']).toEqual({ liveFeedOpen: true });
  });

  it('keeps default sections when only another section was saved', () => {
    window.matchMedia = createMatchMedia(true);
    window.localStorage.setItem(
      orderDetailSectionsStorageKey,
      JSON.stringify({
        'sale-1': {
          liveFeedOpen: true,
        },
      }),
    );

    renderCard();

    expect(
      screen.getByRole('button', { name: /Live feed/i }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('button', { name: /Main information/i }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('button', { name: /Services/i }),
    ).toHaveAttribute('aria-expanded', 'false');
  });

  it('restores collapsed main information from localStorage on compact layout', () => {
    window.matchMedia = createMatchMedia(true);
    window.localStorage.setItem(
      orderDetailSectionsStorageKey,
      JSON.stringify({
        'sale-1': {
          productsOpen: true,
          servicesOpen: false,
          mainInfoOpen: false,
        },
      }),
    );

    renderCard();

    expect(
      screen.getByRole('button', { name: /Main information/i }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByText('000 000 00 00'),
    ).not.toBeInTheDocument();
  });

  it('renders manual live feed comments with manual styling', () => {
    renderCard({
      comments: [
        {
          id: 'manual-comment',
          kind: 'manual',
          author: 'Manager',
          message: 'Manual note for client',
          createdAt: now,
        },
      ],
    });

    expect(screen.getByText('Manual note for client')).toHaveClass(
      'order-timeline-message-manual',
    );
  });

  it('keeps system live feed messages in system styling', () => {
    renderCard({
      comments: [
        {
          id: 'system-comment',
          kind: 'system',
          author: 'Manager',
          message: 'Manager added service "Diagnostics".',
          createdAt: now,
        },
      ],
    });

    expect(
      screen.getByText('Manager added service "Diagnostics".'),
    ).toHaveClass('order-timeline-message-system');
  });

  it('renders date separators and groups messages by calendar day', () => {
    const day1 = '2026-06-09T10:00:00.000Z';
    const day2 = '2026-06-08T11:00:00.000Z';
    renderCard({
      saleOverride: { createdAt: day1 },
      comments: [
        {
          id: 'c1',
          author: 'M',
          message: 'today 1',
          createdAt: day1,
        },
        {
          id: 'c2',
          author: 'M',
          message: 'yesterday',
          createdAt: day2,
        },
      ],
    });

    const seps = screen.getAllByText(
      /---\s*\d{2}\/\d{2}\/\d{4}\s*---/,
    );
    expect(seps).toHaveLength(2);
    expect(seps[0]).toHaveTextContent(/09\/06\/2026/);
    expect(seps[1]).toHaveTextContent(/08\/06\/2026/);
    expect(screen.getByText('today 1')).toBeInTheDocument();
    expect(screen.getByText('yesterday')).toBeInTheDocument();
  });

  it('keeps repair card editable while still blocking comment add without orders.chat', () => {
    render(
      <OrderDetailCard
        sale={sale({ kind: 'repair' })}
        sales={[sale({ kind: 'repair' })]}
        supplierOrders={[supplierOrder()]}
        employees={[]}
        status={'new' as OrderStatus}
        statusOptions={[
          {
            key: 'new' as OrderStatus,
            labelKey: 'orders.status.repair.new',
          },
        ]}
        comments={[]}
        lineItems={[]}
        products={[product()]}
        printForms={defaultPrintForms}
        clientDevices={[]}
        catalogProducts={[catalogProduct()]}
        paidAmount={0}
        isReadOnly={false}
        canAddComment={false}
        canAcceptPayment={true}
        canRefundPayment={true}
        canCreateOrders={true}
        onCreateOrder={vi.fn()}
        createOrderHref='/?page=orders&ordersTab=orders&createOrder=repair'
        onClose={vi.fn()}
        onAddComment={vi.fn()}
        onAddLineItem={vi.fn()}
        onReplaceLineItem={vi.fn()}
        onRemoveLineItem={vi.fn()}
        onUpdateLineItem={vi.fn()}
        onReturnLineItem={vi.fn()}
        onOpenRelatedSale={vi.fn()}
        onAcceptPayment={vi.fn()}
        onOpenPrint={vi.fn()}
        onRefundPayment={vi.fn()}
        onDiscountChange={vi.fn()}
        onOpenClientCard={vi.fn()}
        onSupplierOrderCreated={vi.fn(async () => undefined)}
        onCreateClientDevice={vi.fn(async () => true)}
        onUpdateClientDevice={vi.fn(async () => true)}
        onDeleteClientDevice={vi.fn(async () => true)}
        onUpdateProductModel={vi.fn(async () => true)}
        onError={vi.fn()}
        onSuccess={vi.fn()}
        onSaveMainInfo={vi.fn(async () => undefined)}
        onSaveUserNote={vi.fn(async () => undefined)}
        onChangeKit={vi.fn(async () => undefined)}
      />,
    );

    expect(screen.getByPlaceholderText('Comment')).toBeDisabled();
    expect(screen.getByLabelText('Repair status')).not.toBeDisabled();
  });

  it('does not enable related list scroll when there are fewer than six records', () => {
    const currentSale = sale({
      id: 'sale-current',
      recordNumber: 'S000001',
      kind: 'sale',
    });
    const relatedSales = Array.from({ length: 4 }, (_, index) =>
      sale({
        id: `sale-related-${index + 1}`,
        recordNumber: `S00000${index + 2}`,
        kind: 'sale',
        lineItems: [
          {
            id: `line-${index + 1}`,
            kind: 'product',
            name: `Product ${index + 1}`,
            price: 100,
            quantity: 1,
            warrantyPeriod: 0,
          },
        ],
      }),
    );

    const { container } = renderCard({
      saleOverride: currentSale,
      salesOverride: [currentSale, ...relatedSales],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Sales' }));
    relatedSales.forEach((relatedSale) => {
      expect(
        screen.getByRole('link', {
          name: new RegExp(relatedSale.recordNumber!, 'i'),
        }),
      ).toBeInTheDocument();
    });
    expect(
      container.querySelector('.order-related-list-scrollable'),
    ).toBeNull();
  });

  it('enables related list scroll when there are six or more records', () => {
    const currentSale = sale({
      id: 'sale-current',
      recordNumber: 'S000001',
      kind: 'sale',
    });
    const relatedSales = Array.from({ length: 6 }, (_, index) =>
      sale({
        id: `sale-related-${index + 1}`,
        recordNumber: `S00000${index + 2}`,
        kind: 'sale',
        lineItems: [
          {
            id: `line-${index + 1}`,
            kind: 'product',
            name: `Product ${index + 1}`,
            price: 100,
            quantity: 1,
            warrantyPeriod: 0,
          },
        ],
      }),
    );

    const { container } = renderCard({
      saleOverride: currentSale,
      salesOverride: [currentSale, ...relatedSales],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Sales' }));
    relatedSales.forEach((relatedSale) => {
      expect(
        screen.getByRole('link', {
          name: new RegExp(relatedSale.recordNumber!, 'i'),
        }),
      ).toBeInTheDocument();
    });
    expect(
      container.querySelector('.order-related-list-scrollable'),
    ).not.toBeNull();
  });

  it('shows supplier orders explicitly linked to the current sale card', () => {
    const currentSale = sale({
      id: 'sale-current',
      recordNumber: 'S000001',
      kind: 'sale',
      lineItems: [
        {
          id: 'line-1',
          kind: 'product',
          name: 'USB Cable',
          price: 100,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });
    const linkedOrder = supplierOrder({
      number: 'SO000010',
      note: buildSupplierOrderLinkNote('S000001', 'client-1'),
    });

    renderCard({
      saleOverride: currentSale,
      supplierOrders: [linkedOrder],
      lineItems: currentSale.lineItems ?? [],
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Supplier Order' }),
    );
    const linkedItem = screen.getByRole('button', {
      name: /SO000010/i,
    });
    expect(linkedItem).toBeInTheDocument();
    expect(
      within(linkedItem).getByText('USB Cable'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /Purchase request|Заявка/i,
      }),
    ).toBeInTheDocument();
  });

  it('opens supplier order status menu from related tab badge', async () => {
    const currentSale = sale({
      id: 'sale-current',
      recordNumber: 'S000001',
      kind: 'sale',
      lineItems: [
        {
          id: 'line-1',
          kind: 'product',
          name: 'USB Cable',
          price: 100,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });
    const linkedOrder = supplierOrder({
      number: 'SO000010',
      note: buildSupplierOrderLinkNote('S000001', 'client-1'),
      status: 'request',
    });

    renderCard({
      saleOverride: currentSale,
      supplierOrders: [linkedOrder],
      lineItems: currentSale.lineItems ?? [],
      canManageSupplierOrders: true,
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Supplier Order' }),
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: /Purchase request|Заявка/i,
      }),
    );

    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: /Ordered|Замовлено/i }),
    ).toBeInTheDocument();
  });

  it('does not show supplier orders that only match product names', () => {
    const currentSale = sale({
      id: 'sale-current',
      recordNumber: 'S000001',
      kind: 'sale',
      lineItems: [
        {
          id: 'line-1',
          kind: 'product',
          name: 'USB Cable',
          price: 100,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });
    const unrelatedOrder = supplierOrder({
      number: 'SO000099',
      note: 'Created manually without sale link',
    });

    renderCard({
      saleOverride: currentSale,
      supplierOrders: [unrelatedOrder],
      lineItems: currentSale.lineItems ?? [],
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Supplier Order' }),
    );
    expect(
      screen.getByText('No supplier orders linked to this sale.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /SO000099/i }),
    ).toBeNull();
  });

  it('shows a pay icon after payable supplier-order statuses', () => {
    const currentSale = sale({
      id: 'sale-current',
      recordNumber: 'S000001',
      kind: 'sale',
    });
    const linkedOrder = supplierOrder({
      number: 'SO000010',
      note: buildSupplierOrderLinkNote('S000001', 'client-1'),
      status: 'approved',
      paymentStatus: 'pending',
      total: 1550,
    });

    renderCard({
      saleOverride: currentSale,
      supplierOrders: [linkedOrder],
      canPaySupplierOrders: true,
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Supplier Order' }),
    );
    expect(
      screen.getByRole('button', {
        name: 'Pay supplier order SO000010',
      }),
    ).toBeInTheDocument();
  });

  it.each(['request', 'ordered', 'cancelled'] as const)(
    'hides the pay icon for %s supplier orders',
    (status) => {
      const currentSale = sale({
        id: 'sale-current',
        recordNumber: 'S000001',
        kind: 'sale',
      });
      const linkedOrder = supplierOrder({
        number: 'SO000010',
        note: buildSupplierOrderLinkNote('S000001', 'client-1'),
        status,
        paymentStatus: 'pending',
        total: 1550,
      });

      renderCard({
        saleOverride: currentSale,
        supplierOrders: [linkedOrder],
        canPaySupplierOrders: true,
      });

      fireEvent.click(
        screen.getByRole('button', { name: 'Supplier Order' }),
      );
      expect(
        screen.queryByRole('button', { name: /Pay supplier order/i }),
      ).toBeNull();
    },
  );

  it('hides the pay icon without finance.supplierOrders.pay', () => {
    const currentSale = sale({
      id: 'sale-current',
      recordNumber: 'S000001',
      kind: 'sale',
    });
    const linkedOrder = supplierOrder({
      number: 'SO000010',
      note: buildSupplierOrderLinkNote('S000001', 'client-1'),
      status: 'approved',
      paymentStatus: 'pending',
      total: 1550,
    });

    renderCard({
      saleOverride: currentSale,
      supplierOrders: [linkedOrder],
      canPaySupplierOrders: false,
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Supplier Order' }),
    );
    expect(
      screen.queryByRole('button', { name: /Pay supplier order/i }),
    ).toBeNull();
  });

  it('shows a green paid check instead of the pay icon when the supplier order is paid', () => {
    const currentSale = sale({
      id: 'sale-current',
      recordNumber: 'S000001',
      kind: 'sale',
    });

    renderCard({
      saleOverride: currentSale,
      supplierOrders: [
        supplierOrder({
          number: 'SO000010',
          note: buildSupplierOrderLinkNote('S000001', 'client-1'),
          status: 'approved',
          paymentStatus: 'paid',
          total: 1550,
        }),
      ],
      canPaySupplierOrders: false,
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Supplier Order' }),
    );
    expect(
      screen.getByRole('img', {
        name: 'Supplier order SO000010 is paid',
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Pay supplier order/i }),
    ).toBeNull();
  });

  it('hides pay and paid icons for zero-total and without-payment orders', () => {
    const currentSale = sale({
      id: 'sale-current',
      recordNumber: 'S000001',
      kind: 'sale',
    });

    const { unmount } = renderCard({
      saleOverride: currentSale,
      supplierOrders: [
        supplierOrder({
          number: 'SO000011',
          note: buildSupplierOrderLinkNote('S000001', 'client-1'),
          status: 'approved',
          paymentStatus: 'pending',
          total: 0,
        }),
      ],
      canPaySupplierOrders: true,
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Supplier Order' }),
    );
    expect(
      screen.queryByRole('button', { name: /Pay supplier order/i }),
    ).toBeNull();
    expect(
      screen.queryByRole('img', { name: /is paid/i }),
    ).toBeNull();
    unmount();

    renderCard({
      saleOverride: currentSale,
      supplierOrders: [
        supplierOrder({
          number: 'SO000012',
          note: buildSupplierOrderLinkNote('S000001', 'client-1'),
          status: 'approved',
          paymentStatus: 'without_payment',
          total: 1550,
        }),
      ],
      canPaySupplierOrders: true,
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Supplier Order' }),
    );
    expect(
      screen.queryByRole('button', { name: /Pay supplier order/i }),
    ).toBeNull();
    expect(
      screen.queryByRole('img', { name: /is paid/i }),
    ).toBeNull();
  });

  it('opens the pay modal and pays the supplier order', async () => {
    const currentSale = sale({
      id: 'sale-current',
      recordNumber: 'S000001',
      kind: 'sale',
    });
    const linkedOrder = supplierOrder({
      id: 'supplier-order-pay',
      number: 'SO000010',
      note: buildSupplierOrderLinkNote('S000001', 'client-1'),
      status: 'approved',
      paymentStatus: 'pending',
      total: 1550,
    });
    const onSupplierOrderCreated = vi.fn(async () => undefined);
    const onSuccess = vi.fn();

    renderCard({
      saleOverride: currentSale,
      supplierOrders: [linkedOrder],
      canPaySupplierOrders: true,
      onSupplierOrderCreated,
      onSuccess,
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Supplier Order' }),
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Pay supplier order SO000010',
      }),
    );

    expect(
      await screen.findByRole('heading', {
        name: 'Pay supplier order',
      }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Pay' }),
      ).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Pay' }));

    await waitFor(() =>
      expect(paySupplierOrderMock).toHaveBeenCalledWith(
        'supplier-order-pay',
        {
          cashboxId: 'cashbox-1',
          note: 'Payment for order SO000010',
        },
      ),
    );
    expect(onSupplierOrderCreated).toHaveBeenCalled();
    expect(onSuccess).toHaveBeenCalledWith('Order has been paid.');
  });

  it('keeps the pay modal open when payment fails', async () => {
    paySupplierOrderMock.mockRejectedValueOnce(
      new Error('pay failed'),
    );
    const currentSale = sale({
      id: 'sale-current',
      recordNumber: 'S000001',
      kind: 'sale',
    });
    const onError = vi.fn();

    renderCard({
      saleOverride: currentSale,
      supplierOrders: [
        supplierOrder({
          number: 'SO000010',
          note: buildSupplierOrderLinkNote('S000001', 'client-1'),
          status: 'stocked',
          paymentStatus: 'pending',
          total: 200,
        }),
      ],
      canPaySupplierOrders: true,
      onError,
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Supplier Order' }),
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Pay supplier order SO000010',
      }),
    );
    expect(
      await screen.findByRole('heading', {
        name: 'Pay supplier order',
      }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Pay' }),
      ).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Pay' }));

    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith('pay failed'),
    );
    expect(
      screen.getByRole('heading', { name: 'Pay supplier order' }),
    ).toBeInTheDocument();
  });

  it('issues a supplier order without payment from the card pay modal', async () => {
    const currentSale = sale({
      id: 'sale-current',
      recordNumber: 'S000001',
      kind: 'sale',
    });
    const onSuccess = vi.fn();

    renderCard({
      saleOverride: currentSale,
      supplierOrders: [
        supplierOrder({
          id: 'supplier-order-issue',
          number: 'SO000010',
          note: buildSupplierOrderLinkNote('S000001', 'client-1'),
          status: 'overdue',
          paymentStatus: 'pending',
          total: 200,
        }),
      ],
      canPaySupplierOrders: true,
      canIssueSupplierOrdersWithoutPayment: true,
      onSuccess,
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Supplier Order' }),
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Pay supplier order SO000010',
      }),
    );
    expect(
      await screen.findByRole('button', {
        name: 'Issue without payment',
      }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Issue without payment' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() =>
      expect(
        issueSupplierOrderWithoutPaymentMock,
      ).toHaveBeenCalledWith('supplier-order-issue'),
    );
    expect(onSuccess).toHaveBeenCalledWith(
      'Order issued without payment.',
    );
  });

  it('renders related orders and sales as browser links while preserving plain left click handling', () => {
    const currentSale = sale({
      id: 'repair-1',
      recordNumber: 'R000001',
      kind: 'repair',
      status: 'new',
      product: {
        id: 'product-1',
        article: '',
        name: 'Main device',
        serialNumber: '',
      },
    });
    const relatedSale = sale({
      id: 'sale-2',
      recordNumber: 'S000002',
      kind: 'sale',
      product: null,
      lineItems: [
        {
          id: 'line-sale',
          kind: 'product',
          name: 'Related sale item',
          price: 120,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    });
    const onOpenRelatedSale = vi.fn();

    renderCard({
      saleOverride: currentSale,
      salesOverride: [currentSale, relatedSale],
      onOpenRelatedSale,
      status: 'new',
    });

    const orderLink = screen.getByRole('link', { name: /r000001/i });
    expect(orderLink).toHaveAttribute(
      'href',
      '/?page=orders&ordersTab=orders&saleId=repair-1',
    );
    fireEvent.click(orderLink);
    expect(onOpenRelatedSale).toHaveBeenCalledWith(currentSale);

    fireEvent.click(screen.getByRole('button', { name: 'Sales' }));
    const saleLink = screen.getByRole('link', { name: /s000002/i });
    expect(saleLink).toHaveAttribute(
      'href',
      '/?page=orders&ordersTab=sales&saleId=sale-2',
    );
  });

  it('excludes inactive employees from master dropdown', () => {
    const employees: Employee[] = [
      {
        id: 'master-active',
        name: 'Active Master',
        phone: '',
        email: '',
        username: 'active-master',
        role: 'master',
        permissions: ['repairs.execute'],
        isActive: true,
        isRegistered: true,
        note: '',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'master-inactive',
        name: 'Inactive Master',
        phone: '',
        email: '',
        username: 'inactive-master',
        role: 'master',
        permissions: ['repairs.execute'],
        isActive: false,
        isRegistered: true,
        note: '',
        createdAt: now,
        updatedAt: now,
      },
    ];

    render(
      buildCardElement({
        saleOverride: {
          kind: 'repair',
          recordNumber: 'R000010',
        },
        employees,
      }),
    );

    const masterRow = screen.getByText('Master').closest('div');
    expect(masterRow).not.toBeNull();
    const masterSelect = within(masterRow as HTMLElement).getByRole(
      'combobox',
    );
    const options = within(masterSelect).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Select master',
      'Active Master',
    ]);
  });
});

describe('OrderDetailCard notes section', () => {
  it('keeps notes collapsed by default and saves user note from edit mode', async () => {
    const onSaveUserNote = vi.fn(async () => undefined);
    render(
      buildCardElement({
        saleOverride: {
          kind: 'repair',
          note: '(kits: charger)\nType: repair',
          userNote: '',
        },
        onSaveUserNote,
      }),
    );

    expect(
      screen.queryByText(/\(kits: charger\)/),
    ).not.toBeInTheDocument();
    fireEvent.click(
      document.querySelector(
        '.order-detail-note-toggle',
      ) as HTMLButtonElement,
    );
    expect(screen.getByText(/\(kits: charger\)/)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Edit note' }),
    );
    fireEvent.change(
      screen.getByPlaceholderText('Add your note...'),
      {
        target: { value: 'Call before pickup' },
      },
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Save note' }),
    );

    await waitFor(() => {
      expect(onSaveUserNote).toHaveBeenCalledWith(
        'Call before pickup',
      );
    });
  });

  it('keeps notes collapsed when only system note exists', () => {
    render(
      buildCardElement({
        saleOverride: {
          kind: 'repair',
          note: '(kits: charger)\nType: repair',
          userNote: '',
        },
      }),
    );

    expect(
      screen.queryByText(/\(kits: charger\)/),
    ).not.toBeInTheDocument();
    expect(
      document.querySelector('.order-detail-note-toggle'),
    ).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens notes for all users when userNote is non-empty', () => {
    render(
      buildCardElement({
        saleOverride: {
          kind: 'repair',
          note: '(kits: charger)\nType: repair',
          userNote: 'Call before pickup',
        },
      }),
    );

    expect(
      screen.getByText('Call before pickup'),
    ).toBeInTheDocument();
    expect(
      document.querySelector('.order-detail-note-toggle'),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('opens notes when userNote is set even if localStorage has noteOpen false', () => {
    window.localStorage.setItem(
      orderDetailSectionsStorageKey,
      JSON.stringify({
        'sale-1': { noteOpen: false },
      }),
    );

    render(
      buildCardElement({
        saleOverride: {
          id: 'sale-1',
          kind: 'repair',
          note: 'Type: repair',
          userNote: 'Shared note',
        },
      }),
    );

    expect(screen.getByText('Shared note')).toBeInTheDocument();
    expect(
      document.querySelector('.order-detail-note-toggle'),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps the note textarea and draft open when saving fails or another note syncs', async () => {
    const onSaveUserNote = vi
      .fn<OrderDetailCardProps['onSaveUserNote']>()
      .mockRejectedValueOnce(new Error('Conflict'))
      .mockResolvedValueOnce(undefined);
    const { rerender } = render(
      buildCardElement({
        saleOverride: {
          id: 'sale-1',
          kind: 'repair',
          note: 'Type: repair',
          userNote: '',
        },
        onSaveUserNote,
      }),
    );

    fireEvent.click(
      document.querySelector(
        '.order-detail-note-toggle',
      ) as HTMLButtonElement,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Edit note' }),
    );
    const textarea = screen.getByPlaceholderText(
      'Add your note...',
    ) as HTMLTextAreaElement;
    fireEvent.change(textarea, {
      target: { value: 'Call before pickup' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Save note' }),
    );

    await waitFor(() => {
      expect(onSaveUserNote).toHaveBeenCalledWith(
        'Call before pickup',
      );
      expect(
        screen.getByRole('button', { name: 'Save note' }),
      ).toBeEnabled();
    });
    expect(
      screen.getByPlaceholderText('Add your note...'),
    ).toHaveValue('Call before pickup');
    expect(
      screen.getByRole('button', { name: 'Cancel' }),
    ).toBeInTheDocument();

    // Conflict reload from another window must not wipe the unsaved draft.
    rerender(
      buildCardElement({
        saleOverride: {
          id: 'sale-1',
          kind: 'repair',
          note: 'Type: repair',
          userNote: 'First window note',
        },
        onSaveUserNote,
      }),
    );
    expect(
      screen.getByPlaceholderText('Add your note...'),
    ).toHaveValue('Call before pickup');

    fireEvent.click(
      screen.getByRole('button', { name: 'Save note' }),
    );
    await waitFor(() => {
      expect(onSaveUserNote).toHaveBeenCalledTimes(2);
      expect(
        screen.queryByPlaceholderText('Add your note...'),
      ).not.toBeInTheDocument();
    });
  });
});

describe('OrderDetailCard unbound serial issue warning', () => {
  const saleStatusOptions = [
    { key: 'new' as const, labelKey: 'orders.status.sale.new' },
    { key: 'issued' as const, labelKey: 'orders.status.sale.issued' },
  ];
  const repairStatusOptions = [
    { key: 'ready' as const, labelKey: 'orders.status.repair.ready' },
    {
      key: 'issued' as const,
      labelKey: 'orders.status.repair.issued',
    },
  ];
  const unboundProduct: OrderLineItem = {
    id: 'line-unbound',
    kind: 'product',
    productId: 'product-unbound',
    name: 'Splash cover',
    price: 100,
    quantity: 1,
    warrantyPeriod: 0,
    serialNumbers: [],
  };

  const selectIssuedAndSave = () => {
    fireEvent.change(screen.getByLabelText('Repair status'), {
      target: { value: 'issued' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Save changes' }),
    );
  };

  it('asks to continue before saving issued when a product has no serial', async () => {
    const onSaveMainInfo = vi.fn(async () => undefined);
    renderCard({
      saleOverride: { kind: 'sale', status: 'new' },
      status: 'new',
      statusOptions: saleStatusOptions,
      lineItems: [unboundProduct],
      paidAmount: 100,
      onSaveMainInfo,
    });

    selectIssuedAndSave();

    const alert = await screen.findByRole('alertdialog', {
      name: 'Serial numbers are not bound',
    });
    expect(
      within(alert).getByText('Splash cover'),
    ).toBeInTheDocument();
    expect(onSaveMainInfo).not.toHaveBeenCalled();

    fireEvent.click(
      within(alert).getByRole('button', { name: 'Cancel' }),
    );
    expect(onSaveMainInfo).not.toHaveBeenCalled();
    expect(
      screen.queryByRole('alertdialog', {
        name: 'Serial numbers are not bound',
      }),
    ).not.toBeInTheDocument();

    selectIssuedAndSave();
    fireEvent.click(
      within(
        await screen.findByRole('alertdialog', {
          name: 'Serial numbers are not bound',
        }),
      ).getByRole('button', { name: 'Continue' }),
    );

    await waitFor(() => {
      expect(onSaveMainInfo).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'issued' }),
      );
    });
  });

  it('saves issued without the warning when every product has a serial', async () => {
    const onSaveMainInfo = vi.fn(async () => undefined);
    renderCard({
      saleOverride: { kind: 'sale', status: 'new' },
      status: 'new',
      statusOptions: saleStatusOptions,
      lineItems: [
        {
          ...unboundProduct,
          serialNumbers: ['S000010'],
        },
      ],
      onSaveMainInfo,
    });

    selectIssuedAndSave();

    expect(
      screen.queryByRole('alertdialog', {
        name: 'Serial numbers are not bound',
      }),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(onSaveMainInfo).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'issued' }),
      );
    });
  });

  it('skips the warning for service-only cards', async () => {
    const onSaveMainInfo = vi.fn(async () => undefined);
    renderCard({
      saleOverride: { kind: 'sale', status: 'new' },
      status: 'new',
      statusOptions: saleStatusOptions,
      lineItems: [
        {
          id: 'svc-1',
          kind: 'service',
          name: 'Diagnostics',
          price: 250,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
      onSaveMainInfo,
    });

    selectIssuedAndSave();

    expect(
      screen.queryByRole('alertdialog', {
        name: 'Serial numbers are not bound',
      }),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(onSaveMainInfo).toHaveBeenCalled();
    });
  });

  it('saves issued without the serial warning when remaining payment is due', async () => {
    const onSaveMainInfo = vi.fn(async () => undefined);
    renderCard({
      saleOverride: { kind: 'repair', status: 'ready' },
      status: 'ready',
      statusOptions: repairStatusOptions,
      lineItems: [unboundProduct],
      paidAmount: 0,
      onSaveMainInfo,
    });

    selectIssuedAndSave();

    expect(
      screen.queryByRole('alertdialog', {
        name: 'Serial numbers are not bound',
      }),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(onSaveMainInfo).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'issued' }),
      );
    });
  });

  it('asks before saving a paid repair as issued when a product has no serial', async () => {
    const onSaveMainInfo = vi.fn(async () => undefined);
    renderCard({
      saleOverride: { kind: 'repair', status: 'ready' },
      status: 'ready',
      statusOptions: repairStatusOptions,
      lineItems: [unboundProduct],
      paidAmount: 100,
      onSaveMainInfo,
    });

    selectIssuedAndSave();

    expect(
      await screen.findByRole('alertdialog', {
        name: 'Serial numbers are not bound',
      }),
    ).toBeInTheDocument();
    expect(onSaveMainInfo).not.toHaveBeenCalled();
  });
});

describe('OrderDetailCard product purchase cost audit', () => {
  const saleStatusOptions = [
    { key: 'new' as const, labelKey: 'orders.status.sale.new' },
    { key: 'issued' as const, labelKey: 'orders.status.sale.issued' },
  ];
  const repairStatusOptions = [
    { key: 'inRepair' as const, labelKey: 'orders.status.repair.inRepair' },
    { key: 'issued' as const, labelKey: 'orders.status.repair.issued' },
  ];
  const repairFinanceEmployee: NonNullable<OrderDetailCardProps['currentEmployee']> = {
    id: 'emp-rep-fin',
    name: 'Olga Finance',
    phone: '+380501112233',
    email: 'olga@example.com',
    username: 'olga',
    role: 'manager',
    permissions: ['orders.view', 'orders.manage', 'finance.view'],
    isActive: true,
    isRegistered: true,
    note: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const saleFinanceEmployee: NonNullable<OrderDetailCardProps['currentEmployee']> = {
    ...repairFinanceEmployee,
    id: 'emp-sale-fin',
    role: 'sales',
    permissions: ['orders.view', 'sales.manage', 'finance.view'],
  };

  it('shows Audit next to Accept payment in repair and sale cards, removes legacy cost banners, and stays active after payment or first audit', () => {
    const missingCostProduct: OrderLineItem = {
      id: 'prod-audit-1',
      kind: 'product',
      name: 'Custom Glass',
      price: 500,
      quantity: 1,
      warrantyPeriod: 0,
      requiresCostAudit: true,
      costSnapshot: null,
      auditedCost: {
        status: 'known',
        unitCost: 150,
        totalCost: 150,
        method: 'manual',
        capturedAt: '2026-11-11T10:00:00.000Z',
      },
    };

    const queryClient = new QueryClient();
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        {buildCardElement({
          saleOverride: { kind: 'repair', status: 'inRepair', salePrice: 500 },
          status: 'inRepair',
          statusOptions: repairStatusOptions,
          lineItems: [missingCostProduct],
          paidAmount: 0,
          currentEmployee: repairFinanceEmployee,
        })}
      </QueryClientProvider>,
    );

    const paymentPanel = document.querySelector('.order-detail-payment-panel') as HTMLElement;
    expect(paymentPanel).toBeTruthy();
    const acceptBtn = within(paymentPanel).getByRole('button', { name: 'Accept payment' });
    const auditBtn = within(paymentPanel).getByRole('button', { name: 'Audit' });
    expect(screen.getAllByRole('button', { name: 'Audit' })).toHaveLength(1);
    expect(acceptBtn.parentElement).toBe(auditBtn.parentElement);
    expect(auditBtn).toBeEnabled();
    expect(screen.queryByText(/Missing cost data/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Known Cost Total/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Draft Estimate/i)).not.toBeInTheDocument();

    // Opens modal showing eligible product
    fireEvent.click(auditBtn);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Cost audit' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Sale card after payment & issue (isReadOnly = true) keeps Audit visible & enabled
    rerender(
      <QueryClientProvider client={queryClient}>
        {buildCardElement({
          saleOverride: {
            kind: 'sale',
            status: 'issued',
            salePrice: 500,
            paidAmount: 500,
            lineItems: [missingCostProduct],
          },
          salesOverride: [],
          status: 'issued',
          statusOptions: saleStatusOptions,
          lineItems: [missingCostProduct],
          paidAmount: 500,
          isReadOnly: true,
          canAddComment: false,
          canCreateOrders: false,
          currentEmployee: saleFinanceEmployee,
        })}
      </QueryClientProvider>,
    );

    const paidPaymentPanel = document.querySelector('.order-detail-payment-panel') as HTMLElement;
    const paidAuditBtn = within(paidPaymentPanel).getByRole('button', { name: 'Audit' });
    expect(paidAuditBtn).toBeEnabled();
    expect(
      within(paidPaymentPanel).getByRole('button', { name: 'Paid' }).parentElement,
    ).toBe(paidAuditBtn.parentElement);
  });

  it('hides Audit for services, priced stock products, and missing permissions', () => {
    const pricedStockProduct: OrderLineItem = {
      id: 'prod-stock-1',
      kind: 'product',
      productId: 'p1',
      name: 'Stock Battery',
      price: 400,
      quantity: 1,
      warrantyPeriod: 0,
      requiresCostAudit: false,
    };
    const serviceLine: OrderLineItem = {
      id: 'svc-1',
      kind: 'service',
      name: 'Diagnostics',
      price: 200,
      quantity: 1,
      warrantyPeriod: 1,
      requiresCostAudit: false,
    };
    const missingCostProduct: OrderLineItem = {
      id: 'prod-missing-1',
      kind: 'product',
      name: 'Custom Frame',
      price: 300,
      quantity: 1,
      warrantyPeriod: 0,
      requiresCostAudit: true,
    };

    // Services & priced stock products -> no Audit button
    const { rerender } = renderCard({
      saleOverride: { kind: 'repair', status: 'inRepair' },
      status: 'inRepair',
      statusOptions: repairStatusOptions,
      lineItems: [pricedStockProduct, serviceLine],
      currentEmployee: repairFinanceEmployee,
    });
    expect(screen.queryByRole('button', { name: 'Audit' })).not.toBeInTheDocument();

    // Missing finance.view -> no Audit button
    rerender(
      buildCardElement({
        saleOverride: {
          kind: 'repair',
          status: 'inRepair',
          lineItems: [missingCostProduct],
        },
        salesOverride: [],
        status: 'inRepair',
        statusOptions: repairStatusOptions,
        lineItems: [missingCostProduct],
        canCreateOrders: false,
        currentEmployee: {
          ...repairFinanceEmployee,
          permissions: ['orders.view', 'orders.manage'],
        },
      }),
    );
    expect(screen.queryByRole('button', { name: 'Audit' })).not.toBeInTheDocument();

    // Sale card with orders.manage instead of sales.manage -> no Audit button
    rerender(
      buildCardElement({
        saleOverride: {
          kind: 'sale',
          status: 'new',
          lineItems: [missingCostProduct],
        },
        salesOverride: [],
        status: 'new',
        statusOptions: saleStatusOptions,
        lineItems: [missingCostProduct],
        canCreateOrders: false,
        currentEmployee: repairFinanceEmployee,
      }),
    );
    expect(screen.queryByRole('button', { name: 'Audit' })).not.toBeInTheDocument();
  });
});

describe('OrderDetailCard stock label print forms', () => {
  beforeEach(() => {
    supplierOrderModalPrintForms.length = 0;
  });

  afterEach(() => {
    cleanup();
  });

  it('passes its print forms to the related supplier order receipt modal', () => {
    const savedForms = defaultPrintForms.map((form) => ({ ...form }));
    renderCard({ printForms: savedForms });

    const receiptModals = supplierOrderModalPrintForms.filter(
      (entry) => entry.canTakeOnCharge,
    );
    expect(receiptModals.length).toBeGreaterThan(0);
    expect(receiptModals.every((entry) => entry.printForms === savedForms)).toBe(true);
  });

  it('passes null while settings are loading (no built-in fallback)', () => {
    renderCard({ printForms: null });

    const receiptModals = supplierOrderModalPrintForms.filter(
      (entry) => entry.canTakeOnCharge,
    );
    expect(receiptModals.length).toBeGreaterThan(0);
    expect(receiptModals.every((entry) => entry.printForms === null)).toBe(true);
  });
});

describe('add service row and failed saves (multi-window)', () => {
  const diag: OrderLineItem = {
    id: 'line-diag',
    kind: 'service',
    serviceId: 'svc-diag',
    name: 'Діагностика',
    price: 250,
    quantity: 1,
    warrantyPeriod: 1,
  };
  const repairCatalog = {
    id: 'svc-repair',
    name: 'Ремонт',
    price: 1000,
    salePriceOptions: [900, 750],
    note: '',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const addRepairService = async (
    onAddLineItem: (item: Omit<OrderLineItem, 'id'>) => Promise<boolean>,
  ) => {
    getServiceCatalogItemsMock.mockResolvedValue([repairCatalog] as never);
    renderCard({
      saleOverride: { kind: 'repair', status: 'new', lineItems: [diag] },
      lineItems: [diag],
      onAddLineItem,
    });
    const nameInput = screen.getByPlaceholderText('Add service');
    fireEvent.change(nameInput, { target: { value: 'Ремонт' } });
    const priceInputs = screen.getAllByLabelText('Price');
    const entryPrice = priceInputs[priceInputs.length - 1];
    fireEvent.change(entryPrice, { target: { value: '750' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Add service' })[0]);
    await waitFor(() => expect(onAddLineItem).toHaveBeenCalledTimes(1));
    return { nameInput, entryPrice };
  };

  it('keeps the typed service and price when the save fails (e.g. 409)', async () => {
    const onAddLineItem = vi.fn(async () => false);
    const { nameInput, entryPrice } = await addRepairService(onAddLineItem);

    expect(onAddLineItem).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'service', name: 'Ремонт', price: 750 }),
    );
    await waitFor(() => expect(nameInput).toHaveValue('Ремонт'));
    expect(entryPrice).toHaveValue('750');
  });

  it('clears the add row after a successful save', async () => {
    const onAddLineItem = vi.fn(async () => true);
    const { nameInput } = await addRepairService(onAddLineItem);

    await waitFor(() => expect(nameInput).toHaveValue(''));
  });
});

describe('serial quick-add from a stock suggestion (multi-window)', () => {
  const pickSerialSuggestion = async (
    onAddLineItem: (item: Omit<OrderLineItem, 'id'>) => Promise<boolean>,
  ) => {
    renderCard({ catalogProducts: [], onAddLineItem });
    const searchInput = screen.getByPlaceholderText(PRODUCT_SEARCH_PLACEHOLDER);
    fireEvent.change(searchInput, { target: { value: 'S000003' } });
    await waitFor(() => {
      expect(screen.getByText('TerraE 30E INR18650 2900mAh')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('TerraE 30E INR18650 2900mAh'));
    await waitFor(() => expect(onAddLineItem).toHaveBeenCalledTimes(1));
    return searchInput;
  };

  it('keeps the typed search when the save fails (e.g. 409)', async () => {
    const onAddLineItem = vi.fn(async () => false);
    const searchInput = await pickSerialSuggestion(onAddLineItem);

    expect(onAddLineItem).toHaveBeenCalledWith(
      expect.objectContaining({ serialNumbers: ['S000003'] }),
    );
    await waitFor(() => expect(searchInput).toHaveValue('S000003'));
  });

  it('clears the row only after a successful save', async () => {
    const onAddLineItem = vi.fn(async () => true);
    const searchInput = await pickSerialSuggestion(onAddLineItem);

    await waitFor(() => expect(searchInput).toHaveValue(''));
  });

  it('ignores repeat clicks while the add is still saving', async () => {
    let resolveSave: (value: boolean) => void = () => undefined;
    const onAddLineItem = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveSave = resolve;
        }),
    );
    const searchInput = await pickSerialSuggestion(onAddLineItem);
    expect(searchInput).toHaveValue('S000003');

    fireEvent.click(screen.getByText('TerraE 30E INR18650 2900mAh'));
    expect(onAddLineItem).toHaveBeenCalledTimes(1);

    resolveSave(true);
    await waitFor(() => expect(searchInput).toHaveValue(''));
    expect(onAddLineItem).toHaveBeenCalledTimes(1);
  });
});
