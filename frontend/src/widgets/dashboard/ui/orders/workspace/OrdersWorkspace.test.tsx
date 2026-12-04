import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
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
import type { ComponentProps } from 'react';
import * as financeApi from '../../../../../entities/finance/api/financeApi';
import * as saleApi from '../../../../../entities/sale/api/saleApi';
import * as supplierOrderApi from '../../../../../entities/supplier-order/api/supplierOrderApi';
import type { Employee } from '../../../../../entities/employee/model/types';
import type { Sale } from '../../../../../entities/sale/model/types';
import type { Cashbox } from '../../../../../entities/finance/model/types';
import type { PrintForm } from '../../../../../entities/settings/model/types';
import * as clipboard from '../../../../../shared/lib/clipboard';
import { queryKeys } from '../../../../../shared/api/queryClient';
import { mergeSaleDetailUpdate } from '../../../../../entities/sale';
import { OrdersWorkspace } from './OrdersWorkspace';
import {
  activeOrdersFiltersStorageKey,
  emptyOrdersFilters,
} from './orders-workspace-shared';

const scrollDashboardMainToTopMock = vi.hoisted(() => vi.fn());

vi.mock('../../../../../shared/lib/scrollDashboardMain', () => ({
  scrollDashboardMainToTop: () => scrollDashboardMainToTopMock(),
}));

const {
  useSupplierOrdersQueryMock,
  acceptSalePaymentMock,
  refundSalePaymentMock,
  returnSaleLineItemToStockMock,
  returnSaleLineItemBySerialsMock,
  returnSaleMock,
  updateSaleFavoriteMock,
  updateSaleWorkspaceMock,
  getSaleByIdMock,
  getSalesPageMock,
  createFinanceTransactionMock,
  getCashboxesMock,
} = vi.hoisted(() => ({
  useSupplierOrdersQueryMock: vi.fn(() => ({
    data: [],
    isLoading: false,
    error: null,
    isError: false,
    isPending: false,
    isLoadingError: false,
    isRefetchError: false,
    isSuccess: true,
    status: 'success',
    fetchStatus: 'idle',
    refetch: vi.fn(),
  })),
  acceptSalePaymentMock: vi.fn(),
  refundSalePaymentMock: vi.fn(),
  returnSaleLineItemToStockMock: vi.fn(),
  returnSaleLineItemBySerialsMock: vi.fn(),
  returnSaleMock: vi.fn(),
  updateSaleFavoriteMock: vi.fn(),
  updateSaleWorkspaceMock: vi.fn(),
  getSaleByIdMock: vi.fn(),
  getSalesPageMock: vi.fn(),
  createFinanceTransactionMock: vi.fn(),
  getCashboxesMock: vi.fn(
    async (_options?: {
      includeArchived?: boolean;
    }): Promise<Cashbox[]> => [],
  ),
}));

vi.mock(
  '../../../../../entities/sale/api/saleApi',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../../../../entities/sale/api/saleApi')
      >();
    return {
      ...actual,
      acceptSalePayment: acceptSalePaymentMock,
      refundSalePayment: refundSalePaymentMock,
      returnSaleLineItemToStock: returnSaleLineItemToStockMock,
      returnSaleLineItemBySerials: returnSaleLineItemBySerialsMock,
      returnSale: returnSaleMock,
      updateSaleFavorite: updateSaleFavoriteMock,
      updateSaleWorkspace: updateSaleWorkspaceMock,
      getSaleById: getSaleByIdMock,
      getSalesPage: getSalesPageMock,
      useSalesPageQuery: (
        _enabled: boolean,
        params: {
          kind?: 'sale' | 'repair';
          page?: number;
          pageSize?: number;
        } = {},
      ) => {
        const rows = testSales.filter(
          (item) => !params.kind || item.kind === params.kind,
        );
        const page = params.page ?? 1;
        const pageSize = params.pageSize ?? 30;
        const start = (page - 1) * pageSize;
        return {
          data: {
            items: rows.slice(start, start + pageSize),
            total: rows.length,
            page,
            pageSize,
          },
          isSuccess: true,
          isLoading: false,
          isFetching: false,
          error: null,
        };
      },
    };
  },
);
vi.mock(
  '../../../../../entities/finance/api/financeApi',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../../../../entities/finance/api/financeApi')
      >();
    return {
      ...actual,
      createFinanceTransaction: createFinanceTransactionMock,
      getCashboxes: getCashboxesMock,
    };
  },
);

const restoreApiMocks = () => {
  useSupplierOrdersQueryMock.mockImplementation(() => ({
    data: [],
    isLoading: false,
    error: null,
    isError: false,
    isPending: false,
    isLoadingError: false,
    isRefetchError: false,
    isSuccess: true,
    status: 'success',
    fetchStatus: 'idle',
    refetch: vi.fn(),
  }));
  getCashboxesMock.mockImplementation(
    async (): Promise<Cashbox[]> => [],
  );

  vi.spyOn(
    supplierOrderApi,
    'useSupplierOrdersQuery',
  ).mockImplementation(
    useSupplierOrdersQueryMock as unknown as typeof supplierOrderApi.useSupplierOrdersQuery,
  );
  vi.spyOn(
    supplierOrderApi,
    'invalidateSupplierOrderQueries',
  ).mockResolvedValue(undefined);
  vi.spyOn(saleApi, 'acceptSalePayment').mockImplementation(
    acceptSalePaymentMock,
  );
  vi.spyOn(saleApi, 'refundSalePayment').mockImplementation(
    refundSalePaymentMock,
  );
  vi.spyOn(saleApi, 'returnSaleLineItemToStock').mockImplementation(
    returnSaleLineItemToStockMock,
  );
  vi.spyOn(saleApi, 'returnSaleLineItemBySerials').mockImplementation(
    returnSaleLineItemBySerialsMock,
  );
  vi.spyOn(saleApi, 'returnSale').mockImplementation(returnSaleMock);
  vi.spyOn(saleApi, 'updateSaleFavorite').mockImplementation(
    updateSaleFavoriteMock,
  );
  vi.spyOn(saleApi, 'updateSaleWorkspace').mockImplementation(
    updateSaleWorkspaceMock,
  );
  vi.spyOn(saleApi, 'getSaleById').mockImplementation(
    getSaleByIdMock,
  );
  vi.spyOn(saleApi, 'getSalesPage').mockImplementation(
    getSalesPageMock,
  );
  vi.spyOn(financeApi, 'createFinanceTransaction').mockImplementation(
    createFinanceTransactionMock,
  );
  vi.spyOn(financeApi, 'getCashboxes').mockImplementation(
    getCashboxesMock,
  );
};

beforeEach(() => {
  vi.restoreAllMocks();
  scrollDashboardMainToTopMock.mockReset();
  acceptSalePaymentMock.mockReset();
  refundSalePaymentMock.mockReset();
  returnSaleLineItemToStockMock.mockReset();
  returnSaleLineItemBySerialsMock.mockReset();
  returnSaleMock.mockReset();
  updateSaleFavoriteMock.mockReset();
  updateSaleWorkspaceMock.mockReset();
  getSaleByIdMock.mockReset();
  getSalesPageMock.mockReset();
  createFinanceTransactionMock.mockReset();
  useSupplierOrdersQueryMock.mockReset();
  getCashboxesMock.mockReset();
  restoreApiMocks();
});

/** Card shows Accept payment in header + payment panel; prefer header CTA. */
const clickHeaderAcceptPayment = async () => {
  const buttons = await screen.findAllByRole('button', {
    name: 'Accept payment',
  });
  const header = buttons.find((button) =>
    button.classList.contains('order-detail-header-pay-button'),
  );
  fireEvent.click(header ?? buttons[0]);
};

const employee: Employee = {
  id: 'manager-1',
  name: 'Manager',
  phone: '',
  email: '',
  username: 'manager',
  role: 'manager',
  permissions: [
    'orders.view',
    'orders.manage',
    'finance.orders.pay',
    'finance.sales.pay',
  ],
  allowedCashboxIds: [
    'cashbox-1',
    'cashbox-2',
    'cashbox-main',
    'cashbox-non-cash',
    'cashbox-a',
    'cashbox-b',
  ],
  isActive: true,
  isRegistered: true,
  note: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const sale: Sale = {
  id: 'sale-1',
  recordNumber: 'R000001',
  saleDate: '2026-01-01T00:00:00.000Z',
  quantity: 1,
  salePrice: 0,
  kind: 'repair',
  status: 'new',
  paidAmount: 0,
  isFavorite: false,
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
    id: 'product-1',
    article: 'ART-1',
    name: 'Device',
    serialNumber: '',
  },
  manager: {
    id: 'manager-1',
    name: 'Manager',
    role: 'manager',
  },
  master: null,
  issuedBy: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const cashbox = {
  id: 'cashbox-1',
  name: 'Основная',
  balances: { UAH: 5000, USD: 0 },
  enabledCurrencies: { UAH: true, USD: false },
  isDefault: true,
  isNonCash: false,
  isArchived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const printForm: PrintForm = {
  id: 'receipt',
  title: 'Receipt',
  type: 'receipt',
  content: '<p>{{orderNumber}}</p>',
  contentFormat: 'html',
  pageSize: 'A4',
  orientation: 'portrait',
  isActive: true,
  sortOrder: 10,
};

const testSales: Sale[] = [];

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

const renderWorkspace = (
  props: Partial<ComponentProps<typeof OrdersWorkspace>> = {},
  options: { queryClient?: QueryClient } = {},
) => {
  testSales.length = 0;
  (props.sales ?? []).forEach((sale) => testSales.push(sale));
  getSaleByIdMock.mockImplementation(async (saleId: string) => {
    const sale = testSales.find((item) => item.id === saleId);
    if (!sale) {
      throw new Error(`Sale ${saleId} not found`);
    }
    return sale;
  });
  getSalesPageMock.mockImplementation(async (params = {}) => {
    const kind = params.kind;
    const rows = testSales.filter(
      (item) => !kind || item.kind === kind,
    );
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 30;
    const start = (page - 1) * pageSize;
    return {
      items: rows.slice(start, start + pageSize),
      total: rows.length,
      page,
      pageSize,
    };
  });
  const queryClient = options.queryClient ?? createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <OrdersWorkspace
        sales={[]}
        employees={[]}
        isLoading={false}
        activeTab='orders'
        visibleTabs={['orders', 'sales']}
        searchValue=''
        currentEmployee={employee}
        canCreateOrders={true}
        onActiveTabChange={vi.fn()}
        onSearchChange={vi.fn()}
        onCreateOrder={vi.fn()}
        createOrderHref='/?page=orders&ordersTab=orders&createOrder=repair'
        getCreateOrderHref={(tab) =>
          `/?page=orders&ordersTab=${tab}&createOrder=${tab === 'sales' ? 'sale' : 'repair'}`
        }
        onSaleUpdate={vi.fn()}
        onError={vi.fn()}
        onSuccess={vi.fn()}
        onOpenClientCard={vi.fn()}
        products={[]}
        clientDevices={[]}
        catalogProducts={[]}
        printForms={[]}
        labelPrintForms={[]}
        printCompanySettings={{
          serviceName: 'Service CRM',
          company: 'Service CRM',
          companyAddress: '',
          companyId: '',
          companyIban: '',
          companyEmail: '',
          companySite: '',
        }}
        onCreateClientDevice={vi.fn(async () => true)}
        onUpdateClientDevice={vi.fn(async () => true)}
        onDeleteClientDevice={vi.fn(async () => true)}
        onUpdateProductModel={vi.fn(async () => true)}
        {...props}
      />
    </QueryClientProvider>,
  );
};

describe('OrdersWorkspace', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.clearAllMocks();
  });
  it('does not enable supplier orders query when no order card is open', async () => {
    renderWorkspace({
      currentEmployee: {
        ...employee,
        permissions: [...employee.permissions, 'supplierOrders.view'],
      },
    });

    await waitFor(() => {
      expect(useSupplierOrdersQueryMock).toHaveBeenCalledWith(false);
    });
  });

  it('reports selected sale id when opening and closing an order card', async () => {
    const onSelectedSaleIdChange = vi.fn();
    renderWorkspace({
      sales: [sale],
      onSelectedSaleIdChange,
    });

    const orderLink = screen.getByRole('link', { name: /r000001/i });
    expect(orderLink).toHaveAttribute(
      'href',
      '/?page=orders&ordersTab=orders&saleId=sale-1',
    );
    fireEvent.click(orderLink);

    expect(onSelectedSaleIdChange).toHaveBeenCalledWith('sale-1');
    expect(
      await screen.findByLabelText('Order card'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Close order card'));

    expect(onSelectedSaleIdChange).toHaveBeenCalledWith(null);
  });

  it('scrolls the order card into view when opening from the order number link', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(
      (callback) => {
        callback(0);
        return 0;
      },
    );

    renderWorkspace({
      sales: [sale],
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));

    expect(
      await screen.findByLabelText('Order card'),
    ).toBeInTheDocument();
    expect(scrollDashboardMainToTopMock).toHaveBeenCalledTimes(1);
  });

  it('scrolls the order card into view when opening from the device serial button', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(
      (callback) => {
        callback(0);
        return 0;
      },
    );

    renderWorkspace({
      sales: [
        {
          ...sale,
          product: {
            ...sale.product!,
            serialNumber: 'R0035759',
          },
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', { name: /s\/n: r0035759/i }),
    );

    expect(
      await screen.findByLabelText('Order card'),
    ).toBeInTheDocument();
    expect(scrollDashboardMainToTopMock).toHaveBeenCalledTimes(1);
  });

  it('copies the device name and the client name from the orders list', async () => {
    const copySpy = vi
      .spyOn(clipboard, 'copyTextToClipboard')
      .mockResolvedValue(true);
    renderWorkspace({
      sales: [
        {
          ...sale,
          product: {
            ...sale.product!,
            name: 'Saturn TV',
            serialNumber: 'R0035759',
          },
        },
      ],
    });

    const deviceCell = document.querySelector(
      '.order-device-cell',
    ) as HTMLElement;
    const deviceCopies = within(deviceCell).getAllByRole('button', {
      name: 'Copy',
    });
    expect(deviceCopies).toHaveLength(1);
    const serialButton = within(deviceCell).getByRole('button', {
      name: /s\/n: r0035759/i,
    });
    expect(serialButton.closest('.copyable-value')).toBeNull();
    fireEvent.click(deviceCopies[0]);
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('Saturn TV');
    });

    const clientCell = document.querySelector(
      '.orders-client-cell',
    ) as HTMLElement;
    fireEvent.click(
      within(clientCell).getAllByRole('button', { name: 'Copy' })[0],
    );
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('Client');
    });

    const phoneRow = clientCell.querySelector('small') as HTMLElement;
    fireEvent.click(
      within(phoneRow).getByRole('button', { name: 'Copy' }),
    );
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('+380000000000');
    });
  });

  it('opens the order from the device name and keeps the sales client copy action', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(
      (callback) => {
        callback(0);
        return 0;
      },
    );
    renderWorkspace({
      sales: [
        {
          ...sale,
          product: {
            ...sale.product!,
            name: 'Saturn TV',
          },
        },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Saturn TV' }));
    expect(
      await screen.findByLabelText('Order card'),
    ).toBeInTheDocument();

    cleanup();
    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          kind: 'sale',
          product: {
            ...sale.product!,
            name: 'Phone case',
          },
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              name: 'Phone case',
              price: 100,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
    });

    const productCell = document.querySelector(
      '.order-device-cell',
    ) as HTMLElement;
    expect(
      within(productCell).getAllByRole('button', { name: 'Copy' }),
    ).toHaveLength(1);
    expect(screen.getByText('Phone case')).toBeInTheDocument();
    const salesClient = document.querySelector(
      '.orders-client-cell',
    ) as HTMLElement;
    const copySpy = vi
      .spyOn(clipboard, 'copyTextToClipboard')
      .mockResolvedValue(true);
    fireEvent.click(
      within(salesClient).getAllByRole('button', { name: 'Copy' })[0],
    );
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('Client');
    });
  });

  it.each([
    { kind: 'product', isRapidSale: false },
    { kind: 'product', isRapidSale: true },
    { kind: 'service', isRapidSale: false },
    { kind: 'service', isRapidSale: true },
  ] as const)(
    'copies the full current $kind name without opening the sale (rapid=$isRapidSale)',
    async ({ kind, isRapidSale }) => {
      const copySpy = vi
        .spyOn(clipboard, 'copyTextToClipboard')
        .mockResolvedValue(true);
      const onSelectedSaleIdChange = vi.fn();
      const name = 'Current item with a complete name that exceeds the visible Product column';
      renderWorkspace({
        activeTab: 'sales',
        onSelectedSaleIdChange,
        sales: [{
          ...sale,
          kind: 'sale',
          isRapidSale,
          product: { ...sale.product!, name: 'Removed item' },
          lineItems: [{
            id: 'current-item',
            kind,
            name: `  ${name}  `,
            price: 100,
            quantity: 1,
            warrantyPeriod: 0,
          }],
        }],
      });

      const cell = document.querySelector('.order-device-cell') as HTMLElement;
      const nameButton = within(cell).getByRole('button', { name });
      const nameValue = nameButton.closest('.copyable-value') as HTMLElement;
      expect(nameValue.parentElement).toBe(cell);
      fireEvent.click(within(nameValue).getByRole('button', { name: 'Copy' }));
      await waitFor(() => expect(copySpy).toHaveBeenCalledExactlyOnceWith(name));
      expect(screen.queryByLabelText('Sale card')).not.toBeInTheDocument();
      expect(onSelectedSaleIdChange).not.toHaveBeenCalledWith(sale.id);

      fireEvent.click(nameButton);
      expect(await screen.findByLabelText('Sale card')).toBeInTheDocument();
      expect(onSelectedSaleIdChange).toHaveBeenCalledWith(sale.id);
      expect(copySpy).toHaveBeenCalledTimes(1);
    },
  );

  it.each([false, true])(
    'copies each Sales serial independently and opens the sale from either serial (rapid=%s)',
    async (isRapidSale) => {
      const copySpy = vi
        .spyOn(clipboard, 'copyTextToClipboard')
        .mockResolvedValue(true);
      const onSelectedSaleIdChange = vi.fn();
      renderWorkspace({
        activeTab: 'sales',
        onSelectedSaleIdChange,
        sales: [{
          ...sale,
          kind: 'sale',
          isRapidSale,
          lineItems: [{
            id: 'current-item',
            kind: 'product',
            name: 'Adapter',
            price: 100,
            quantity: 2,
            warrantyPeriod: 0,
            serialNumbers: [' S000011 ', '', '  ', ' S000012 '],
          }],
        }],
      });

      const cell = document.querySelector('.order-device-cell') as HTMLElement;
      const serialRow = cell.querySelector('.order-sale-serials') as HTMLElement;
      expect(serialRow).toHaveTextContent('S/N: S000011, S000012');
      expect(serialRow.querySelectorAll('.order-sale-serial-value')).toHaveLength(2);
      expect(within(cell).getAllByRole('button', { name: 'Copy' })).toHaveLength(3);

      for (const serial of ['S000011', 'S000012']) {
        const serialButton = within(cell).getByRole('button', { name: `S/N: ${serial}` });
        const serialValue = serialButton.closest('.copyable-value') as HTMLElement;
        fireEvent.click(within(serialValue).getByRole('button', { name: 'Copy' }));
        await waitFor(() => expect(copySpy).toHaveBeenLastCalledWith(serial));
        expect(screen.queryByLabelText('Sale card')).not.toBeInTheDocument();
        expect(onSelectedSaleIdChange).not.toHaveBeenCalledWith(sale.id);
      }
      expect(copySpy.mock.calls.map(([value]) => value)).toEqual(['S000011', 'S000012']);

      for (const serial of ['S000011', 'S000012']) {
        fireEvent.click(within(cell).getByRole('button', { name: `S/N: ${serial}` }));
        expect(await screen.findByLabelText('Sale card')).toBeInTheDocument();
        fireEvent.click(screen.getByLabelText('Close order card'));
        await waitFor(() => expect(screen.queryByLabelText('Sale card')).not.toBeInTheDocument());
      }
      expect(onSelectedSaleIdChange).toHaveBeenCalledWith(sale.id);
      expect(copySpy).toHaveBeenCalledTimes(2);
    },
  );

  it('labels created date Created and hides Non-urgent term text', () => {
    renderWorkspace({ sales: [sale] });

    expect(
      screen.getByRole('columnheader', { name: 'Created' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Non-urgent')).not.toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('shows Urgent in the term column for urgent repairs', () => {
    renderWorkspace({
      sales: [{ ...sale, note: 'urgent repair' }],
    });

    expect(screen.getByText('Urgent')).toBeInTheDocument();
  });

  it('opens the order card when clicking the table row', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(
      (callback) => {
        callback(0);
        return 0;
      },
    );

    renderWorkspace({ sales: [sale] });

    fireEvent.click(
      screen.getByRole('link', { name: /r000001/i }).closest('tr')!,
    );
    expect(
      await screen.findByLabelText('Order card'),
    ).toBeInTheDocument();
  });

  it('scrolls to the top again when clicking the already open order number', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(
      (callback) => {
        callback(0);
        return 0;
      },
    );

    renderWorkspace({
      sales: [sale],
    });

    const orderLink = screen.getByRole('link', { name: /r000001/i });
    fireEvent.click(orderLink);
    expect(
      await screen.findByLabelText('Order card'),
    ).toBeInTheDocument();
    expect(scrollDashboardMainToTopMock).toHaveBeenCalledTimes(1);

    fireEvent.click(orderLink);
    expect(scrollDashboardMainToTopMock).toHaveBeenCalledTimes(2);
  });

  it('does not scroll when closing the order card', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(
      (callback) => {
        callback(0);
        return 0;
      },
    );

    renderWorkspace({
      sales: [sale],
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    expect(
      await screen.findByLabelText('Order card'),
    ).toBeInTheDocument();
    expect(scrollDashboardMainToTopMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('Close order card'));

    expect(
      screen.queryByLabelText('Order card'),
    ).not.toBeInTheDocument();
    expect(scrollDashboardMainToTopMock).toHaveBeenCalledTimes(1);
  });

  it('allows a master with role defaults to use the live feed composer', async () => {
    renderWorkspace({
      sales: [sale],
      currentEmployee: {
        ...employee,
        id: 'master-1',
        role: 'master',
        permissions: [],
      },
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));

    const commentInput =
      await screen.findByPlaceholderText('Comment');
    expect(commentInput).not.toBeDisabled();
    fireEvent.change(commentInput, {
      target: { value: 'Ready for diagnostics' },
    });
    expect(
      screen.getByRole('button', { name: 'Add' }),
    ).not.toBeDisabled();
  });

  it('opens the order card read-only for a kanban.use-only employee', async () => {
    renderWorkspace({
      sales: [sale],
      activeTab: 'kanban',
      visibleTabs: ['kanban'],
      canCreateOrders: false,
      currentEmployee: {
        ...employee,
        role: 'support',
        permissions: ['kanban.use'],
      },
    });

    fireEvent.click(screen.getByText('#R000001'));

    expect(
      await screen.findByLabelText('Order card'),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Comment')).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Add' }),
    ).toBeDisabled();

    fireEvent.click(
      screen.getByRole('button', { name: /Products/i }),
    );
    expect(
      screen.queryByRole('button', { name: 'Add product' }),
    ).not.toBeInTheDocument();
  });

  it('reloads the order and shows the conflict message on 409 from another window', async () => {
    const onError = vi.fn();
    const onSaleUpdate = vi.fn();
    updateSaleWorkspaceMock.mockRejectedValueOnce(
      new Error('Sale was modified by another user. Reload and try again.'),
    );

    renderWorkspace({
      sales: [sale],
      onError,
      onSaleUpdate,
    });
    const freshSale: Sale = {
      ...sale,
      updatedAt: '2026-01-01T00:05:00.000Z',
    };
    getSaleByIdMock.mockResolvedValue(freshSale);

    fireEvent.click(
      screen.getByRole('button', { name: 'New repair' }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Diagnostics' }),
    );

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(
        'Sale was updated by another user. Latest data loaded. Review the changes and retry.',
      );
    });
    expect(getSaleByIdMock).toHaveBeenCalledWith('sale-1');
    expect(onSaleUpdate).toHaveBeenCalledWith(freshSale);
  });

  it('sends only the new live feed comment so history is appended, not overwritten', async () => {
    updateSaleWorkspaceMock.mockImplementation(
      async (_saleId: string, payload: { timeline?: Sale['timeline'] }) => ({
        ...sale,
        timeline: [...(payload.timeline ?? []), ...sale.timeline],
        updatedAt: '2026-01-01T00:01:00.000Z',
      }),
    );
    renderWorkspace({ sales: [sale] });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    const commentInput = await screen.findByPlaceholderText('Comment');
    fireEvent.change(commentInput, {
      target: { value: 'Ready for diagnostics' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => {
      expect(updateSaleWorkspaceMock).toHaveBeenCalledTimes(1);
    });
    const [, payload] = updateSaleWorkspaceMock.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(payload).toEqual({
      timeline: [
        expect.objectContaining({
          kind: 'manual',
          message: 'Ready for diagnostics',
        }),
      ],
      expectedUpdatedAt: sale.updatedAt,
    });
  });

  it('shows an error when order status update fails', async () => {
    const onError = vi.fn();
    const onSaleUpdate = vi.fn();
    updateSaleWorkspaceMock.mockRejectedValueOnce(
      new Error('Backend API is unavailable.'),
    );

    renderWorkspace({
      sales: [sale],
      onError,
      onSaleUpdate,
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'New repair' }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Diagnostics' }),
    );

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(
        'Backend API is unavailable.',
      );
    });
    expect(onSaleUpdate).not.toHaveBeenCalled();
  });

  it('updates order status when crypto.randomUUID is unavailable on LAN HTTP', async () => {
    const randomUuidDescriptor = Object.getOwnPropertyDescriptor(
      crypto,
      'randomUUID',
    );
    Object.defineProperty(crypto, 'randomUUID', {
      configurable: true,
      value: undefined,
    });
    const onSaleUpdate = vi.fn();
    const updatedSale: Sale = {
      ...sale,
      status: 'diagnostics',
      timeline: [
        {
          id: 'fallback-id',
          author: 'Manager',
          message: 'Status changed.',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    };
    updateSaleWorkspaceMock.mockResolvedValueOnce(updatedSale);

    try {
      renderWorkspace({
        sales: [sale],
        onSaleUpdate,
      });

      fireEvent.click(
        screen.getByRole('button', { name: 'New repair' }),
      );
      fireEvent.click(
        await screen.findByRole('button', { name: 'Diagnostics' }),
      );

      await waitFor(() => {
        expect(onSaleUpdate).toHaveBeenCalledWith(updatedSale);
      });
      expect(updateSaleWorkspaceMock).toHaveBeenCalledWith(
        'sale-1',
        expect.objectContaining({
          status: 'diagnostics',
        }),
      );
      expect(
        updateSaleWorkspaceMock.mock.calls[0]?.[1].lineItems,
      ).toBeUndefined();
    } finally {
      if (randomUuidDescriptor) {
        Object.defineProperty(
          crypto,
          'randomUUID',
          randomUuidDescriptor,
        );
      }
    }
  });

  it('does not replace an order when status update returns an invalid response', async () => {
    const onError = vi.fn();
    const onSaleUpdate = vi.fn();
    updateSaleWorkspaceMock.mockResolvedValueOnce({
      sale,
    } as unknown as Sale);

    renderWorkspace({
      sales: [sale],
      onError,
      onSaleUpdate,
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'New repair' }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Diagnostics' }),
    );

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(
        'Unexpected sale workspace update response from API.',
      );
    });
    expect(onSaleUpdate).not.toHaveBeenCalled();
  });

  it('keeps rendering after a status update returns a sale without product snapshot', async () => {
    const onSaleUpdate = vi.fn();
    const updatedSale: Sale = {
      ...sale,
      status: 'diagnostics',
      product: null,
      lineItems: [
        {
          id: 'line-1',
          kind: 'product',
          name: 'Fallback device',
          price: 0,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: [],
        },
      ],
      timeline: [
        {
          id: 'timeline-1',
          author: 'Manager',
          message: 'Status changed.',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    };
    updateSaleWorkspaceMock.mockResolvedValueOnce(updatedSale);

    const { rerender } = renderWorkspace({
      sales: [sale],
      onSaleUpdate,
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'New repair' }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Diagnostics' }),
    );

    await waitFor(() => {
      expect(onSaleUpdate).toHaveBeenCalledWith(updatedSale);
    });

    const queryClient = createTestQueryClient();
    testSales.length = 0;
    testSales.push(updatedSale);
    rerender(
      <QueryClientProvider client={queryClient}>
        <OrdersWorkspace
          sales={[updatedSale]}
          employees={[]}
          isLoading={false}
          activeTab='orders'
          visibleTabs={['orders', 'sales']}
          searchValue=''
          currentEmployee={employee}
          canCreateOrders={true}
          onActiveTabChange={vi.fn()}
          onSearchChange={vi.fn()}
          onCreateOrder={vi.fn()}
          createOrderHref='/?page=orders&ordersTab=orders&createOrder=repair'
          getCreateOrderHref={(tab) =>
            `/?page=orders&ordersTab=${tab}&createOrder=${tab === 'sales' ? 'sale' : 'repair'}`
          }
          onSaleUpdate={onSaleUpdate}
          onError={vi.fn()}
          onSuccess={vi.fn()}
          onOpenClientCard={vi.fn()}
          products={[]}
          clientDevices={[]}
          catalogProducts={[]}
          printForms={[]}
          labelPrintForms={[]}
          printCompanySettings={{
            serviceName: 'Service CRM',
            company: 'Service CRM',
            companyAddress: '',
            companyId: '',
            companyIban: '',
            companyEmail: '',
            companySite: '',
          }}
          onCreateClientDevice={vi.fn(async () => true)}
          onUpdateClientDevice={vi.fn(async () => true)}
          onDeleteClientDevice={vi.fn(async () => true)}
          onUpdateProductModel={vi.fn(async () => true)}
        />
      </QueryClientProvider>,
    );

    expect(
      screen.getByRole('button', { name: 'Diagnostics' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Fallback device')).toBeInTheDocument();
  });

  it('saves a replacement repair device through the workspace API', async () => {
    const onSaleUpdate = vi.fn();
    const updatedSale: Sale = {
      ...sale,
      product: {
        ...sale.product!,
        name: 'Replacement device',
      },
      timeline: [
        {
          id: 'timeline-1',
          author: 'Manager',
          message: 'Manager updated order main information.',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    };
    updateSaleWorkspaceMock.mockResolvedValueOnce(updatedSale);

    renderWorkspace({
      sales: [sale],
      onSaleUpdate,
      clientDevices: [
        {
          id: 'device-2',
          clientId: 'client-1',
          clientName: 'Client',
          clientPhone: '+380000000000',
          name: 'Replacement device',
          serialNumber: '',
          note: '',
          source: 'repairOrder',
          isActive: true,
          canRemove: true,
          usageCount: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    fireEvent.click(await screen.findByLabelText('Change device'));
    fireEvent.click(
      screen.getByRole('button', { name: /Replacement device/ }),
    );
    fireEvent.click(screen.getByText('Save changes'));

    await waitFor(() => {
      expect(updateSaleWorkspaceMock).toHaveBeenCalledWith(
        'sale-1',
        expect.objectContaining({
          deviceName: 'Replacement device',
          serialNumber: '',
        }),
      );
      expect(onSaleUpdate).toHaveBeenCalledWith(updatedSale);
    });
  });

  it('accepts sale payment through sale API instead of raw finance transaction API', async () => {
    const onSaleUpdate = vi.fn();
    const paidSale: Sale = {
      ...sale,
      paidAmount: 290,
      status: 'paid',
      paymentHistory: [
        {
          id: 'payment-1',
          type: 'deposit',
          paymentMethod: 'cash',
          amount: 290,
          cashboxId: 'cashbox-1',
          cashboxName: 'Основная',
          author: 'Manager',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    };
    getCashboxesMock.mockResolvedValue([
      {
        id: 'cashbox-1',
        name: 'Основная',
        balances: { UAH: 500, USD: 0 },
        enabledCurrencies: { UAH: true, USD: false },
        isDefault: true,
        isNonCash: false,
        isArchived: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    acceptSalePaymentMock.mockResolvedValue(paidSale);
    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          kind: 'sale',
          status: 'reserved',
          salePrice: 290,
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              productId: 'product-1',
              name: 'Wireless Mouse',
              price: 290,
              quantity: 1,
              warrantyPeriod: 0,
              serialNumbers: [],
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.sales.pay',
          'finance.transactions.deposit',
          'finance.transactions.withdraw',
        ],
      },
      onSaleUpdate,
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    await clickHeaderAcceptPayment();
    let cashboxSelect: HTMLElement | undefined;
    await waitFor(() => {
      cashboxSelect = screen
        .getAllByRole('combobox')
        .find((select) =>
          Array.from(select.querySelectorAll('option')).some(
            (option) => option.value === 'cashbox-1',
          ),
        );
      expect(cashboxSelect).toBeTruthy();
    });
    fireEvent.change(cashboxSelect as HTMLSelectElement, {
      target: { value: 'cashbox-1' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Accept to cashbox' }),
    );

    await waitFor(() => {
      expect(acceptSalePaymentMock).toHaveBeenCalledWith('sale-1', {
        cashboxId: 'cashbox-1',
        amount: '290',
        paymentMethod: 'cash',
        action: 'deposit',
        targetStatus: 'issued',
        author: 'Manager',
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
        issuedById: '',
      });
    });
    expect(createFinanceTransactionMock).not.toHaveBeenCalled();
    expect(refundSalePaymentMock).not.toHaveBeenCalled();
    expect(onSaleUpdate).toHaveBeenCalledWith(paidSale);
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Accept to cashbox' }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByLabelText('Sale card')).toBeInTheDocument();
  });

  it('opens repair card payment as issue flow from Accept payment', async () => {
    const onSaleUpdate = vi.fn();
    const onSelectedSaleIdChange = vi.fn();
    const issuedSale: Sale = {
      ...sale,
      status: 'issued',
      paidAmount: 1250,
    };
    getCashboxesMock.mockResolvedValue([
      {
        id: 'cashbox-1',
        name: 'Основная',
        balances: { UAH: 5000, USD: 0 },
        enabledCurrencies: { UAH: true, USD: false },
        isDefault: true,
        isNonCash: false,
        isArchived: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    acceptSalePaymentMock.mockResolvedValue(issuedSale);

    renderWorkspace({
      sales: [
        {
          ...sale,
          lineItems: [
            {
              id: 'service-1',
              kind: 'service',
              name: 'Diagnostics',
              price: 1250,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.orders.pay',
          'finance.transactions.deposit',
        ],
      },
      onSaleUpdate,
      onSelectedSaleIdChange,
    });

    const orderLink = screen.getByRole('link', { name: /r000001/i });
    expect(orderLink).toHaveAttribute(
      'href',
      '/?page=orders&ordersTab=orders&saleId=sale-1',
    );
    fireEvent.click(orderLink);
    await clickHeaderAcceptPayment();
    expect(
      await screen.findByRole('button', { name: 'Accept and issue' }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Accept and issue' }),
    );

    await waitFor(() => {
      expect(acceptSalePaymentMock).toHaveBeenCalledWith('sale-1', {
        cashboxId: 'cashbox-1',
        amount: '1250',
        paymentMethod: 'cash',
        action: 'depositAndIssue',
        targetStatus: 'issued',
        author: 'Manager',
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
        issuedById: 'manager-1',
      });
    });
    expect(onSaleUpdate).toHaveBeenCalledWith(issuedSale);
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Accept and issue' }),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.queryByLabelText('Order card'),
    ).not.toBeInTheDocument();
    expect(onSelectedSaleIdChange).toHaveBeenCalledWith(null);
  });

  it('confirms Accept and issue when a product has no warehouse serial', async () => {
    const onSaleUpdate = vi.fn();
    const issuedSale: Sale = {
      ...sale,
      status: 'issued',
      paidAmount: 100,
    };
    getCashboxesMock.mockResolvedValue([
      {
        id: 'cashbox-1',
        name: 'Основная',
        balances: { UAH: 5000, USD: 0 },
        enabledCurrencies: { UAH: true, USD: false },
        isDefault: true,
        isNonCash: false,
        isArchived: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    acceptSalePaymentMock.mockResolvedValue(issuedSale);

    renderWorkspace({
      sales: [
        {
          ...sale,
          lineItems: [
            {
              id: 'product-1',
              kind: 'product',
              productId: 'stock-1',
              name: 'Splash cover',
              price: 100,
              quantity: 1,
              warrantyPeriod: 0,
              serialNumbers: [],
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.orders.pay',
          'finance.transactions.deposit',
        ],
      },
      onSaleUpdate,
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    await clickHeaderAcceptPayment();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Accept and issue' }),
    );

    const alert = await screen.findByRole('alertdialog', {
      name: 'Serial numbers are not bound',
    });
    expect(
      within(alert).getByText('Splash cover'),
    ).toBeInTheDocument();
    expect(acceptSalePaymentMock).not.toHaveBeenCalled();

    fireEvent.click(
      within(alert).getByRole('button', { name: 'Cancel' }),
    );
    expect(acceptSalePaymentMock).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole('button', { name: 'Accept and issue' }),
    );
    fireEvent.click(
      within(
        await screen.findByRole('alertdialog', {
          name: 'Serial numbers are not bound',
        }),
      ).getByRole('button', { name: 'Continue' }),
    );

    await waitFor(() => {
      expect(acceptSalePaymentMock).toHaveBeenCalledWith(
        'sale-1',
        expect.objectContaining({
          action: 'depositAndIssue',
          targetStatus: 'issued',
        }),
      );
    });
  });

  it('closes payment modal after successful issue without payment', async () => {
    const onSaleUpdate = vi.fn();
    const onSelectedSaleIdChange = vi.fn();
    const issuedSale: Sale = {
      ...sale,
      status: 'issued',
      paidAmount: 0,
    };
    getCashboxesMock.mockResolvedValue([cashbox]);
    acceptSalePaymentMock.mockResolvedValue(issuedSale);

    renderWorkspace({
      sales: [
        {
          ...sale,
          lineItems: [
            {
              id: 'service-1',
              kind: 'service',
              name: 'Diagnostics',
              price: 1250,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.orders.pay',
          'finance.transactions.deposit',
        ],
      },
      onSaleUpdate,
      onSelectedSaleIdChange,
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    await clickHeaderAcceptPayment();
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Issue without payment',
      }),
    );

    await waitFor(() => {
      expect(acceptSalePaymentMock).toHaveBeenCalledWith('sale-1', {
        cashboxId: undefined,
        amount: '1250',
        paymentMethod: 'cash',
        action: 'issueWithoutPayment',
        targetStatus: 'issued',
        author: 'Manager',
        expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
        issuedById: 'manager-1',
      });
    });
    expect(onSaleUpdate).toHaveBeenCalledWith(issuedSale);
    await waitFor(() => {
      expect(
        screen.queryByRole('button', {
          name: 'Issue without payment',
        }),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.queryByLabelText('Order card'),
    ).not.toBeInTheDocument();
    expect(onSelectedSaleIdChange).toHaveBeenCalledWith(null);
  });

  it('opens Accept payment when card Save changes sets issued with remaining due', async () => {
    getCashboxesMock.mockResolvedValue([cashbox]);

    renderWorkspace({
      sales: [
        {
          ...sale,
          status: 'ready',
          paidAmount: 350,
          lineItems: [
            {
              id: 'service-1',
              kind: 'service',
              name: 'Diagnostics',
              price: 2500,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.orders.pay',
          'finance.transactions.deposit',
        ],
      },
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    expect(
      await screen.findByLabelText('Order card'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/repair status/i), {
      target: { value: 'issued' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Save changes' }),
    );

    expect(
      await screen.findByRole('dialog', { name: 'Accept payment' }),
    ).toBeInTheDocument();
    expect(updateSaleWorkspaceMock).not.toHaveBeenCalled();
  });

  it('matches top search by normalized client phone digits', () => {
    renderWorkspace({
      sales: [
        {
          ...sale,
          client: {
            ...sale.client,
            phone: '095 289 82 07',
          },
        },
      ],
      searchValue: '0952898207',
    });

    expect(
      screen.getByRole('link', { name: /r000001/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Orders not found.'),
    ).not.toBeInTheDocument();
  });

  it('matches top search by additional phone in client snapshot', () => {
    renderWorkspace({
      sales: [
        {
          ...sale,
          client: {
            ...sale.client,
            phone: '+380671112233',
            phones: ['+380671112233', '+380952898207'],
          },
        },
      ],
      searchValue: '0952898207',
    });

    expect(
      screen.getByRole('link', { name: /r000001/i }),
    ).toBeInTheDocument();
    expect(screen.getByTitle('+380671112233')).toBeInTheDocument();
    expect(screen.getByTitle('+380952898207')).toBeInTheDocument();
    expect(
      screen.queryByText('Orders not found.'),
    ).not.toBeInTheDocument();
  });

  it('matches client filter by normalized client phone digits', () => {
    renderWorkspace({
      sales: [
        {
          ...sale,
          client: {
            ...sale.client,
            phone: '+380952898207',
          },
        },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: /Filter/i }));
    fireEvent.change(
      screen.getByPlaceholderText(/client name or phone/i),
      {
        target: { value: '095 289 82 07' },
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(
      screen.getByRole('link', { name: /r000001/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Orders not found.'),
    ).not.toBeInTheDocument();
  });

  it('keeps payment modal open when opening print from payment modal', async () => {
    getCashboxesMock.mockResolvedValue([cashbox]);

    renderWorkspace({
      sales: [
        {
          ...sale,
          lineItems: [
            {
              id: 'service-1',
              kind: 'service',
              name: 'Diagnostics',
              price: 1250,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.orders.pay',
          'finance.transactions.deposit',
        ],
      },
      printForms: [printForm],
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    await clickHeaderAcceptPayment();
    // Prefer payment-modal Print (text), not header icon "Print order".
    fireEvent.click(
      await screen.findByRole('button', { name: /^Print$/i }),
    );

    // Print dialog title is the order number (OrderPrintDialog).
    expect(
      await screen.findByRole('dialog', { name: 'R000001' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Accept to cashbox' }),
    ).toBeInTheDocument();
  });

  it('defaults orders and sales page size to 30 rows', () => {
    const repairSales = Array.from({ length: 31 }, (_, index) => ({
      ...sale,
      id: `repair-${index + 1}`,
      recordNumber: `R${String(index + 1).padStart(6, '0')}`,
      saleDate: `2026-01-${String((index % 28) + 1).padStart(2, '0')}T00:00:00.000Z`,
    }));
    const { unmount } = renderWorkspace({
      activeTab: 'orders',
      sales: repairSales,
    });

    expect(screen.getByLabelText('Rows per page')).toHaveValue('30');
    expect(
      screen.getAllByRole('link', { name: /^R\d{6}$/ }),
    ).toHaveLength(30);
    unmount();

    const productSales = repairSales.map((item, index) => ({
      ...item,
      id: `sale-${index + 1}`,
      kind: 'sale' as const,
      recordNumber: `S${String(index + 1).padStart(6, '0')}`,
    }));
    renderWorkspace({
      activeTab: 'sales',
      sales: productSales,
    });

    expect(screen.getByLabelText('Rows per page')).toHaveValue('30');
    expect(
      screen.getAllByRole('link', { name: /^S\d{6}$/ }),
    ).toHaveLength(30);
  });

  it('filters and updates starred repair orders', async () => {
    const onSaleUpdate = vi.fn();
    updateSaleFavoriteMock.mockResolvedValue({
      ...sale,
      isFavorite: true,
    });
    renderWorkspace({
      sales: [
        sale,
        {
          ...sale,
          id: 'sale-2',
          recordNumber: 'R000002',
          isFavorite: true,
        },
      ],
      onSaleUpdate,
    });

    expect(
      screen.getByRole('link', { name: 'R000001' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'R000002' }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Show starred orders' }),
    );

    expect(
      screen.queryByRole('link', { name: 'R000001' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'R000002' }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Show all orders' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Star R000001' }),
    );

    expect(updateSaleFavoriteMock).toHaveBeenCalledWith('sale-1', {
      isFavorite: true,
      expectedUpdatedAt: sale.updatedAt,
    });
    expect(onSaleUpdate).toHaveBeenCalledWith({
      ...sale,
      isFavorite: true,
    });
    await waitFor(() => {
      expect(onSaleUpdate).toHaveBeenCalledWith({
        ...sale,
        isFavorite: true,
      });
    });
  });

  it('serializes overlapping line-item updates with the latest expectedUpdatedAt', async () => {
    const saleWithService: Sale = {
      ...sale,
      kind: 'sale',
      recordNumber: 'r000704',
      lineItems: [
        {
          id: 'item-1',
          kind: 'service',
          name: 'Postage',
          price: 2000,
          quantity: 3,
          warrantyPeriod: 30,
        },
      ],
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    let resolveFirst!: (value: Sale) => void;
    const firstPersist = new Promise<Sale>((resolve) => {
      resolveFirst = resolve;
    });
    const firstUpdated: Sale = {
      ...saleWithService,
      lineItems: [{ ...saleWithService.lineItems[0], quantity: 4 }],
      updatedAt: '2026-01-01T00:00:01.000Z',
    };
    const secondUpdated: Sale = {
      ...firstUpdated,
      lineItems: [{ ...firstUpdated.lineItems[0], quantity: 5 }],
      updatedAt: '2026-01-01T00:00:02.000Z',
    };
    updateSaleWorkspaceMock
      .mockImplementationOnce(() => firstPersist)
      .mockResolvedValueOnce(secondUpdated);

    renderWorkspace({
      activeTab: 'sales',
      sales: [saleWithService],
    });

    fireEvent.click(screen.getByRole('link', { name: /r000704/i }));
    const qtyInput = await screen.findByDisplayValue('3');
    fireEvent.change(qtyInput, { target: { value: '4' } });
    fireEvent.change(qtyInput, { target: { value: '5' } });

    await waitFor(() => {
      expect(updateSaleWorkspaceMock).toHaveBeenCalledTimes(1);
    });
    expect(
      updateSaleWorkspaceMock.mock.calls[0]?.[1].expectedUpdatedAt,
    ).toBe('2026-01-01T00:00:00.000Z');

    resolveFirst(firstUpdated);

    await waitFor(() => {
      expect(updateSaleWorkspaceMock).toHaveBeenCalledTimes(2);
    });
    expect(
      updateSaleWorkspaceMock.mock.calls[1]?.[1].expectedUpdatedAt,
    ).toBe('2026-01-01T00:00:01.000Z');
    expect(
      updateSaleWorkspaceMock.mock.calls[1]?.[1].lineItems?.[0],
    ).toMatchObject({
      quantity: 5,
    });
  });

  it('shows rapid sale label instead of client name in sales list', async () => {
    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          kind: 'sale',
          isRapidSale: true,
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              productId: 'product-1',
              name: 'Mouse',
              price: 100,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
          product: {
            id: 'product-1',
            article: 'ART-1',
            name: 'Mouse',
            serialNumber: '',
          },
        },
      ],
    });

    expect(
      document.querySelector('.orders-client-rapid-sale'),
    ).toHaveTextContent('Rapid sale');
    expect(
      screen.queryByRole('button', { name: 'Rapid sale' }),
    ).not.toBeInTheDocument();
    const rapidCopy = within(
      document.querySelector('.orders-client-cell') as HTMLElement,
    ).getByRole('button', { name: 'Copy' });
    const copySpy = vi
      .spyOn(clipboard, 'copyTextToClipboard')
      .mockResolvedValue(true);
    fireEvent.click(rapidCopy);
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('Rapid sale');
    });
    expect(
      screen.getByRole('columnheader', { name: 'Product' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Mouse')).toBeInTheDocument();
  });

  it('shows product, manager and unpaid paid amount on the sales tab', () => {
    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          kind: 'sale',
          recordNumber: 'r000726',
          salePrice: 1300,
          paidAmount: 0,
          manager: {
            id: 'manager-1',
            name: 'Olexandr',
            role: 'manager',
          },
          product: {
            id: 'product-1',
            article: 'ART-1',
            name: 'Phone case',
            serialNumber: '',
          },
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              name: 'Phone case',
              price: 1300,
              quantity: 1,
              warrantyPeriod: 0,
            },
            {
              id: 'li-2',
              kind: 'service',
              name: 'Setup',
              price: 0,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
    });

    expect(
      screen.getByRole('columnheader', { name: 'Product' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('columnheader', { name: 'Manager' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Phone case')).toBeInTheDocument();
    expect(screen.getByText('Olexandr')).toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(
      document.querySelector('.orders-money-unpaid'),
    ).toBeTruthy();
  });

  it.each([false, true])(
    'renders current Sales composition instead of the snapshot (rapid=%s)',
    async (isRapidSale) => {
      renderWorkspace({
        activeTab: 'sales',
        sales: [{
          ...sale,
          kind: 'sale',
          isRapidSale,
          product: { ...sale.product!, name: 'Removed diagnostics', serialNumber: 'REMOVED-SN' },
          lineItems: [
            { id: 'service', kind: 'service', name: 'Setup', price: 50, quantity: 1, warrantyPeriod: 0 },
            { id: 'first', kind: 'product', name: 'Adapter', price: 100, quantity: 1, warrantyPeriod: 0, serialNumbers: [' S000011 ', ' S000012 '] },
            { id: 'second', kind: 'product', name: 'Adapter', price: 100, quantity: 2, warrantyPeriod: 0 },
          ],
        }],
      });

      expect(screen.getByRole('button', { name: 'Adapter' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'S/N: S000011' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'S/N: S000012' })).toBeInTheDocument();
      expect(screen.getByText('+2')).toBeInTheDocument();
      expect(screen.queryByText('Removed diagnostics')).not.toBeInTheDocument();
      expect(screen.queryByText(/REMOVED-SN/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Show items in this order' }));
      const menu = await screen.findByRole('listbox');
      expect([...menu.querySelectorAll('strong')].map((node) => node.textContent)).toEqual(['Setup', 'Adapter', 'Adapter']);
      expect(within(menu).getAllByText('—')).toHaveLength(2);
    },
  );

  it('opens an empty sale from No items without restoring the old serial', async () => {
    renderWorkspace({
      activeTab: 'sales',
      sales: [{ ...sale, kind: 'sale', product: { ...sale.product!, serialNumber: 'REMOVED-SN' }, lineItems: [] }],
    });
    expect(screen.queryByText(/REMOVED-SN/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show items in this order' })).not.toBeInTheDocument();
    const cell = document.querySelector('.order-device-cell') as HTMLElement;
    expect(within(cell).queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'No items' }));
    expect(await screen.findByLabelText('Sale card')).toBeInTheDocument();
  });

  it.each([
    ['Removed diagnostics', false],
    ['REMOVED-SN', false],
    ['Setup', true],
    ['S000011', true],
  ])('matches Sales item search %s against current rows only', (searchValue, matches) => {
    renderWorkspace({
      activeTab: 'sales',
      searchValue,
      sales: [{
        ...sale,
        kind: 'sale',
        product: { ...sale.product!, name: 'Removed diagnostics', serialNumber: 'REMOVED-SN' },
        lineItems: [
          { id: 'first', kind: 'product', name: 'Adapter', price: 100, quantity: 1, warrantyPeriod: 0, serialNumbers: ['S000011'] },
          { id: 'service', kind: 'service', name: 'Setup', price: 50, quantity: 1, warrantyPeriod: 0 },
        ],
      }],
    });
    expect(screen.queryByRole('link', { name: /r000001/i }) !== null).toBe(matches);
  });

  it.each([
    ['Product name', 'Removed diagnostics', false],
    ['Product name', 'Adapter', true],
    ['Product name', 'Setup', false],
    ['Service name', 'Removed diagnostics', false],
    ['Service name', 'Setup', true],
  ])('filters %s by current %s rows', (placeholder, value, matches) => {
    renderWorkspace({
      activeTab: 'sales',
      sales: [{
        ...sale,
        kind: 'sale',
        product: { ...sale.product!, name: 'Removed diagnostics' },
        lineItems: [
          { id: 'first', kind: 'product', name: 'Adapter', price: 100, quantity: 1, warrantyPeriod: 0 },
          { id: 'service', kind: 'service', name: 'Setup', price: 50, quantity: 1, warrantyPeriod: 0 },
        ],
      }],
    });
    fireEvent.click(screen.getByRole('button', { name: /Filter/i }));
    fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.queryByRole('link', { name: /r000001/i }) !== null).toBe(matches);
  });

  it('does not show extra-lines control for a single-item sale', () => {
    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          kind: 'sale',
          recordNumber: 'r000802',
          product: {
            id: 'product-1',
            article: 'ART-1',
            name: 'Mouse',
            serialNumber: '',
          },
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              name: 'Mouse',
              price: 100,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
    });

    expect(screen.getByText('Mouse')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: 'Show items in this order',
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('+1')).not.toBeInTheDocument();
  });

  it('opens an extra-lines dropdown from +N without opening the sale card', async () => {
    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          id: 'sale-multi',
          kind: 'sale',
          recordNumber: 'r000801',
          salePrice: 1500,
          paidAmount: 0,
          product: {
            id: 'product-1',
            article: 'ART-1',
            name: 'Phone case',
            serialNumber: 'SN-CASE',
          },
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              productId: 'product-1',
              name: 'Phone case',
              price: 1300,
              quantity: 1,
              warrantyPeriod: 0,
              serialNumbers: ['SN-CASE'],
            },
            {
              id: 'li-2',
              kind: 'service',
              name: 'Setup',
              price: 200,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Show items in this order',
      }),
    );

    const menu = await screen.findByRole('listbox');
    expect(within(menu).getByText('Phone case')).toBeInTheDocument();
    expect(within(menu).getByText('Setup')).toBeInTheDocument();
    expect(within(menu).getByText('SN-CASE')).toBeInTheDocument();
    expect(within(menu).getByText('—')).toBeInTheDocument();
    const prices = [
      ...menu.querySelectorAll('.order-extra-lines-price'),
    ].map((el) => el.textContent ?? '');
    expect(prices[0]).toMatch(/1.?300/);
    expect(prices[1]).toMatch(/200/);
    expect(getSaleByIdMock).not.toHaveBeenCalled();
    expect(
      screen.queryByLabelText('Order card'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText('Sale card'),
    ).not.toBeInTheDocument();
  });

  it('still opens the sale card from the product name when extra lines exist', async () => {
    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          id: 'sale-multi',
          kind: 'sale',
          recordNumber: 'r000803',
          product: {
            id: 'product-1',
            article: 'ART-1',
            name: 'Phone case',
            serialNumber: '',
          },
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              name: 'Phone case',
              price: 1300,
              quantity: 1,
              warrantyPeriod: 0,
            },
            {
              id: 'li-2',
              kind: 'service',
              name: 'Setup',
              price: 0,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Phone case/i }),
    );

    expect(
      await screen.findByLabelText('Sale card'),
    ).toBeInTheDocument();
    expect(getSaleByIdMock).toHaveBeenCalled();
  });

  it('closes the extra-lines dropdown on outside click, Escape, and second +N click', async () => {
    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          id: 'sale-multi',
          kind: 'sale',
          recordNumber: 'r000804',
          product: {
            id: 'product-1',
            article: 'ART-1',
            name: 'Phone case',
            serialNumber: '',
          },
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              name: 'Phone case',
              price: 1300,
              quantity: 1,
              warrantyPeriod: 0,
            },
            {
              id: 'li-2',
              kind: 'service',
              name: 'Setup',
              price: 0,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
    });

    const trigger = screen.getByRole('button', {
      name: 'Show items in this order',
    });
    fireEvent.click(trigger);
    expect(await screen.findByRole('listbox')).toBeInTheDocument();

    fireEvent.click(trigger);
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    fireEvent.click(trigger);
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    fireEvent.click(trigger);
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
  });

  it('keeps only one extra-lines dropdown open at a time', async () => {
    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          id: 'sale-a',
          kind: 'sale',
          recordNumber: 'r000805',
          product: {
            id: 'product-a',
            article: 'ART-A',
            name: 'Alpha product',
            serialNumber: '',
          },
          lineItems: [
            {
              id: 'a-1',
              kind: 'product',
              name: 'Alpha product',
              price: 100,
              quantity: 1,
              warrantyPeriod: 0,
            },
            {
              id: 'a-2',
              kind: 'service',
              name: 'Alpha extra',
              price: 10,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
        {
          ...sale,
          id: 'sale-b',
          kind: 'sale',
          recordNumber: 'r000806',
          product: {
            id: 'product-b',
            article: 'ART-B',
            name: 'Beta product',
            serialNumber: '',
          },
          lineItems: [
            {
              id: 'b-1',
              kind: 'product',
              name: 'Beta product',
              price: 200,
              quantity: 1,
              warrantyPeriod: 0,
            },
            {
              id: 'b-2',
              kind: 'service',
              name: 'Beta extra',
              price: 20,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
    });

    const triggers = screen.getAllByRole('button', {
      name: 'Show items in this order',
    });
    fireEvent.click(triggers[0]);
    const firstMenu = await screen.findByRole('listbox');
    expect(
      within(firstMenu).getByText('Alpha extra'),
    ).toBeInTheDocument();

    fireEvent.click(triggers[1]);
    const secondMenu = await screen.findByRole('listbox');
    expect(
      within(secondMenu).getByText('Beta extra'),
    ).toBeInTheDocument();
    expect(
      within(secondMenu).queryByText('Alpha extra'),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole('listbox')).toHaveLength(1);
  });

  it('filters rapid sales from the sales filter panel', () => {
    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          id: 'sale-rapid',
          kind: 'sale',
          recordNumber: 'r000717',
          isRapidSale: true,
          product: {
            id: 'product-1',
            article: 'ART-1',
            name: 'Cable',
            serialNumber: '',
          },
        },
        {
          ...sale,
          id: 'sale-regular',
          kind: 'sale',
          recordNumber: 'r000726',
          isRapidSale: false,
          product: {
            id: 'product-1',
            article: 'ART-1',
            name: 'Case',
            serialNumber: '',
          },
        },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: /Filter/i }));
    expect(screen.getByText('Sale type')).toBeInTheDocument();
    expect(screen.queryByText('Repair type')).not.toBeInTheDocument();

    const saleTypeSelect = screen
      .getByText('Sale type')
      .parentElement?.querySelector('select') as HTMLSelectElement;
    fireEvent.change(saleTypeSelect, { target: { value: 'rapid' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(
      screen.getByRole('link', { name: /r000717/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /r000726/i }),
    ).not.toBeInTheDocument();
  });

  it('opens payment modal when pendingPaymentSale is provided', async () => {
    const onPendingPaymentSaleHandled = vi.fn();
    getCashboxesMock.mockResolvedValue([cashbox]);
    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          kind: 'sale',
          isRapidSale: true,
          salePrice: 100,
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              productId: 'product-1',
              name: 'Mouse',
              price: 100,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.sales.pay',
          'finance.transactions.deposit',
        ],
      },
      pendingPaymentSale: {
        ...sale,
        kind: 'sale',
        isRapidSale: true,
        salePrice: 100,
        lineItems: [
          {
            id: 'li-1',
            kind: 'product',
            productId: 'product-1',
            name: 'Mouse',
            price: 100,
            quantity: 1,
            warrantyPeriod: 0,
          },
        ],
      },
      onPendingPaymentSaleHandled,
    });

    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: 'Accept payment' }),
      ).toBeInTheDocument();
      expect(onPendingPaymentSaleHandled).toHaveBeenCalledTimes(1);
    });
  });

  it('shows kanban orders count as currently visible board cards', () => {
    renderWorkspace({
      activeTab: 'kanban',
      visibleTabs: ['orders', 'kanban'],
      sales: [
        {
          ...sale,
          id: 'sale-new',
          status: 'new',
          recordNumber: 'R000101',
        },
        {
          ...sale,
          id: 'sale-repair',
          status: 'inRepair',
          recordNumber: 'R000102',
        },
        {
          ...sale,
          id: 'sale-issued',
          status: 'issued',
          recordNumber: 'R000103',
        },
        {
          ...sale,
          id: 'sale-not-picked',
          status: 'notPickedUp',
          recordNumber: 'R000104',
        },
        {
          ...sale,
          id: 'sale-ready',
          status: 'ready',
          recordNumber: 'R000105',
        },
      ],
    });

    expect(screen.getByLabelText('Orders: 3')).toBeInTheDocument();
    expect(screen.getByText('#R000101')).toBeInTheDocument();
    expect(screen.getByText('#R000102')).toBeInTheDocument();
    expect(screen.getByText('#R000105')).toBeInTheDocument();
    expect(screen.queryByText('#R000103')).not.toBeInTheDocument();
    expect(screen.queryByText('#R000104')).not.toBeInTheDocument();
  });

  it('updates kanban orders count when search filters visible cards', () => {
    renderWorkspace({
      activeTab: 'kanban',
      visibleTabs: ['orders', 'kanban'],
      searchValue: 'Alpha',
      sales: [
        {
          ...sale,
          id: 'sale-match',
          status: 'new',
          recordNumber: 'R000201',
          client: { ...sale.client, name: 'Alpha Client' },
        },
        {
          ...sale,
          id: 'sale-hidden-match',
          status: 'issued',
          recordNumber: 'R000202',
          client: { ...sale.client, name: 'Alpha Issued' },
        },
        {
          ...sale,
          id: 'sale-other',
          status: 'diagnostics',
          recordNumber: 'R000203',
          client: { ...sale.client, name: 'Beta Client' },
        },
      ],
    });

    expect(screen.getByLabelText('Orders: 1')).toBeInTheDocument();
    expect(screen.getByText('#R000201')).toBeInTheDocument();
    expect(screen.queryByText('#R000202')).not.toBeInTheDocument();
    expect(screen.queryByText('#R000203')).not.toBeInTheDocument();
  });

  it('opens the matching order from the kanban Orders: 1 count', async () => {
    const onSelectedSaleIdChange = vi.fn();

    renderWorkspace({
      activeTab: 'kanban',
      visibleTabs: ['orders', 'kanban'],
      searchValue: 'Alpha',
      onSelectedSaleIdChange,
      sales: [
        {
          ...sale,
          id: 'sale-match',
          status: 'new',
          recordNumber: 'R000201',
          client: { ...sale.client, name: 'Alpha Client' },
        },
        {
          ...sale,
          id: 'sale-other',
          status: 'diagnostics',
          recordNumber: 'R000203',
          client: { ...sale.client, name: 'Beta Client' },
        },
      ],
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Orders: 1' }),
    );
    await waitFor(() => {
      expect(onSelectedSaleIdChange).toHaveBeenCalledWith(
        'sale-match',
      );
    });
  });

  it('keeps refinement cards on kanban when leftover order status filters omit refinement', () => {
    window.localStorage.setItem(
      activeOrdersFiltersStorageKey,
      JSON.stringify({
        orders: {
          ...emptyOrdersFilters,
          statuses: [
            'ready',
            'inRepair',
            'diagnostics',
            'waitingParts',
          ],
        },
        kanban: {
          ...emptyOrdersFilters,
          statuses: [
            'ready',
            'inRepair',
            'diagnostics',
            'waitingParts',
          ],
        },
      }),
    );

    renderWorkspace({
      activeTab: 'kanban',
      visibleTabs: ['orders', 'kanban'],
      sales: [
        {
          ...sale,
          id: 'sale-ready',
          status: 'ready',
          recordNumber: 'R000760',
        },
        {
          ...sale,
          id: 'sale-refinement',
          status: 'refinement',
          recordNumber: 'R000761',
        },
      ],
    });

    expect(screen.getByText('#R000760')).toBeInTheDocument();
    expect(screen.getByText('#R000761')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Clear all' }),
    ).not.toBeInTheDocument();
  });

  it('filters kanban by assigned master, not the creating manager', () => {
    const managerEmployee: Employee = {
      ...employee,
      id: 'olexandr-1',
      name: 'Olexandr Gryhoriev',
      role: 'manager',
    };
    const masterEmployee: Employee = {
      ...employee,
      id: 'kostia-1',
      name: 'Kostiantyn',
      role: 'master',
      permissions: ['orders.view', 'repairs.execute'],
    };

    renderWorkspace({
      activeTab: 'kanban',
      visibleTabs: ['orders', 'kanban'],
      employees: [managerEmployee, masterEmployee],
      sales: [
        {
          ...sale,
          id: 'sale-created-only',
          recordNumber: 'R000301',
          status: 'new',
          manager: {
            id: managerEmployee.id,
            name: managerEmployee.name,
            role: 'manager',
          },
          master: null,
        },
        {
          ...sale,
          id: 'sale-assigned-master',
          recordNumber: 'R000302',
          status: 'diagnostics',
          manager: {
            id: managerEmployee.id,
            name: managerEmployee.name,
            role: 'manager',
          },
          master: {
            id: masterEmployee.id,
            name: masterEmployee.name,
            role: 'master',
          },
        },
        {
          ...sale,
          id: 'sale-other-master',
          recordNumber: 'R000303',
          status: 'clientApproved',
          manager: {
            id: managerEmployee.id,
            name: managerEmployee.name,
            role: 'manager',
          },
          master: {
            id: 'other-master',
            name: 'Other Master',
            role: 'master',
          },
        },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: /Filter/i }));
    const masterToggle = document.querySelector(
      '.orders-filter-status-toggle',
    ) as HTMLButtonElement;
    expect(masterToggle).toBeTruthy();
    expect(masterToggle.textContent).toBe('All');
    fireEvent.click(masterToggle);

    expect(screen.getByLabelText('Without master')).toBeInTheDocument();
    expect(screen.getByLabelText('Kostiantyn')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Kostiantyn'));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(screen.getByLabelText('Orders: 1')).toBeInTheDocument();
    expect(screen.getByText('#R000302')).toBeInTheDocument();
    expect(screen.queryByText('#R000301')).not.toBeInTheDocument();
    expect(screen.queryByText('#R000303')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Master: Kostiantyn/i),
    ).toBeInTheDocument();
  });

  it('filters kanban by Without master and coworker union, and removes chips', async () => {
    const managerEmployee: Employee = {
      ...employee,
      id: 'olexandr-1',
      name: 'Olexandr Gryhoriev',
      role: 'manager',
    };
    const masterEmployee: Employee = {
      ...employee,
      id: 'kostia-1',
      name: 'Kostiantyn',
      role: 'master',
      permissions: ['orders.view', 'repairs.execute'],
    };

    const unassignedOrder: Sale = {
      ...sale,
      id: 'sale-unassigned',
      recordNumber: 'R000401',
      status: 'new',
      manager: {
        id: managerEmployee.id,
        name: managerEmployee.name,
        role: 'manager',
      },
      master: null,
    };
    const kostiantynOrder: Sale = {
      ...sale,
      id: 'sale-kostiantyn',
      recordNumber: 'R000402',
      status: 'diagnostics',
      manager: {
        id: managerEmployee.id,
        name: managerEmployee.name,
        role: 'manager',
      },
      master: {
        id: masterEmployee.id,
        name: masterEmployee.name,
        role: 'master',
      },
    };
    const otherMasterOrder: Sale = {
      ...sale,
      id: 'sale-other',
      recordNumber: 'R000403',
      status: 'inRepair',
      manager: {
        id: managerEmployee.id,
        name: managerEmployee.name,
        role: 'manager',
      },
      master: {
        id: 'other-master-id',
        name: 'Other Master',
        role: 'master',
      },
    };

    renderWorkspace({
      activeTab: 'kanban',
      visibleTabs: ['orders', 'kanban'],
      employees: [managerEmployee, masterEmployee],
      sales: [unassignedOrder, kostiantynOrder, otherMasterOrder],
    });

    fireEvent.click(screen.getByRole('button', { name: /Filter/i }));
    const masterToggle = document.querySelector(
      '.orders-filter-status-toggle',
    ) as HTMLButtonElement;
    fireEvent.click(masterToggle);

    fireEvent.click(screen.getByLabelText('Without master'));
    fireEvent.click(screen.getByLabelText('Kostiantyn'));

    expect(masterToggle.textContent).toBe('2 selected');

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(screen.getByLabelText('Orders: 2')).toBeInTheDocument();
    expect(screen.getByText('#R000401')).toBeInTheDocument();
    expect(screen.getByText('#R000402')).toBeInTheDocument();
    expect(screen.queryByText('#R000403')).not.toBeInTheDocument();

    expect(screen.getByText(/Master: Without master/i)).toBeInTheDocument();
    expect(screen.getByText(/Master: Kostiantyn/i)).toBeInTheDocument();

    const withoutMasterChip = screen
      .getByText(/Master: Without master/i)
      .closest('button')!;
    fireEvent.click(withoutMasterChip);

    expect(screen.getByLabelText('Orders: 1')).toBeInTheDocument();
    expect(screen.queryByText('#R000401')).not.toBeInTheDocument();
    expect(screen.getByText('#R000402')).toBeInTheDocument();

    const kostiantynChip = screen
      .getByText(/Master: Kostiantyn/i)
      .closest('button')!;
    fireEvent.click(kostiantynChip);

    expect(screen.getByLabelText('Orders: 3')).toBeInTheDocument();
    expect(screen.getByText('#R000401')).toBeInTheDocument();
    expect(screen.getByText('#R000402')).toBeInTheDocument();
    expect(screen.getByText('#R000403')).toBeInTheDocument();
  });

  it('renders Price and Paid columns in red for non-cash payments', async () => {
    const nonCashSale: Sale = {
      ...sale,
      id: 'repair-non-cash',
      recordNumber: 'R000951',
      paidAmount: 250,
      kind: 'repair',
      status: 'paid',
      lineItems: [
        {
          id: 'item-1',
          kind: 'product',
          name: 'JBL Speaker',
          price: 250,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
      paymentHistory: [
        {
          id: 'pay-1',
          type: 'deposit',
          paymentMethod: 'non-cash',
          amount: 250,
          cashboxId: 'cb-1',
          cashboxName: 'Bank',
          author: 'Admin',
          createdAt: '2026-09-21T12:00:00.000Z',
        },
      ],
    };

    renderWorkspace({
      activeTab: 'orders',
      sales: [nonCashSale],
    });

    const priceCells = document.querySelectorAll(
      '.orders-money-non-cash',
    );
    expect(priceCells.length).toBe(2);
    expect(priceCells[0].textContent).toContain('250');
    expect(priceCells[1].textContent).toContain('250');
  });

  it('filters cashboxes to non-cash cashboxes and selects the first one when toggling Non-cash', async () => {
    const cashboxA = {
      id: 'cashbox-a',
      name: 'Non-cash A',
      balances: { UAH: 100, USD: 0 },
      enabledCurrencies: { UAH: true, USD: false },
      isDefault: false,
      isNonCash: true,
      isArchived: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const cashboxB = {
      id: 'cashbox-b',
      name: 'Non-cash B',
      balances: { UAH: 200, USD: 0 },
      enabledCurrencies: { UAH: true, USD: false },
      isDefault: false,
      isNonCash: true,
      isArchived: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const defaultCashbox = {
      id: 'cashbox-main',
      name: 'Main Cash',
      balances: { UAH: 500, USD: 0 },
      enabledCurrencies: { UAH: true, USD: false },
      isDefault: true,
      isNonCash: false,
      isArchived: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    getCashboxesMock.mockResolvedValue([
      defaultCashbox,
      cashboxA,
      cashboxB,
    ]);

    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          kind: 'sale',
          status: 'reserved',
          salePrice: 200,
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              productId: 'product-1',
              name: 'Item',
              price: 200,
              quantity: 1,
              warrantyPeriod: 0,
              serialNumbers: [],
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.sales.pay',
          'finance.transactions.deposit',
        ],
      },
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    await clickHeaderAcceptPayment();

    let cashboxSelect: HTMLSelectElement | undefined;
    await waitFor(() => {
      cashboxSelect = screen
        .getAllByRole('combobox')
        .find((select) =>
          Array.from(select.querySelectorAll('option')).some(
            (option) => option.value === 'cashbox-main',
          ),
        ) as HTMLSelectElement;
      expect(cashboxSelect).toBeTruthy();
    });

    // Initial state: default cashbox selected, all 3 cashboxes present
    expect(cashboxSelect?.value).toBe('cashbox-main');
    expect(cashboxSelect?.options.length).toBe(3);

    // Toggle to Non-cash
    const paymentMethodBadge = screen.getByRole('button', {
      name: 'Cash',
    });
    fireEvent.click(paymentMethodBadge);

    // Now filtered to Non-cash A and Non-cash B, with Non-cash A auto-selected
    expect(
      screen.getByRole('button', { name: 'Non-cash' }),
    ).toBeInTheDocument();
    expect(cashboxSelect?.options.length).toBe(2);
    expect(cashboxSelect?.value).toBe('cashbox-a');

    // Switch to Non-cash B freely
    fireEvent.change(cashboxSelect as HTMLSelectElement, {
      target: { value: 'cashbox-b' },
    });
    expect(cashboxSelect?.value).toBe('cashbox-b');

    // Toggle back to Cash -> restores full list and reverts to default cashbox
    const nonCashBadge = screen.getByRole('button', {
      name: 'Non-cash',
    });
    fireEvent.click(nonCashBadge);

    expect(
      screen.getByRole('button', { name: 'Cash' }),
    ).toBeInTheDocument();
    expect(cashboxSelect?.options.length).toBe(3);
    expect(cashboxSelect?.value).toBe('cashbox-main');
  });

  it('shows toast error and stays cash when clicking Non-cash with no non-cash cashboxes configured', async () => {
    const onError = vi.fn();
    const defaultCashbox = {
      id: 'cashbox-main',
      name: 'Main Cash',
      balances: { UAH: 500, USD: 0 },
      enabledCurrencies: { UAH: true, USD: false },
      isDefault: true,
      isNonCash: false,
      isArchived: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    getCashboxesMock.mockResolvedValue([defaultCashbox]);

    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          kind: 'sale',
          status: 'reserved',
          salePrice: 200,
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              productId: 'product-1',
              name: 'Item',
              price: 200,
              quantity: 1,
              warrantyPeriod: 0,
              serialNumbers: [],
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.sales.pay',
          'finance.transactions.deposit',
        ],
      },
      onError,
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    await clickHeaderAcceptPayment();

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Cash' }),
      ).toBeInTheDocument();
    });

    // Click Cash badge to try switching to non-cash
    fireEvent.click(screen.getByRole('button', { name: 'Cash' }));

    expect(onError).toHaveBeenCalledWith(
      'No non-cash cashbox configured. Go to Settings to set one.',
    );
    // Method stays cash
    expect(
      screen.getByRole('button', { name: 'Cash' }),
    ).toBeInTheDocument();
  });

  it('blocks accepting payment on repair orders when employee lacks finance.orders.pay', async () => {
    renderWorkspace({
      activeTab: 'orders',
      sales: [
        {
          ...sale,
          kind: 'repair',
          status: 'new',
          salePrice: 500,
          lineItems: [
            {
              id: 'service-1',
              kind: 'service',
              name: 'Diagnostics',
              price: 500,
              quantity: 1,
              warrantyPeriod: 0,
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        role: 'support',
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.sales.pay',
          'finance.transactions.deposit',
        ],
      },
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));

    const payButtons = await screen.findAllByRole('button', {
      name: 'Accept payment',
    });
    expect(payButtons.length).toBeGreaterThan(0);
    payButtons.forEach((btn) => {
      expect(btn).toBeDisabled();
    });
  });

  it('blocks accepting payment on sales when employee lacks finance.sales.pay', async () => {
    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          kind: 'sale',
          status: 'reserved',
          salePrice: 200,
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              productId: 'product-1',
              name: 'Item',
              price: 200,
              quantity: 1,
              warrantyPeriod: 0,
              serialNumbers: [],
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        role: 'support',
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.orders.pay',
          'finance.transactions.deposit',
        ],
      },
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));

    const payButtons = await screen.findAllByRole('button', {
      name: 'Accept payment',
    });
    expect(payButtons.length).toBeGreaterThan(0);
    payButtons.forEach((btn) => {
      expect(btn).toBeDisabled();
    });
  });

  it('filters payment modal cashboxes by employee allowedCashboxIds for non-owner', async () => {
    const cashbox1 = {
      id: 'cashbox-1',
      name: 'Cashbox 1',
      balances: { UAH: 500, USD: 0 },
      enabledCurrencies: { UAH: true, USD: false },
      isDefault: true,
      isNonCash: false,
      isArchived: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const cashbox2 = {
      id: 'cashbox-2',
      name: 'Cashbox 2',
      balances: { UAH: 500, USD: 0 },
      enabledCurrencies: { UAH: true, USD: false },
      isDefault: false,
      isNonCash: false,
      isArchived: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    getCashboxesMock.mockResolvedValue([cashbox1, cashbox2]);

    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          kind: 'sale',
          status: 'reserved',
          paidAmount: 0,
          salePrice: 200,
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              productId: 'product-1',
              name: 'Mouse',
              price: 200,
              quantity: 1,
              warrantyPeriod: 0,
              serialNumbers: [],
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.sales.pay',
          'finance.transactions.deposit',
        ],
        allowedCashboxIds: ['cashbox-2'],
      },
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    await clickHeaderAcceptPayment();

    let cashboxSelect: HTMLSelectElement | undefined;
    await waitFor(() => {
      cashboxSelect = screen
        .getAllByRole('combobox')
        .find((select) =>
          Array.from(select.querySelectorAll('option')).some(
            (option) => option.value === 'cashbox-2',
          ),
        ) as HTMLSelectElement;
      expect(cashboxSelect).toBeTruthy();
    });

    expect(cashboxSelect?.options.length).toBe(1);
    expect(cashboxSelect?.value).toBe('cashbox-2');
  });

  it('shows No cashboxes available and disables submit in payment modal when employee has 0 allowed cashboxes', async () => {
    const cashbox1 = {
      id: 'cashbox-1',
      name: 'Cashbox 1',
      balances: { UAH: 500, USD: 0 },
      enabledCurrencies: { UAH: true, USD: false },
      isDefault: true,
      isNonCash: false,
      isArchived: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    getCashboxesMock.mockResolvedValue([cashbox1]);

    renderWorkspace({
      activeTab: 'sales',
      sales: [
        {
          ...sale,
          kind: 'sale',
          status: 'reserved',
          paidAmount: 0,
          salePrice: 200,
          lineItems: [
            {
              id: 'li-1',
              kind: 'product',
              productId: 'product-1',
              name: 'Mouse',
              price: 200,
              quantity: 1,
              warrantyPeriod: 0,
              serialNumbers: [],
            },
          ],
        },
      ],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'finance.sales.pay',
          'finance.transactions.deposit',
        ],
        allowedCashboxIds: [],
      },
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    await clickHeaderAcceptPayment();

    await waitFor(() => {
      expect(screen.getByText('No cashboxes available')).toBeInTheDocument();
    });

    const acceptBtn = screen.getByRole('button', {
      name: 'Accept to cashbox',
    });
    expect(acceptBtn).toBeDisabled();
  });

  it('saves userNote with a system timeline entry and updates the card from saleDetail cache', async () => {
    const queryClient = createTestQueryClient();
    const onSuccess = vi.fn();
    updateSaleWorkspaceMock.mockImplementation(
      async (
        _saleId: string,
        payload: { userNote?: string; timeline?: Sale['timeline'] },
      ) => ({
        ...sale,
        userNote: payload.userNote ?? '',
        timeline: [...(payload.timeline ?? []), ...sale.timeline],
        updatedAt: '2026-01-01T00:01:00.000Z',
      }),
    );

    renderWorkspace(
      {
        sales: [sale],
        onSuccess,
        onSaleUpdate: (updated) => {
          queryClient.setQueryData<Sale>(
            queryKeys.saleDetail(updated.id),
            (current) => mergeSaleDetailUpdate(current, updated),
          );
        },
      },
      { queryClient },
    );

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    fireEvent.click(await screen.findByRole('button', { name: /notes/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit note' }));
    fireEvent.change(screen.getByPlaceholderText('Add your note...'), {
      target: { value: 'Call before pickup' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() => {
      expect(updateSaleWorkspaceMock).toHaveBeenCalledTimes(1);
    });
    const [, payload] = updateSaleWorkspaceMock.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(payload).toMatchObject({
      kind: 'repair',
      status: 'new',
      userNote: 'Call before pickup',
      expectedUpdatedAt: sale.updatedAt,
      timeline: [
        expect.objectContaining({
          kind: 'system',
        }),
      ],
    });
    expect(await screen.findByText('Call before pickup')).toBeInTheDocument();
    expect(
      screen.queryByPlaceholderText('Add your note...'),
    ).not.toBeInTheDocument();
    expect(onSuccess).toHaveBeenCalledWith('Note updated.');
  });

  it('preserves userNote draft on 409 conflict reload and saves on retry against fresh version', async () => {
    const queryClient = createTestQueryClient();
    const onError = vi.fn();
    const onSuccess = vi.fn();
    const freshSale: Sale = {
      ...sale,
      userNote: 'First window note',
      updatedAt: '2026-01-01T00:05:00.000Z',
    };
    updateSaleWorkspaceMock
      .mockRejectedValueOnce(
        new Error('Sale was modified by another user. Reload and try again.'),
      )
      .mockImplementationOnce(
        async (
          _saleId: string,
          payload: { userNote?: string; timeline?: Sale['timeline'] },
        ) => ({
          ...freshSale,
          userNote: payload.userNote ?? '',
          timeline: [...(payload.timeline ?? []), ...freshSale.timeline],
          updatedAt: '2026-01-01T00:06:00.000Z',
        }),
      );

    renderWorkspace(
      {
        sales: [sale],
        onError,
        onSuccess,
        onSaleUpdate: (updated) => {
          queryClient.setQueryData<Sale>(
            queryKeys.saleDetail(updated.id),
            (current) => mergeSaleDetailUpdate(current, updated),
          );
        },
      },
      { queryClient },
    );

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    fireEvent.click(await screen.findByRole('button', { name: /notes/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit note' }));
    fireEvent.change(screen.getByPlaceholderText('Add your note...'), {
      target: { value: 'Second window note' },
    });

    getSaleByIdMock.mockResolvedValue(freshSale);
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(
        'Sale was updated by another user. Latest data loaded. Review the changes and retry.',
      );
      expect(
        screen.getByRole('button', { name: 'Save note' }),
      ).toBeEnabled();
    });
    expect(
      screen.getByPlaceholderText('Add your note...'),
    ).toHaveValue('Second window note');

    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    await waitFor(() => {
      expect(updateSaleWorkspaceMock).toHaveBeenCalledTimes(2);
    });
    const [, retryPayload] = updateSaleWorkspaceMock.mock.calls[1] as [
      string,
      Record<string, unknown>,
    ];
    expect(retryPayload).toMatchObject({
      userNote: 'Second window note',
      expectedUpdatedAt: freshSale.updatedAt,
    });
    expect(await screen.findByText('Second window note')).toBeInTheDocument();
    expect(onSuccess).toHaveBeenCalledWith('Note updated.');
  });

  it('sends expectedUpdatedAt on line-item stock return without calling updateSaleWorkspace for returned status', async () => {
    const onSuccess = vi.fn();
    const onSaleUpdate = vi.fn();
    const issuedSale: Sale = {
      ...sale,
      id: 'sale-issued-1',
      kind: 'sale',
      status: 'issued',
      paidAmount: 0,
      salePrice: 350,
      updatedAt: '2026-01-01T00:00:00.000Z',
      lineItems: [
        {
          id: 'li-1',
          kind: 'product',
          productId: 'product-1',
          name: 'Wireless Mouse',
          price: 350,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['S000001'],
        },
      ],
    };
    const returnedSale: Sale = {
      ...issuedSale,
      status: 'returned',
      lineItems: [],
      issuedBy: {
        id: 'manager-1',
        name: 'Manager',
        role: 'manager',
      },
      updatedAt: '2026-01-01T00:01:00.000Z',
    };
    returnSaleLineItemToStockMock.mockResolvedValueOnce(returnedSale);

    renderWorkspace({
      activeTab: 'sales',
      sales: [issuedSale],
      currentEmployee: {
        ...employee,
        permissions: ['orders.view', 'orders.manage', 'sales.manage'],
      },
      onSaleUpdate,
      onSuccess,
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Return' }));
    expect(
      await screen.findByRole('heading', { name: 'Return product' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Return product' }));

    await waitFor(() => {
      expect(returnSaleLineItemToStockMock).toHaveBeenCalledWith(
        'sale-issued-1',
        expect.objectContaining({
          lineItemId: 'li-1',
          expectedUpdatedAt: issuedSale.updatedAt,
        }),
      );
    });
    expect(updateSaleWorkspaceMock).not.toHaveBeenCalled();
    expect(onSaleUpdate).toHaveBeenCalledWith(returnedSale);
    expect(onSuccess).toHaveBeenCalledWith('Product returned to stock.');
  });

  it('sends expectedUpdatedAt and selected refund amount on full sale return', async () => {
    const onSuccess = vi.fn();
    const onSaleUpdate = vi.fn();
    getCashboxesMock.mockResolvedValue([cashbox]);
    const issuedSale: Sale = {
      ...sale,
      id: 'sale-full-return-1',
      kind: 'sale',
      status: 'issued',
      paidAmount: 5000,
      salePrice: 5000,
      updatedAt: '2026-01-01T00:00:00.000Z',
      lineItems: [
        {
          id: 'li-1',
          kind: 'product',
          productId: 'product-1',
          name: 'Wireless Mouse',
          price: 350,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['S000001'],
        },
        {
          id: 'li-2',
          kind: 'service',
          name: 'Consultation',
          price: 4650,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    };
    const returnedSale: Sale = {
      ...issuedSale,
      status: 'returned',
      paidAmount: 0,
      lineItems: [issuedSale.lineItems![1]],
      updatedAt: '2026-01-01T00:02:00.000Z',
    };
    returnSaleMock.mockResolvedValueOnce(returnedSale);

    renderWorkspace({
      activeTab: 'sales',
      sales: [issuedSale],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'sales.manage',
          'finance.transactions.withdraw',
        ],
      },
      onSaleUpdate,
      onSuccess,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Issued' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Returned' }));
    expect(
      await screen.findByRole('heading', { name: 'Return sale' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Full amount' }));
    fireEvent.click(screen.getByRole('button', { name: 'Return sale' }));

    await waitFor(() => {
      expect(returnSaleMock).toHaveBeenCalledWith(
        'sale-full-return-1',
        expect.objectContaining({
          cashboxId: cashbox.id,
          refundAmount: '5000',
          expectedUpdatedAt: issuedSale.updatedAt,
        }),
      );
    });
    expect(updateSaleWorkspaceMock).not.toHaveBeenCalled();
    expect(onSaleUpdate).toHaveBeenCalledWith(returnedSale);
    expect(onSuccess).toHaveBeenCalledWith(
      'Sale returned, products moved back to stock, and refund completed.',
    );
  });

  it('reloads card, shows conflict error, and closes stock-return modal on 409', async () => {
    const onError = vi.fn();
    const onSaleUpdate = vi.fn();
    const issuedSale: Sale = {
      ...sale,
      id: 'sale-conflict-return-1',
      kind: 'sale',
      status: 'issued',
      paidAmount: 0,
      salePrice: 350,
      updatedAt: '2026-01-01T00:00:00.000Z',
      lineItems: [
        {
          id: 'li-1',
          kind: 'product',
          productId: 'product-1',
          name: 'Wireless Mouse',
          price: 350,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['S000001'],
        },
      ],
    };
    const freshSale: Sale = {
      ...issuedSale,
      updatedAt: '2026-01-01T00:05:00.000Z',
    };
    returnSaleLineItemToStockMock.mockRejectedValueOnce(
      new Error('Sale was modified by another user. Reload and try again.'),
    );

    renderWorkspace({
      activeTab: 'sales',
      sales: [issuedSale],
      currentEmployee: {
        ...employee,
        permissions: ['orders.view', 'orders.manage', 'sales.manage'],
      },
      onSaleUpdate,
      onError,
    });
    getSaleByIdMock.mockResolvedValue(freshSale);

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Return' }));
    expect(
      await screen.findByRole('heading', { name: 'Return product' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Return product' }));

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(
        'Sale was updated by another user. Latest data loaded. Review the changes and retry.',
      );
    });
    expect(getSaleByIdMock).toHaveBeenCalledWith('sale-conflict-return-1');
    expect(onSaleUpdate).toHaveBeenCalledWith(freshSale);
    expect(
      screen.queryByRole('heading', { name: 'Return product' }),
    ).not.toBeInTheDocument();
  });

  it('reloads card, shows conflict error, and closes full-return modal on 409', async () => {
    const onError = vi.fn();
    const onSaleUpdate = vi.fn();
    getCashboxesMock.mockResolvedValue([cashbox]);
    const issuedSale: Sale = {
      ...sale,
      id: 'sale-conflict-full-return-1',
      kind: 'sale',
      status: 'issued',
      paidAmount: 350,
      salePrice: 350,
      updatedAt: '2026-01-01T00:00:00.000Z',
      lineItems: [
        {
          id: 'li-1',
          kind: 'product',
          productId: 'product-1',
          name: 'Wireless Mouse',
          price: 350,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['S000001'],
        },
      ],
    };
    const freshSale: Sale = {
      ...issuedSale,
      updatedAt: '2026-01-01T00:05:00.000Z',
    };
    returnSaleMock.mockRejectedValueOnce(
      new Error('Sale was modified by another user. Reload and try again.'),
    );

    renderWorkspace({
      activeTab: 'sales',
      sales: [issuedSale],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'sales.manage',
          'finance.transactions.withdraw',
        ],
      },
      onSaleUpdate,
      onError,
    });
    getSaleByIdMock.mockResolvedValue(freshSale);

    fireEvent.click(screen.getByRole('button', { name: 'Issued' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Returned' }));
    expect(
      await screen.findByRole('heading', { name: 'Return sale' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Return sale' }));

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(
        'Sale was updated by another user. Latest data loaded. Review the changes and retry.',
      );
    });
    expect(getSaleByIdMock).toHaveBeenCalledWith('sale-conflict-full-return-1');
    expect(onSaleUpdate).toHaveBeenCalledWith(freshSale);
    expect(
      screen.queryByRole('heading', { name: 'Return sale' }),
    ).not.toBeInTheDocument();
  });

  it('opens ReturnSerialLineModal for issued paid serialized sale and submits partial refund by serials with expectedUpdatedAt', async () => {
    const onSuccess = vi.fn();
    const onSaleUpdate = vi.fn();
    getCashboxesMock.mockResolvedValue([cashbox]);
    const issuedSale: Sale = {
      ...sale,
      id: 'sale-serial-return-1',
      kind: 'sale',
      status: 'issued',
      paidAmount: 800,
      salePrice: 800,
      discount: { mode: 'percent', value: 20 },
      updatedAt: '2026-01-01T00:00:00.000Z',
      lineItems: [
        {
          id: 'li-ser-1',
          kind: 'product',
          productId: 'product-1',
          name: 'NVMe Drive',
          price: 500,
          quantity: 2,
          warrantyPeriod: 12,
          serialNumbers: ['S000010', 'S000011'],
        },
      ],
    };
    const updatedSale: Sale = {
      ...issuedSale,
      paidAmount: 550,
      lineItems: [
        {
          ...issuedSale.lineItems![0],
          quantity: 1,
          serialNumbers: ['S000011'],
        },
      ],
      updatedAt: '2026-01-01T00:02:00.000Z',
    };
    returnSaleLineItemBySerialsMock.mockResolvedValueOnce(updatedSale);

    renderWorkspace({
      activeTab: 'sales',
      sales: [issuedSale],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'sales.manage',
          'finance.transactions.withdraw',
        ],
      },
      onSaleUpdate,
      onSuccess,
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Return' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: 'Return serialized product' }),
    ).toBeInTheDocument();

    const checkboxes = within(dialog).getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0]).toBeChecked();
    expect(checkboxes[1]).toBeChecked();

    // Uncheck second serial -> 1/2 discounted share = 400; edit custom refund 250
    fireEvent.click(checkboxes[1]!);
    const amountInput = within(dialog).getByLabelText(/Refund amount/i);
    fireEvent.change(amountInput, { target: { value: '250' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Return product' }));

    await waitFor(() => {
      expect(returnSaleLineItemBySerialsMock).toHaveBeenCalledWith(
        'sale-serial-return-1',
        expect.objectContaining({
          lineItemId: 'li-ser-1',
          serialNumbers: ['S000010'],
          cashboxId: cashbox.id,
          refundAmount: '250',
          expectedUpdatedAt: issuedSale.updatedAt,
        }),
      );
    });
    expect(returnSaleLineItemToStockMock).not.toHaveBeenCalled();
    expect(onSaleUpdate).toHaveBeenCalledWith(updatedSale);
    expect(onSuccess).toHaveBeenCalledWith('Product returned to stock.');
    expect(
      screen.queryByRole('heading', { name: 'Return serialized product' }),
    ).not.toBeInTheDocument();
  });

  it('reloads card, shows conflict error, and closes ReturnSerialLineModal on 409', async () => {
    const onError = vi.fn();
    const onSaleUpdate = vi.fn();
    getCashboxesMock.mockResolvedValue([cashbox]);
    const issuedSale: Sale = {
      ...sale,
      id: 'sale-serial-conflict-1',
      kind: 'sale',
      status: 'issued',
      paidAmount: 350,
      salePrice: 350,
      updatedAt: '2026-01-01T00:00:00.000Z',
      lineItems: [
        {
          id: 'li-1',
          kind: 'product',
          productId: 'product-1',
          name: 'Wireless Mouse',
          price: 350,
          quantity: 1,
          warrantyPeriod: 0,
          serialNumbers: ['S000001'],
        },
      ],
    };
    const freshSale: Sale = {
      ...issuedSale,
      updatedAt: '2026-01-01T00:05:00.000Z',
    };
    returnSaleLineItemBySerialsMock.mockRejectedValueOnce(
      new Error('Sale was modified by another user. Reload and try again.'),
    );

    renderWorkspace({
      activeTab: 'sales',
      sales: [issuedSale],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'sales.manage',
          'finance.transactions.withdraw',
        ],
      },
      onSaleUpdate,
      onError,
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Return' }));
    expect(
      await screen.findByRole('heading', { name: 'Return serialized product' }),
    ).toBeInTheDocument();

    getSaleByIdMock.mockResolvedValue(freshSale);
    fireEvent.click(screen.getByRole('button', { name: 'Return product' }));

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(
        'Sale was updated by another user. Latest data loaded. Review the changes and retry.',
      );
    });
    expect(getSaleByIdMock).toHaveBeenCalledWith('sale-serial-conflict-1');
    expect(onSaleUpdate).toHaveBeenCalledWith(freshSale);
    expect(
      screen.queryByRole('heading', { name: 'Return serialized product' }),
    ).not.toBeInTheDocument();
  });

  it('submits arbitrary refund amount in ReturnSaleModal without blocking between goods-only and full amount', async () => {
    const onSuccess = vi.fn();
    const onSaleUpdate = vi.fn();
    getCashboxesMock.mockResolvedValue([cashbox]);
    const issuedSale: Sale = {
      ...sale,
      id: 'sale-arbitrary-return-1',
      kind: 'sale',
      status: 'issued',
      paidAmount: 5000,
      salePrice: 5000,
      updatedAt: '2026-01-01T00:00:00.000Z',
      lineItems: [
        {
          id: 'li-prod',
          kind: 'product',
          productId: 'product-1',
          name: 'SSD 1TB',
          price: 4300,
          quantity: 1,
          warrantyPeriod: 12,
          serialNumbers: ['S000100'],
        },
        {
          id: 'li-svc',
          kind: 'service',
          name: 'Setup',
          price: 700,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    };
    const returnedSale: Sale = {
      ...issuedSale,
      status: 'returned',
      paidAmount: 2500,
      lineItems: [issuedSale.lineItems![1]],
      updatedAt: '2026-01-01T00:02:00.000Z',
    };
    returnSaleMock.mockResolvedValueOnce(returnedSale);

    renderWorkspace({
      activeTab: 'sales',
      sales: [issuedSale],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'sales.manage',
          'finance.transactions.withdraw',
        ],
      },
      onSaleUpdate,
      onSuccess,
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Issued' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Returned' }));
    const dialog = await screen.findByRole('dialog');
    const refundInput = within(dialog).getByLabelText('Refund amount');
    fireEvent.change(refundInput, { target: { value: '2500' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Return sale' }));

    await waitFor(() => {
      expect(returnSaleMock).toHaveBeenCalledWith(
        'sale-arbitrary-return-1',
        expect.objectContaining({
          cashboxId: cashbox.id,
          refundAmount: '2500',
          expectedUpdatedAt: issuedSale.updatedAt,
        }),
      );
    });
    expect(updateSaleWorkspaceMock).not.toHaveBeenCalled();
    expect(onSaleUpdate).toHaveBeenCalledWith(returnedSale);
  });

  it('keeps RefundModal open with preserved amount and retries with fresh expectedUpdatedAt after 409', async () => {
    const onError = vi.fn();
    const onSuccess = vi.fn();
    const onSaleUpdate = vi.fn();
    getCashboxesMock.mockResolvedValue([cashbox]);
    const issuedSale: Sale = {
      ...sale,
      id: 'sale-refund-conflict-1',
      kind: 'sale',
      status: 'issued',
      paidAmount: 500,
      salePrice: 500,
      updatedAt: '2026-01-01T00:00:00.000Z',
      lineItems: [
        {
          id: 'li-svc',
          kind: 'service',
          name: 'Consultation',
          price: 500,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    };
    const freshSale: Sale = {
      ...issuedSale,
      updatedAt: '2026-01-01T00:05:00.000Z',
    };
    const refundedSale: Sale = {
      ...freshSale,
      paidAmount: 300,
      updatedAt: '2026-01-01T00:06:00.000Z',
    };
    refundSalePaymentMock
      .mockRejectedValueOnce(
        new Error('Sale was modified by another user. Reload and try again.'),
      )
      .mockResolvedValueOnce(refundedSale);

    renderWorkspace({
      activeTab: 'sales',
      sales: [issuedSale],
      currentEmployee: {
        ...employee,
        permissions: [
          'orders.view',
          'orders.manage',
          'sales.manage',
          'finance.transactions.withdraw',
        ],
      },
      onSaleUpdate,
      onError,
      onSuccess,
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Refund to client' }));

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: 'Refund payment' }),
    ).toBeInTheDocument();
    const amountInput = within(dialog)
      .getAllByDisplayValue('500')
      .find((input) => !(input as HTMLInputElement).disabled) as HTMLInputElement;
    fireEvent.change(amountInput, { target: { value: '200' } });

    getSaleByIdMock.mockResolvedValue(freshSale);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Refund to client' }));

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(
        'Sale was updated by another user. Latest data loaded. Review the changes and retry.',
      );
    });
    expect(getSaleByIdMock).toHaveBeenCalledWith('sale-refund-conflict-1');
    expect(onSaleUpdate).toHaveBeenCalledWith(freshSale);

    // Modal stays open with user-entered amount preserved
    const openDialog = screen.getByRole('dialog');
    expect(
      within(openDialog).getByRole('heading', { name: 'Refund payment' }),
    ).toBeInTheDocument();
    expect(
      within(openDialog).getByDisplayValue('200'),
    ).toBeInTheDocument();

    fireEvent.click(within(openDialog).getByRole('button', { name: 'Refund to client' }));

    await waitFor(() => {
      expect(refundSalePaymentMock).toHaveBeenCalledTimes(2);
    });
    expect(refundSalePaymentMock.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({
        amount: '200',
        expectedUpdatedAt: freshSale.updatedAt,
      }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: 'Refund payment' }),
      ).not.toBeInTheDocument();
    });
    expect(onSuccess).toHaveBeenCalled();
  });

  it('awaits 409 conflict reload before executing subsequent queued workspace Remove action', async () => {
    const onError = vi.fn();
    const onSaleUpdate = vi.fn();
    const editableSale: Sale = {
      ...sale,
      id: 'sale-remove-conflict-1',
      kind: 'sale',
      status: 'new',
      paidAmount: 0,
      salePrice: 300,
      updatedAt: '2026-01-01T00:00:00.000Z',
      lineItems: [
        {
          id: 'li-a',
          kind: 'service',
          name: 'Service A',
          price: 100,
          quantity: 1,
          warrantyPeriod: 0,
        },
        {
          id: 'li-b',
          kind: 'service',
          name: 'Service B',
          price: 200,
          quantity: 1,
          warrantyPeriod: 0,
        },
      ],
    };
    const freshSale: Sale = {
      ...editableSale,
      updatedAt: '2026-01-01T00:05:00.000Z',
    };
    const afterSecondRemove: Sale = {
      ...freshSale,
      lineItems: [freshSale.lineItems![0]],
      updatedAt: '2026-01-01T00:06:00.000Z',
    };

    let resolveReload!: (value: Sale) => void;
    updateSaleWorkspaceMock
      .mockRejectedValueOnce(
        new Error('Sale was modified by another user. Reload and try again.'),
      )
      .mockResolvedValueOnce(afterSecondRemove);

    renderWorkspace({
      activeTab: 'sales',
      sales: [editableSale],
      currentEmployee: {
        ...employee,
        permissions: ['orders.view', 'orders.manage', 'sales.manage'],
      },
      onSaleUpdate,
      onError,
    });

    fireEvent.click(screen.getByRole('link', { name: /r000001/i }));
    const removeButtons = await screen.findAllByRole('button', {
      name: 'Remove',
    });
    expect(removeButtons).toHaveLength(2);

    getSaleByIdMock.mockImplementationOnce(
      () =>
        new Promise<Sale>((resolve) => {
          resolveReload = resolve;
        }),
    );

    fireEvent.click(removeButtons[0]!);
    fireEvent.click(removeButtons[1]!);

    await waitFor(() => {
      expect(getSaleByIdMock).toHaveBeenCalledWith('sale-remove-conflict-1');
    });
    // Second queued Remove must wait for getSaleById conflict reload to settle
    expect(updateSaleWorkspaceMock).toHaveBeenCalledTimes(1);

    resolveReload(freshSale);

    await waitFor(() => {
      expect(updateSaleWorkspaceMock).toHaveBeenCalledTimes(2);
    });
    expect(updateSaleWorkspaceMock.mock.calls[1]?.[1].expectedUpdatedAt).toBe(
      freshSale.updatedAt,
    );
    expect(onError).toHaveBeenCalledWith(
      'Sale was updated by another user. Latest data loaded. Review the changes and retry.',
    );
  });
});
