import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as clipboard from '../../../../shared/lib/clipboard';
import type { Product } from '../../../../entities/product';
import type { Sale } from '../../../../entities/sale';
import type { SupplierOrder } from '../../../../entities/supplier-order';
import {
  getWarehouseStockTableMinWidth,
  warehouseStockColumnWidths,
  warehouseStockNameWidthDefault,
  warehouseStockNameWidthStorageKey,
  type ReceiptRow,
  type StockColumnKey,
  type SupplierOrderLink,
} from '../../model/warehouse-panel';
import { ReceiptsTable, StockTable } from './WarehouseTables';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const receipt: ReceiptRow = {
  id: 'receipt-1',
  number: 'SO-1',
  supplierOrderId: 'so-1',
  supplierOrderItemIndex: 0,
  catalogProductId: 'cat-1',
  productName: 'USB hub',
  quantity: 1,
  price: 100,
  amount: 100,
  paid: 0,
  supplierName: 'Parts Hub',
  createdAt: '2026-06-01T09:00:00.000Z',
  acceptedBy: 'Owner',
  approvedBy: 'Owner',
  acceptedAt: '2026-06-01T09:00:00.000Z',
  status: 'new',
  orderStatus: 'request',
  paymentStatus: 'pending',
  supplierOrderIsFavorite: false,
  note: '',
};

const product: Product = {
  id: 'product-1',
  name: 'iPhone 15',
  article: 'ART-001',
  serialNumber: 'SN-12345',
  price: 500,
  salePriceOptions: [],
  note: '',
  quantity: 1,
  reservedQuantity: 0,
  freeQuantity: 1,
  isInStock: true,
  purchasePlace: 'Supplier',
  purchaseDate: '2026-06-01T09:00:00.000Z',
  warrantyPeriod: 12,
  isActive: true,
  createdAt: '2026-06-01T09:00:00.000Z',
  updatedAt: '2026-06-01T09:00:00.000Z',
};

const stockTableProps = {
  products: [product],
  view: 'units' as const,
  isLoading: false,
  visibleColumns: ['name', 'serial', 'article'] as StockColumnKey[],
  selectedProductIds: [],
  warehouses: [],
  serviceCenters: [],
  salesByProductId: {},
  supplierOrdersByProductId: {},
  productWarehouseMetaById: {},
  onToggleProductSelection: vi.fn(),
  onTogglePageSelection: vi.fn(),
  onToggleGroupSelection: vi.fn(),
  onEdit: vi.fn(),
  onOpenModel: vi.fn(),
  onOpenSerial: vi.fn(),
  onDelete: vi.fn(),
  onOpenSupplierOrder: vi.fn(),
};

describe('ReceiptsTable favorites', () => {
  it('calls the favorite handler for linked supplier-order receipts', () => {
    const onToggleFavorite = vi.fn();
    render(
      <ReceiptsTable
        receipts={[receipt]}
        view='lines'
        visibleColumns={['number', 'product']}
        canManageSupplierOrders={true}
        onToggleFavorite={onToggleFavorite}
        onOpenOrder={vi.fn()}
        onOpenProduct={vi.fn()}
        onOpenSupplier={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Star SO-1' }),
    );

    expect(onToggleFavorite).toHaveBeenCalledWith(receipt);
  });

  it('does not render a star button for manual receipt rows', () => {
    render(
      <ReceiptsTable
        receipts={[
          {
            ...receipt,
            id: 'manual-1',
            number: 'R-1',
            supplierOrderId: undefined,
            supplierOrderIsFavorite: undefined,
          },
        ]}
        view='lines'
        visibleColumns={['number']}
        canManageSupplierOrders={true}
        onToggleFavorite={vi.fn()}
        onOpenOrder={vi.fn()}
        onOpenProduct={vi.fn()}
        onOpenSupplier={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole('button', { name: 'Star R-1' }),
    ).not.toBeInTheDocument();
  });

  it('copies the receipt number without opening the order', async () => {
    const onOpenOrder = vi.fn();
    const copySpy = vi
      .spyOn(clipboard, 'copyTextToClipboard')
      .mockResolvedValue(true);

    render(
      <ReceiptsTable
        receipts={[receipt]}
        view='lines'
        visibleColumns={['number']}
        canManageSupplierOrders={true}
        onToggleFavorite={vi.fn()}
        onOpenOrder={onOpenOrder}
        onOpenProduct={vi.fn()}
        onOpenSupplier={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('SO-1');
    });
    expect(onOpenOrder).not.toHaveBeenCalled();
  });

  it('copies the receipt product name without opening the product', async () => {
    const onOpenProduct = vi.fn();
    const copySpy = vi
      .spyOn(clipboard, 'copyTextToClipboard')
      .mockResolvedValue(true);

    render(
      <ReceiptsTable
        receipts={[receipt]}
        view='lines'
        visibleColumns={['product']}
        canManageSupplierOrders={true}
        onToggleFavorite={vi.fn()}
        onOpenOrder={vi.fn()}
        onOpenProduct={onOpenProduct}
        onOpenSupplier={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('USB hub');
    });
    expect(onOpenProduct).not.toHaveBeenCalled();
  });

  it('copies the receipt supplier name without opening the supplier', async () => {
    const onOpenSupplier = vi.fn();
    const copySpy = vi
      .spyOn(clipboard, 'copyTextToClipboard')
      .mockResolvedValue(true);

    render(
      <ReceiptsTable
        receipts={[receipt]}
        view='lines'
        visibleColumns={['supplier']}
        canManageSupplierOrders={true}
        onToggleFavorite={vi.fn()}
        onOpenOrder={vi.fn()}
        onOpenProduct={vi.fn()}
        onOpenSupplier={onOpenSupplier}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('Parts Hub');
    });
    expect(onOpenSupplier).not.toHaveBeenCalled();
  });

  it('copies product name in grouped orders view without opening product', async () => {
    const onOpenProduct = vi.fn();
    const copySpy = vi
      .spyOn(clipboard, 'copyTextToClipboard')
      .mockResolvedValue(true);

    render(
      <ReceiptsTable
        receipts={[receipt]}
        groups={[
          {
            id: 'g-1',
            number: 'SO-1',
            receipts: [receipt],
          },
        ]}
        view='orders'
        visibleColumns={['product']}
        canManageSupplierOrders={true}
        onToggleFavorite={vi.fn()}
        onOpenOrder={vi.fn()}
        onOpenProduct={onOpenProduct}
        onOpenSupplier={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('USB hub');
    });
    expect(onOpenProduct).not.toHaveBeenCalled();
  });
});

describe('StockTable selectable links', () => {
  it('renders name, serial, and article as selectable action links', () => {
    const { container } = render(<StockTable {...stockTableProps} />);

    expect(screen.getByText('iPhone 15')).toBeInTheDocument();
    expect(screen.getByText('SN-12345')).toBeInTheDocument();
    expect(screen.getByText('ART-001')).toBeInTheDocument();
    expect(
      container.querySelectorAll('button.settings-link-button'),
    ).toHaveLength(0);
    expect(
      container.querySelectorAll(
        'span.settings-link-button[role="button"]',
      ),
    ).toHaveLength(3);
  });

  it('opens model and serial cards on click without text selection', () => {
    const onOpenModel = vi.fn();
    const onOpenSerial = vi.fn();
    render(
      <StockTable
        {...stockTableProps}
        onOpenModel={onOpenModel}
        onOpenSerial={onOpenSerial}
      />,
    );

    fireEvent.click(screen.getByText('iPhone 15'));
    fireEvent.click(screen.getByText('SN-12345'));
    fireEvent.click(screen.getByText('ART-001'));

    expect(onOpenModel).toHaveBeenCalledTimes(2);
    expect(onOpenModel).toHaveBeenCalledWith(product);
    expect(onOpenSerial).toHaveBeenCalledTimes(1);
    expect(onOpenSerial).toHaveBeenCalledWith(product);
  });

  it('does not trigger actions when text is selected', () => {
    const onOpenModel = vi.fn();
    const onOpenSerial = vi.fn();
    vi.spyOn(window, 'getSelection').mockReturnValue({
      toString: () => 'SN-12345',
    } as Selection);

    render(
      <StockTable
        {...stockTableProps}
        onOpenModel={onOpenModel}
        onOpenSerial={onOpenSerial}
      />,
    );

    fireEvent.click(screen.getByText('iPhone 15'));
    fireEvent.click(screen.getByText('SN-12345'));
    fireEvent.click(screen.getByText('ART-001'));

    expect(onOpenModel).not.toHaveBeenCalled();
    expect(onOpenSerial).not.toHaveBeenCalled();
  });

  it('copies name, serial, and article from the hover icon without opening cards', async () => {
    const onOpenModel = vi.fn();
    const onOpenSerial = vi.fn();
    const copySpy = vi
      .spyOn(clipboard, 'copyTextToClipboard')
      .mockResolvedValue(true);

    render(
      <StockTable
        {...stockTableProps}
        onOpenModel={onOpenModel}
        onOpenSerial={onOpenSerial}
      />,
    );

    const copyButtons = screen.getAllByRole('button', {
      name: 'Copy',
    });
    expect(copyButtons).toHaveLength(3);

    fireEvent.click(copyButtons[0]);
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('iPhone 15');
    });

    fireEvent.click(copyButtons[1]);
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('SN-12345');
    });

    fireEvent.click(copyButtons[2]);
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('ART-001');
    });
    expect(onOpenModel).not.toHaveBeenCalled();
    expect(onOpenSerial).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('ART-001'));
    expect(onOpenModel).toHaveBeenCalledWith(product);
  });

  it('hides the copy icon when article is blank or whitespace-only', () => {
    render(
      <StockTable
        {...stockTableProps}
        products={[{ ...product, article: '   ' }]}
        visibleColumns={['article']}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
  });
});

const linkedSale = {
  id: 'sale-1',
  kind: 'repair',
  status: 'in_progress',
  recordNumber: 'r000762',
} as Sale;

const linkedSupplierOrder: SupplierOrderLink = {
  order: {
    id: 'so-1',
    orderBaseId: 'SO-1',
    supplierId: 'supplier-1',
    supplierName: 'AliExpress',
    deliveryDate: '2026-06-01T00:00:00.000Z',
    supplyType: 'Local',
    number: 'SO-1786596067633',
    note: '',
    createdBy: 'Owner',
    status: 'stocked',
    paymentStatus: 'pending',
    receiptStatus: 'received',
    total: 100,
    paid: 0,
    isFavorite: false,
    items: [
      {
        lineId: 'line-1',
        itemIndex: 0,
        productName: 'iPhone 15',
        quantity: 1,
        price: 500,
        receiptStatus: 'received',
      },
    ],
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
  } as SupplierOrder,
  itemIndex: 0,
  displayNumber: 'SO-1786596067633',
};

describe('StockTable client and supplier order copy', () => {
  const orderColumns = [
    'clientOrder',
    'supplierOrder',
  ] as StockColumnKey[];

  it('copies client and supplier order numbers without opening cards', async () => {
    const onOpenSaleCard = vi.fn();
    const onOpenSupplierOrder = vi.fn();
    const copySpy = vi
      .spyOn(clipboard, 'copyTextToClipboard')
      .mockResolvedValue(true);

    render(
      <StockTable
        {...stockTableProps}
        visibleColumns={orderColumns}
        salesByProductId={{ [product.id]: [linkedSale] }}
        supplierOrdersByProductId={{
          [product.id]: [linkedSupplierOrder],
        }}
        onOpenSaleCard={onOpenSaleCard}
        onOpenSupplierOrder={onOpenSupplierOrder}
      />,
    );

    const copyButtons = screen.getAllByRole('button', {
      name: 'Copy',
    });
    expect(copyButtons).toHaveLength(2);

    fireEvent.click(copyButtons[0]);
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('r000762');
    });

    fireEvent.click(copyButtons[1]);
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('SO-1786596067633');
    });
    expect(onOpenSaleCard).not.toHaveBeenCalled();
    expect(onOpenSupplierOrder).not.toHaveBeenCalled();
  });

  it('keeps badge click flows for client and supplier orders', () => {
    const onOpenSaleCard = vi.fn();
    const onOpenSupplierOrder = vi.fn();
    const copySpy = vi
      .spyOn(clipboard, 'copyTextToClipboard')
      .mockResolvedValue(true);

    render(
      <StockTable
        {...stockTableProps}
        visibleColumns={orderColumns}
        salesByProductId={{ [product.id]: [linkedSale] }}
        supplierOrdersByProductId={{
          [product.id]: [linkedSupplierOrder],
        }}
        onOpenSaleCard={onOpenSaleCard}
        onOpenSupplierOrder={onOpenSupplierOrder}
      />,
    );

    fireEvent.click(screen.getByRole('link', { name: 'r000762' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'SO-1786596067633' }),
    );

    expect(onOpenSaleCard).toHaveBeenCalledWith(linkedSale);
    expect(onOpenSupplierOrder).toHaveBeenCalledWith('so-1', 0);
    expect(copySpy).not.toHaveBeenCalled();
  });

  it('hides the copy icon when client and supplier order cells are empty', () => {
    render(
      <StockTable
        {...stockTableProps}
        visibleColumns={orderColumns}
      />,
    );

    expect(
      screen.queryByRole('button', { name: 'Copy' }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText('\u2014')).toHaveLength(2);
  });
});

describe('StockTable supplier copy', () => {
  it('copies full supplier name from purchasePlace or linked order without calling onEdit, keeps name click, and hides copy for placeholder -', async () => {
    const onEdit = vi.fn();
    const copySpy = vi
      .spyOn(clipboard, 'copyTextToClipboard')
      .mockResolvedValue(true);

    const legacyProduct: Product = {
      ...product,
      id: 'product-legacy',
      purchasePlace: 'ЧіпЗона ChipZone Long Supplier Name',
    };
    const linkedProduct: Product = {
      ...product,
      id: 'product-linked',
      purchasePlace: 'Legacy Place',
    };
    const emptySupplierProduct: Product = {
      ...product,
      id: 'product-empty',
      purchasePlace: '',
    };

    render(
      <StockTable
        {...stockTableProps}
        products={[legacyProduct, linkedProduct, emptySupplierProduct]}
        visibleColumns={['supplier']}
        supplierOrdersByProductId={{
          [linkedProduct.id]: [linkedSupplierOrder],
        }}
        onEdit={onEdit}
      />,
    );

    const copyButtons = screen.getAllByRole('button', { name: 'Copy' });
    expect(copyButtons).toHaveLength(2);

    fireEvent.click(copyButtons[0]);
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith(
        'ЧіпЗона ChipZone Long Supplier Name',
      );
    });

    fireEvent.click(copyButtons[1]);
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('AliExpress');
    });
    expect(onEdit).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByText('ЧіпЗона ChipZone Long Supplier Name'),
    );
    fireEvent.click(screen.getByText('AliExpress'));
    expect(onEdit).toHaveBeenCalledTimes(2);
    expect(onEdit).toHaveBeenNthCalledWith(1, legacyProduct);
    expect(onEdit).toHaveBeenNthCalledWith(2, linkedProduct);
  });
});

describe('StockTable models view', () => {
  it('groups matching products and expands serials', () => {
    const second: Product = {
      ...product,
      id: 'product-2',
      serialNumber: 'SN-99999',
    };
    const onToggleGroupSelection = vi.fn();
    render(
      <StockTable
        {...stockTableProps}
        products={[product, second]}
        groups={[
          {
            id: 'iphone-15::art-001',
            name: 'iPhone 15',
            article: 'ART-001',
            products: [product, second],
          },
        ]}
        view='models'
        visibleColumns={['select', 'name', 'serial']}
        onToggleGroupSelection={onToggleGroupSelection}
      />,
    );

    expect(screen.getAllByText('iPhone 15')).toHaveLength(1);
    expect(screen.queryByText('SN-12345')).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Show serials for iPhone 15',
      }),
    );

    expect(screen.getByText('SN-12345')).toBeInTheDocument();
    expect(screen.getByText('SN-99999')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Select all units of iPhone 15',
      }),
    );
    expect(onToggleGroupSelection).toHaveBeenCalledWith([
      'product-1',
      'product-2',
    ]);
  });

  it('copies article on the group row without opening the model', async () => {
    const onOpenModel = vi.fn();
    const copySpy = vi
      .spyOn(clipboard, 'copyTextToClipboard')
      .mockResolvedValue(true);
    const second: Product = {
      ...product,
      id: 'product-2',
      serialNumber: 'SN-99999',
    };

    render(
      <StockTable
        {...stockTableProps}
        products={[product, second]}
        groups={[
          {
            id: 'iphone-15::art-001',
            name: 'iPhone 15',
            article: 'ART-001',
            products: [product, second],
          },
        ]}
        view='models'
        visibleColumns={['article']}
        onOpenModel={onOpenModel}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith('ART-001');
    });
    expect(onOpenModel).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('ART-001'));
    expect(onOpenModel).toHaveBeenCalledWith(product);
  });

  it('resizes the name column from the header handle', () => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();

    const { container } = render(
      <StockTable {...stockTableProps} visibleColumns={['name']} />,
    );
    const handle = screen.getByRole('separator', {
      name: 'Resize name column',
    });
    const table = container.querySelector(
      '.warehouse-stock-table',
    ) as HTMLElement;

    fireEvent.pointerDown(handle, { clientX: 300, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 420, pointerId: 1 });
    fireEvent.pointerUp(handle, { pointerId: 1 });

    expect(
      table.style.getPropertyValue('--warehouse-name-col-width'),
    ).toBe('440px');
    expect(
      window.localStorage.getItem(warehouseStockNameWidthStorageKey),
    ).toBe('440');
  });

  it('restores the name column width from this device on remount', () => {
    window.localStorage.setItem(
      warehouseStockNameWidthStorageKey,
      '512',
    );

    const firstRender = render(
      <StockTable {...stockTableProps} visibleColumns={['name']} />,
    );
    const firstTable = firstRender.container.querySelector(
      '.warehouse-stock-table',
    ) as HTMLElement;
    expect(
      firstTable.style.getPropertyValue('--warehouse-name-col-width'),
    ).toBe('512px');
    firstRender.unmount();

    const secondRender = render(
      <StockTable {...stockTableProps} visibleColumns={['name']} />,
    );
    const secondTable = secondRender.container.querySelector(
      '.warehouse-stock-table',
    ) as HTMLElement;
    expect(
      secondTable.style.getPropertyValue(
        '--warehouse-name-col-width',
      ),
    ).toBe('512px');
  });

  it('matches the saved width on the Name col and updates on pointer drag while keeping Serial col fixed', () => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();

    window.localStorage.setItem(
      warehouseStockNameWidthStorageKey,
      '380',
    );

    const { container } = render(
      <StockTable
        {...stockTableProps}
        visibleColumns={['select', 'name', 'serial', 'article']}
      />,
    );

    const table = container.querySelector(
      '.warehouse-stock-table',
    ) as HTMLElement;
    const nameCol = table.querySelector(
      'col.warehouse-stock-col-name',
    ) as HTMLElement;
    const serialCol = table.querySelector(
      'col.warehouse-stock-col-serial',
    ) as HTMLElement;

    expect(nameCol).toBeInTheDocument();
    expect(serialCol).toBeInTheDocument();
    expect(nameCol.style.width).toBe('380px');
    expect(serialCol.style.width).toBe(
      `${warehouseStockColumnWidths.serial}px`,
    );

    const handle = screen.getByRole('separator', {
      name: 'Resize name column',
    });

    fireEvent.pointerDown(handle, { clientX: 200, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 300, pointerId: 1 });
    fireEvent.pointerUp(handle, { pointerId: 1 });

    expect(nameCol.style.width).toBe('480px');
    expect(serialCol.style.width).toBe(
      `${warehouseStockColumnWidths.serial}px`,
    );
    expect(
      window.localStorage.getItem(warehouseStockNameWidthStorageKey),
    ).toBe('480');
  });
  it('sets a table min-width that fits supplier order and supplier headers', () => {
    const visibleColumns: StockColumnKey[] = [
      'select',
      'name',
      'serial',
      'article',
      'date',
      'purchase',
      'warehouse',
      'clientOrder',
      'supplierOrder',
      'supplier',
      'note',
      'action',
    ];
    const { container } = render(
      <StockTable
        {...stockTableProps}
        visibleColumns={visibleColumns}
      />,
    );
    const table = container.querySelector(
      '.warehouse-stock-table',
    ) as HTMLElement;

    expect(table.style.minWidth).toBe(
      `max(100%, ${getWarehouseStockTableMinWidth(
        visibleColumns,
        warehouseStockNameWidthDefault,
      )}px)`,
    );
    expect(
      container.querySelector(
        'th.warehouse-stock-cell-supplierOrder',
      ),
    ).toHaveTextContent('Supplier order');
    expect(
      container.querySelector('th.warehouse-stock-cell-supplier'),
    ).toHaveTextContent('Supplier');
  });
});

describe('ReceiptsTable orders view', () => {
  it('groups line items from the same supplier order and renders item numbers in child rows', () => {
    const first: ReceiptRow = {
      ...receipt,
      id: 'receipt-1',
      number: 'SO-1-1',
      orderBaseNumber: 'SO-1',
      productName: 'USB hub',
      supplierOrderItemIndex: 0,
    };
    const second: ReceiptRow = {
      ...receipt,
      id: 'receipt-2',
      number: 'SO-1-2',
      orderBaseNumber: 'SO-1',
      productName: 'HDMI cable',
      supplierOrderItemIndex: 1,
      quantity: 3,
      amount: 300,
    };
    const onOpenOrder = vi.fn();
    const onOpenGroupOrder = vi.fn();
    render(
      <ReceiptsTable
        receipts={[first, second]}
        groups={[
          {
            id: 'so-1',
            number: 'SO-1',
            receipts: [first, second],
          },
        ]}
        view='orders'
        visibleColumns={['number', 'product', 'price', 'amount']}
        canManageSupplierOrders={true}
        onToggleFavorite={vi.fn()}
        onOpenOrder={onOpenOrder}
        onOpenGroupOrder={onOpenGroupOrder}
        onOpenProduct={vi.fn()}
        onOpenSupplier={vi.fn()}
      />,
    );

    expect(screen.getByText('USB hub')).toBeInTheDocument();
    expect(screen.queryByText('HDMI cable')).not.toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.getByText('Price')).toBeInTheDocument();
    expect(screen.getByText('Total')).toBeInTheDocument();
    expect(
      screen.queryByText('Paid / Amount'),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Quantity')).not.toBeInTheDocument();

    // Click parent order number opens full group order
    fireEvent.click(screen.getByText('SO-1'));
    expect(onOpenGroupOrder).toHaveBeenCalledWith('so-1');

    fireEvent.click(
      screen.getByRole('button', { name: 'Show lines for SO-1' }),
    );

    expect(screen.getByText('HDMI cable')).toBeInTheDocument();
    expect(screen.getByText('SO-1-1')).toBeInTheDocument();
    expect(screen.getByText('SO-1-2')).toBeInTheDocument();

    // Click child row item number opens item-scoped supplier order
    fireEvent.click(screen.getByText('SO-1-2'));
    expect(onOpenOrder).toHaveBeenCalledWith(second);
  });

  it('renders supplier order status badge and shows payment status even when item status is new', () => {
    const row: ReceiptRow = {
      ...receipt,
      status: 'new',
      orderStatus: 'stocked',
      paymentStatus: 'pending',
    };
    render(
      <ReceiptsTable
        receipts={[row]}
        view='lines'
        visibleColumns={['number', 'status', 'payment']}
        canManageSupplierOrders={true}
        onToggleFavorite={vi.fn()}
        onOpenOrder={vi.fn()}
        onOpenProduct={vi.fn()}
        onOpenSupplier={vi.fn()}
      />,
    );

    expect(screen.getByText('Stocked')).toBeInTheDocument();
    expect(screen.getByText('Awaiting payment')).toBeInTheDocument();
  });
});

describe('StockTable row actions', () => {
  it('opens portal action menu on clicking kebab button and triggers actions', () => {
    const onDelete = vi.fn();
    const onTransfer = vi.fn();

    render(
      <StockTable
        {...stockTableProps}
        visibleColumns={['name', 'action']}
        onDelete={onDelete}
        onTransfer={onTransfer}
      />,
    );

    const menuButton = screen.getByRole('button', { name: /more actions|більше дій/i });
    expect(menuButton).toBeInTheDocument();

    // Menu is not open initially
    expect(screen.queryByRole('button', { name: /delete|видалити/i })).not.toBeInTheDocument();

    // Click to open portal menu
    fireEvent.click(menuButton);

    const transferButton = screen.getByRole('button', { name: /transfer|перемістити/i });
    const deleteButton = screen.getByRole('button', { name: /delete|видалити/i });
    expect(transferButton).toBeInTheDocument();
    expect(deleteButton).toBeInTheDocument();

    // Click transfer calls onTransfer and closes menu
    fireEvent.click(transferButton);
    expect(onTransfer).toHaveBeenCalledWith(product);
    expect(screen.queryByRole('button', { name: /transfer|перемістити/i })).not.toBeInTheDocument();

    // Reopen menu and click delete
    fireEvent.click(menuButton);
    const deleteButtonAgain = screen.getByRole('button', { name: /delete|видалити/i });
    fireEvent.click(deleteButtonAgain);
    expect(onDelete).toHaveBeenCalledWith(product);
    expect(screen.queryByRole('button', { name: /delete|видалити/i })).not.toBeInTheDocument();
  });

  it('closes portal menu on Escape and click outside', () => {
    render(
      <StockTable
        {...stockTableProps}
        visibleColumns={['name', 'action']}
      />,
    );

    const menuButton = screen.getByRole('button', { name: /more actions|більше дій/i });
    fireEvent.click(menuButton);
    expect(screen.getByRole('button', { name: /delete|видалити/i })).toBeInTheDocument();

    // Press Escape closes menu
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: /delete|видалити/i })).not.toBeInTheDocument();

    // Reopen and click outside
    fireEvent.click(menuButton);
    expect(screen.getByRole('button', { name: /delete|видалити/i })).toBeInTheDocument();

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('button', { name: /delete|видалити/i })).not.toBeInTheDocument();
  });

  it('renders only delete button when onTransfer is omitted', () => {
    render(
      <StockTable
        {...stockTableProps}
        visibleColumns={['name', 'action']}
        onTransfer={undefined}
      />,
    );

    const menuButton = screen.getByRole('button', { name: /more actions|більше дій/i });
    fireEvent.click(menuButton);

    expect(screen.queryByRole('button', { name: /transfer|перемістити/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delete|видалити/i })).toBeInTheDocument();
  });
});

describe('StockTable models view group actions', () => {
  const p1: Product = {
    ...product,
    id: 'prod-1',
    name: 'TerraE 30E',
    article: 'INR18650',
    serialNumber: 'S001',
  };
  const p2: Product = {
    ...product,
    id: 'prod-2',
    name: 'TerraE 30E',
    article: 'INR18650',
    serialNumber: 'S002',
  };
  const p3: Product = {
    ...product,
    id: 'prod-3',
    name: 'TerraE 30E',
    article: 'INR18650',
    serialNumber: 'S003',
  };
  const group = {
    id: 'terrae-30e',
    name: 'TerraE 30E',
    article: 'INR18650',
    products: [p1, p2, p3],
  };

  it('renders indeterminate checkbox when partially selected, checked when all selected, unchecked when none', () => {
    const { rerender } = render(
      <StockTable
        {...stockTableProps}
        products={[p1, p2, p3]}
        groups={[group]}
        view='models'
        visibleColumns={['select', 'name', 'action']}
        selectedProductIds={[]}
      />,
    );
    const checkbox = screen.getByRole('checkbox', {
      name: /select all units of terrae 30e/i,
    }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    expect(checkbox.indeterminate).toBe(false);

    rerender(
      <StockTable
        {...stockTableProps}
        products={[p1, p2, p3]}
        groups={[group]}
        view='models'
        visibleColumns={['select', 'name', 'action']}
        selectedProductIds={['prod-1']}
      />,
    );
    expect(checkbox.checked).toBe(false);
    expect(checkbox.indeterminate).toBe(true);

    rerender(
      <StockTable
        {...stockTableProps}
        products={[p1, p2, p3]}
        groups={[group]}
        view='models'
        visibleColumns={['select', 'name', 'action']}
        selectedProductIds={['prod-1', 'prod-2', 'prod-3']}
      />,
    );
    expect(checkbox.checked).toBe(true);
    expect(checkbox.indeterminate).toBe(false);
  });

  it('renders no kebab on group row when no units in group are checked', () => {
    render(
      <StockTable
        {...stockTableProps}
        products={[p1, p2, p3]}
        groups={[group]}
        view='models'
        visibleColumns={['select', 'name', 'action']}
        selectedProductIds={[]}
      />,
    );
    expect(
      screen.queryByRole('button', { name: /more actions|більше дій/i }),
    ).not.toBeInTheDocument();
  });

  it('renders kebab on collapsed group row and menu actions operate on checked units only', () => {
    const onDelete = vi.fn();
    const onTransfer = vi.fn();

    render(
      <StockTable
        {...stockTableProps}
        products={[p1, p2, p3]}
        groups={[group]}
        view='models'
        visibleColumns={['select', 'name', 'action']}
        selectedProductIds={['prod-1', 'prod-3']}
        onDelete={onDelete}
        onTransfer={onTransfer}
      />,
    );

    const kebab = screen.getByRole('button', {
      name: /more actions|більше дій/i,
    });
    expect(kebab).toBeInTheDocument();

    fireEvent.click(kebab);
    const transferBtn = screen.getByRole('button', {
      name: /transfer|перемістити/i,
    });
    fireEvent.click(transferBtn);
    expect(onTransfer).toHaveBeenCalledWith([p1, p3]);

    fireEvent.click(kebab);
    const deleteBtn = screen.getByRole('button', {
      name: /delete|видалити/i,
    });
    fireEvent.click(deleteBtn);
    expect(onDelete).toHaveBeenCalledWith([p1, p3]);
  });

  it('child row kebab still operates on that one unit even when siblings are checked', () => {
    const onDelete = vi.fn();
    const onTransfer = vi.fn();

    render(
      <StockTable
        {...stockTableProps}
        products={[p1, p2, p3]}
        groups={[group]}
        view='models'
        visibleColumns={['select', 'name', 'action']}
        selectedProductIds={['prod-1', 'prod-2']}
        onDelete={onDelete}
        onTransfer={onTransfer}
      />,
    );

    const expandBtn = screen.getByRole('button', {
      name: /show serials for terrae 30e/i,
    });
    fireEvent.click(expandBtn);

    const kebabs = screen.getAllByRole('button', {
      name: /more actions|більше дій/i,
    });
    expect(kebabs).toHaveLength(4);

    fireEvent.click(kebabs[2]);
    const transferBtn = screen.getByRole('button', {
      name: /transfer|перемістити/i,
    });
    fireEvent.click(transferBtn);
    expect(onTransfer).toHaveBeenCalledWith(p2);
  });

  it('hides Transfer for non-movable units and passes only movable units from mixed group checks', () => {
    const onDelete = vi.fn();
    const onTransfer = vi.fn();

    render(
      <StockTable
        {...stockTableProps}
        products={[p1, p2, p3]}
        groups={[group]}
        view='models'
        visibleColumns={['select', 'name', 'action']}
        selectedProductIds={['prod-1', 'prod-2']}
        movableProductIds={new Set(['prod-1', 'prod-3'])}
        onDelete={onDelete}
        onTransfer={onTransfer}
      />,
    );

    const expandBtn = screen.getByRole('button', {
      name: /show serials for terrae 30e/i,
    });
    fireEvent.click(expandBtn);

    const kebabs = screen.getAllByRole('button', {
      name: /more actions|більше дій/i,
    });

    // Group row kebab passes only movable checked unit (prod-1, not prod-2)
    fireEvent.click(kebabs[0]);
    fireEvent.click(
      screen.getByRole('button', { name: /transfer|перемістити/i }),
    );
    expect(onTransfer).toHaveBeenCalledWith([p1]);

    // Non-movable child row (prod-2) omits Transfer in kebab
    fireEvent.click(kebabs[2]);
    expect(
      screen.queryByRole('button', { name: /transfer|перемістити/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /delete|видалити/i }),
    ).toBeInTheDocument();
  });
});
