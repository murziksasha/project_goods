import type { TFunction } from 'i18next';
import type { CSSProperties } from 'react';
import i18n from '../../../shared/i18n/config';
import type { Employee } from '../../../entities/employee';
import type {
  Product,
  ProductFormValues,
  ProductModelUpdatePayload,
} from '../../../entities/product';
import type {
  CatalogProduct,
  CatalogProductFormValues,
} from '../../../entities/catalog-product';
import type {
  Supplier,
  SupplierFormValues,
} from '../../../entities/supplier';
import type {
  SupplierOrder,
  SupplierOrderStatus,
} from '../../../entities/supplier-order';
import type { Sale } from '../../../entities/sale';
import type { PrintForm } from '../../../entities/settings';
import {
  defaultStockStatusFilters,
  type StockStatusFilter,
  type StockSupplierOrderLink,
  type StockWarehouseMeta,
} from './stock-balance';

export type WarehouseTab =
  | 'stock'
  | 'receipts'
  | 'transfers'
  | 'information'
  | 'settings';
export type StockViewMode = 'units' | 'models';
export type ReceiptsViewMode = 'orders' | 'lines';
export type WarehouseColumnsTab = 'stock' | 'receipts';
export type StockColumnKey =
  | 'select'
  | 'name'
  | 'serial'
  | 'article'
  | 'date'
  | 'purchase'
  | 'warehouse'
  | 'location'
  | 'clientOrder'
  | 'supplierOrder'
  | 'supplier'
  | 'note'
  | 'action';
export type ReceiptsColumnKey =
  | 'number'
  | 'product'
  | 'quantity'
  | 'price'
  | 'amount'
  | 'paid'
  | 'supplier'
  | 'receiptDate'
  | 'acceptedBy'
  | 'approvedBy'
  | 'status'
  | 'payment';
export type WarehouseColumnVisibility = {
  stock: StockColumnKey[];
  receipts: ReceiptsColumnKey[];
};
export type WarehouseSearchMode =
  | 'serial'
  | 'name'
  | 'article'
  | 'warehouse'
  | 'supplier';
export type ReceiptStatus =
  | 'new'
  | 'approved'
  | 'partially_stocked'
  | 'received'
  | 'cancelled';
export const receiptStatusFilterOptions: ReceiptStatus[] = [
  'new',
  'approved',
  'partially_stocked',
  'received',
  'cancelled',
];
export const receiptChipToOrderStatuses: Record<
  ReceiptStatus,
  SupplierOrderStatus[]
> = {
  new: ['request', 'ordered'],
  approved: ['approved'],
  partially_stocked: ['partially_stocked'],
  received: ['stocked', 'partially_completed', 'overdue'],
  cancelled: ['cancelled', 'unavailable'],
};
export type WarehouseFilters = {
  name: string;
  serial: string;
  article: string;
  warehouse: string;
  supplier: string;
  buyer: string;
  location: string;
  statuses: ReceiptStatus[];
  stockStatuses: StockStatusFilter[];
  favoritesOnly: boolean;
  statusSelectionExplicit?: boolean;
};
export type SavedWarehouseFilter = {
  id: string;
  employeeId: string;
  /** @deprecated legacy localStorage field; prefer employeeId */
  employeeName?: string;
  name: string;
  icon: string;
  tab: WarehouseTab;
  filters: WarehouseFilters;
  createdAt: string;
};
export type SettingsTab =
  | 'service-centers'
  | 'warehouses'
  | 'administrators';

export type ServiceCenter = {
  id: string;
  name: string;
  color: string;
  address: string;
  phone: string;
};
export type WarehouseLocation = { id: string; name: string };
export type ReceiptRow = {
  id: string;
  number: string;
  orderBaseNumber?: string;
  supplierOrderId?: string;
  supplierOrderItemIndex?: number;
  catalogProductId?: string;
  productName: string;
  quantity: number;
  price: number;
  amount: number;
  paid: number;
  supplierName: string;
  createdAt: string;
  acceptedBy: string;
  approvedBy: string;
  acceptedAt: string;
  status: ReceiptStatus;
  orderStatus: SupplierOrderStatus;
  paymentStatus?:
    | 'pending'
    | 'paid'
    | 'without_payment'
    | 'cancelled';
  supplierOrderIsFavorite?: boolean;
  note: string;
};

export type SupplierOrderLink = {
  order: SupplierOrder;
  itemIndex: number;
  displayNumber: string;
} & StockSupplierOrderLink<SupplierOrder>;
export type WarehouseItem = {
  id: string;
  name: string;
  isActive: boolean;
  serviceCenterId: string;
  receiptAddress: string;
  receiptPhone: string;
  locations: WarehouseLocation[];
};
export type Administrator = {
  employeeId: string;
  warehouseIds: string[];
  defaultWarehouseId: string;
  defaultLocationId: string;
};
export type ServiceCenterFormState = {
  name: string;
  color: string;
  address: string;
  phone: string;
};
export type WarehouseFormState = {
  name: string;
  isActive: boolean;
  serviceCenterId: string;
  receiptAddress: string;
  receiptPhone: string;
  locations: WarehouseLocation[];
};
export type ProductWarehouseMeta = StockWarehouseMeta;
export type TransferFormState = {
  productId: string;
  toWarehouseId: string;
  toLocationId: string;
  note: string;
};
export type TransferHistoryRow = {
  id: string;
  productName: string;
  serialNumber: string;
  fromWarehouseName: string;
  fromLocationName: string;
  toWarehouseName: string;
  toLocationName: string;
  note: string;
  createdAt: string;
  createdBy: string;
};

export type WarehousePanelProps = {
  /** Saved print forms; `null` while settings are loading (printing is blocked). */
  printForms: PrintForm[] | null;
  products: Product[];
  sales: Sale[];
  catalogProducts: CatalogProduct[];
  employees: Employee[];
  canViewSupplierOrders: boolean;
  canManageSupplierOrders: boolean;
  isLoading: boolean;
  productForm: ProductFormValues;
  isProductSaving: boolean;
  isProductEditing: boolean;
  onProductChange: <K extends keyof ProductFormValues>(
    field: K,
    value: ProductFormValues[K],
  ) => void;
  onProductSubmit: () => void;
  onProductCancelEdit: () => void;
  onProductEdit: (product: Product) => void;
  onProductDelete: (product: Product) => void;
  onProductsDelete?: (
    products: Product[],
  ) => Promise<{ deleted: Product[]; failed: Product[] }>;
  onDeleteProducts?: (
    products: Product[],
  ) => Promise<{ deleted: Product[]; failed: Product[] }>;
  onProductTransfer: (
    product: Product,
    target: {
      warehouseId: string;
      locationId: string;
      note: string;
    },
  ) => Promise<boolean>;
  onProductsTransfer?: (
    products: Product[],
    target: {
      warehouseId: string;
      locationId: string;
      note: string;
    },
  ) => Promise<{ moved: Product[]; failed: Product[] }>;
  onTransferProducts?: (
    products: Product[],
    target: {
      warehouseId: string;
      locationId: string;
      note: string;
    },
  ) => Promise<{ moved: Product[]; failed: Product[] }>;
  suppliers: Supplier[];
  onCreateSupplier: (payload: SupplierFormValues) => Promise<boolean>;
  onUpdateSupplier: (
    supplierId: string,
    payload: SupplierFormValues,
  ) => Promise<boolean>;
  onUpdateCatalogProduct: (
    catalogProductId: string,
    payload: CatalogProductFormValues,
  ) => Promise<boolean>;
  onUpdateProductModel: (
    payload: ProductModelUpdatePayload,
  ) => Promise<boolean>;
  currentEmployeeId: string;
  currentEmployeeName: string;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
  onOpenSaleCard?: (sale: {
    id: string;
    kind: 'repair' | 'sale';
  }) => void;
  syncedWarehouseTab?: WarehouseTab | null;
  onNavigateWarehouseTab?: (
    tab: WarehouseTab,
    options?: { replace?: boolean; previousTab?: WarehouseTab },
  ) => void;
};

export const tabs: Array<{
  key: WarehouseTab;
  labelKey: string;
  badge?: string;
}> = [
  { key: 'stock', labelKey: 'warehouse.tabs.stock' },
  { key: 'receipts', labelKey: 'warehouse.tabs.receipts' },
  { key: 'transfers', labelKey: 'warehouse.tabs.transfers' },
  { key: 'information', labelKey: 'warehouse.tabs.information' },
  { key: 'settings', labelKey: 'warehouse.tabs.settings' },
];

export const searchModes: Array<{
  key: WarehouseSearchMode;
  labelKey: string;
}> = [
  { key: 'serial', labelKey: 'warehouse.searchModes.serial' },
  { key: 'name', labelKey: 'warehouse.searchModes.name' },
  { key: 'article', labelKey: 'warehouse.searchModes.article' },
  { key: 'warehouse', labelKey: 'warehouse.searchModes.warehouse' },
  { key: 'supplier', labelKey: 'warehouse.searchModes.supplier' },
];

export const settingsTabs: Array<{
  key: SettingsTab;
  labelKey: string;
}> = [
  {
    key: 'service-centers',
    labelKey: 'warehouse.settings.tabs.serviceCenters',
  },
  {
    key: 'warehouses',
    labelKey: 'warehouse.settings.tabs.warehouses',
  },
  {
    key: 'administrators',
    labelKey: 'warehouse.settings.tabs.administrators',
  },
];

export const initialServiceCenters: ServiceCenter[] = [];
export const initialWarehouses: WarehouseItem[] = [];
export const initialAdministrators: Administrator[] = [];
export const emptySupplierOrders: SupplierOrder[] = [];
export const transferPageSize = 8;
export const warehouseFiltersStorageKey =
  'project-goods.warehouse-filters';

export const getWarehouseFiltersStorageKey = (
  employeeId?: string,
): string =>
  employeeId?.trim()
    ? `${warehouseFiltersStorageKey}.${employeeId.trim()}`
    : warehouseFiltersStorageKey;

export interface StoredWarehouseFilters {
  activeTab?: WarehouseTab;
  query?: string;
  searchMode?: WarehouseSearchMode;
  settingsTab?: SettingsTab;
  currentPage?: number;
  pageSize?: number;
  stockView?: StockViewMode;
  receiptsView?: ReceiptsViewMode;
  receiptStatus?: ReceiptStatus | 'all';
  receiptStatuses?: ReceiptStatus[];
  statuses?: ReceiptStatus[];
  stockStatuses?: StockStatusFilter[];
  favoritesOnly?: boolean;
  statusSelectionExplicit?: boolean;
}

export const readStoredWarehouseFilters = (
  employeeId?: string,
): StoredWarehouseFilters => {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const userKey = getWarehouseFiltersStorageKey(employeeId);
    const raw =
      window.localStorage.getItem(userKey) ||
      (userKey !== warehouseFiltersStorageKey
        ? window.localStorage.getItem(warehouseFiltersStorageKey)
        : null);
    return raw ? (JSON.parse(raw) as StoredWarehouseFilters) : {};
  } catch {
    return {};
  }
};

export const getWarehouseSeedPageSize = (
  employeeId?: string,
): number | undefined => {
  if (typeof window === 'undefined' || !window.localStorage) return undefined;
  if (employeeId?.trim()) {
    try {
      const userRaw = window.localStorage.getItem(
        getWarehouseFiltersStorageKey(employeeId),
      );
      if (userRaw) {
        const parsed = JSON.parse(userRaw);
        if (typeof parsed?.pageSize === 'number') {
          return parsed.pageSize;
        }
      }
    } catch {
      // Continue to common key if employee key fails to parse
    }
  }
  try {
    const commonRaw = window.localStorage.getItem(warehouseFiltersStorageKey);
    if (commonRaw) {
      const parsed = JSON.parse(commonRaw);
      if (typeof parsed?.pageSize === 'number') {
        return parsed.pageSize;
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
};
export const warehouseColumnsStorageKey =
  'project-goods.warehouse-columns';
export const warehouseStockNameWidthStorageKey =
  'project-goods.warehouse-stock-name-width';
export const warehouseStockNameWidthMin = 180;
export const warehouseStockNameWidthMax = 720;
export const warehouseStockNameWidthDefault = 320;
export const warehouseStockColumnWidths: Record<
  StockColumnKey,
  number
> = {
  select: 44,
  name: warehouseStockNameWidthDefault,
  serial: 130,
  article: 130,
  date: 100,
  purchase: 118,
  warehouse: 160,
  location: 150,
  clientOrder: 168,
  supplierOrder: 188,
  supplier: 148,
  note: 160,
  action: 76,
};

export const getWarehouseStockTableMinWidth = (
  visibleColumns: StockColumnKey[],
  nameColumnWidth = warehouseStockNameWidthDefault,
) =>
  visibleColumns.reduce((sum, columnKey) => {
    if (columnKey === 'name') return sum + nameColumnWidth;
    return sum + warehouseStockColumnWidths[columnKey];
  }, 0);

export const clampWarehouseStockNameWidth = (value: number) =>
  Math.min(
    warehouseStockNameWidthMax,
    Math.max(warehouseStockNameWidthMin, Math.round(value)),
  );

export const readWarehouseStockNameWidth = () => {
  try {
    const parsed = Number(
      window.localStorage.getItem(warehouseStockNameWidthStorageKey),
    );
    return Number.isFinite(parsed) && parsed > 0
      ? clampWarehouseStockNameWidth(parsed)
      : warehouseStockNameWidthDefault;
  } catch {
    return warehouseStockNameWidthDefault;
  }
};

export const writeWarehouseStockNameWidth = (value: number) => {
  try {
    window.localStorage.setItem(
      warehouseStockNameWidthStorageKey,
      String(clampWarehouseStockNameWidth(value)),
    );
  } catch {
    return;
  }
};
export const savedWarehouseFiltersStorageKey =
  'project-goods.saved-warehouse-filters';
export const initialWarehouseFilters: WarehouseFilters = {
  name: '',
  serial: '',
  article: '',
  warehouse: '',
  supplier: '',
  buyer: '',
  location: '',
  statuses: [...receiptStatusFilterOptions],
  stockStatuses: [...defaultStockStatusFilters],
  favoritesOnly: false,
  statusSelectionExplicit: true,
};

export const normalizeReceiptStatuses = (
  filters?: Partial<WarehouseFilters> & {
    status?: ReceiptStatus | '';
  },
): ReceiptStatus[] => {
  if (Array.isArray(filters?.statuses)) {
    return filters.statuses.filter((status) =>
      receiptStatusFilterOptions.includes(status),
    );
  }
  if (
    filters?.status &&
    receiptStatusFilterOptions.includes(
      filters.status as ReceiptStatus,
    )
  ) {
    return [filters.status as ReceiptStatus];
  }
  return [];
};
export const warehouseFilterIconOptions = [
  '*',
  '#',
  '@',
  '$',
  '%',
  '+',
  '\u2753',
  '\u2702\ufe0f',
  '\ud83e\udd16',
  '\ud83d\udcc8',
  '\ud83e\ude9f',
  '\ud83d\udc26',
  '\u2733\ufe0f',
  '\u00a9\ufe0f',
  '\ud83d\udd07',
  '\u2795',
  '\ud83d\udc19',
  '\u2195\ufe0f',
  '\u2716\ufe0f',
  '\ud83d\udc4d',
  '\ud83d\udc4e',
  '\u261d\ufe0f',
  '\ud83d\udcde',
  '\ud83d\udd2d',
  '\ud83d\udd12',
  'VISA',
  '\ud83d\udd17',
  '\ud83c\udf4e',
  '\ud83d\udcb2',
  '\u21a9\ufe0f',
  '\ud83e\uddee',
  '\u2620\ufe0f',
  '\ud83d\udd0c',
  '\u2796',
  '\ud83d\udcbc',
  '\ud83d\ude97',
  '\ud83d\ude80',
  '\u2708\ufe0f',
  '\ud83d\udeb4',
  '\u267f\ufe0f',
  '\u2194\ufe0f',
  '\u2605',
  '\u2606',
  '\u2728',
];
export const availableWarehouseColumns: {
  stock: StockColumnKey[];
  receipts: ReceiptsColumnKey[];
} = {
  stock: [
    'select',
    'name',
    'serial',
    'article',
    'date',
    'purchase',
    'warehouse',
    'location',
    'clientOrder',
    'supplierOrder',
    'supplier',
    'note',
    'action',
  ],
  receipts: [
    'number',
    'product',
    'quantity',
    'price',
    'amount',
    'paid',
    'supplier',
    'receiptDate',
    'acceptedBy',
    'approvedBy',
    'status',
    'payment',
  ],
};
export const defaultWarehouseVisibleColumns: WarehouseColumnVisibility =
  {
    stock: [
      'select',
      'name',
      'serial',
      'date',
      'purchase',
      'warehouse',
      'supplierOrder',
      'supplier',
      'action',
    ],
    receipts: [
      'number',
      'product',
      'quantity',
      'price',
      'amount',
      'supplier',
    ],
  };
export const lockedWarehouseColumns: {
  stock: StockColumnKey[];
  receipts: ReceiptsColumnKey[];
} = {
  stock: ['select'],
  receipts: ['number'],
};

export const getReceiptPaymentStatusLabel = (
  status: NonNullable<ReceiptRow['paymentStatus']>,
) => {
  const labelKey = `orders.supplier.paymentStatuses.${status}`;
  const translated = i18n.t(labelKey);
  return translated === labelKey ? status : translated;
};

export const getReceiptPaymentStatusClass = (
  status: NonNullable<ReceiptRow['paymentStatus']>,
) => `receipt-payment-status receipt-payment-status-${status}`;

export const toServiceCenterForm = (
  c?: ServiceCenter,
): ServiceCenterFormState => ({
  name: c?.name ?? '',
  color: c?.color ?? '#000000',
  address: c?.address ?? '',
  phone: c?.phone ?? '+380',
});

export const toWarehouseForm = (
  w?: WarehouseItem,
): WarehouseFormState => ({
  name: w?.name ?? '',
  isActive: w?.isActive ?? true,
  serviceCenterId: w?.serviceCenterId ?? '',
  receiptAddress: w?.receiptAddress ?? '',
  receiptPhone: w?.receiptPhone ?? '',
  locations: w?.locations.map((x) => ({ ...x })) ?? [
    { id: `l-draft-${Date.now()}`, name: '' },
  ],
});

export const normalizeProductName = (value: string) =>
  value.trim().toLowerCase();

export const filterReceiptRows = ({
  receipts,
  query,
  filters,
}: {
  receipts: ReceiptRow[];
  query: string;
  filters: WarehouseFilters;
}) => {
  const normalizedQuery = query.trim().toLowerCase();

  return receipts.filter((receipt) => {
    const matchesQuery =
      !normalizedQuery ||
      [
        String(receipt.number),
        receipt.productName,
        receipt.supplierName,
        receipt.status,
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    if (!matchesQuery) return false;

    if (filters.favoritesOnly && !receipt.supplierOrderIsFavorite) {
      return false;
    }

    if (
      filters.name.trim() &&
      !receipt.productName
        .toLowerCase()
        .includes(filters.name.trim().toLowerCase())
    ) {
      return false;
    }

    const supplier = filters.supplier.trim().toLowerCase();
    if (
      supplier &&
      !receipt.supplierName.toLowerCase().includes(supplier)
    ) {
      return false;
    }

    if (
      filters.buyer.trim() &&
      receipt.acceptedBy.toLowerCase() !==
        filters.buyer.trim().toLowerCase()
    ) {
      return false;
    }

    if (filters.statuses.length === 0) {
      return false;
    }

    if (
      !filters.statuses.some((chip) =>
        receiptChipToOrderStatuses[chip].includes(receipt.orderStatus),
      )
    ) {
      return false;
    }

    return true;
  });
};

export type ReceiptOrderGroup = {
  id: string;
  number: string;
  receipts: ReceiptRow[];
};

export const groupReceiptRowsByOrder = (
  receipts: ReceiptRow[],
): ReceiptOrderGroup[] => {
  const order: string[] = [];
  const groups = new Map<string, ReceiptOrderGroup>();

  receipts.forEach((receipt) => {
    const id = receipt.supplierOrderId || receipt.id;
    const existing = groups.get(id);
    if (existing) {
      existing.receipts.push(receipt);
      return;
    }
    groups.set(id, {
      id,
      number: receipt.orderBaseNumber || receipt.number,
      receipts: [receipt],
    });
    order.push(id);
  });

  return order.map((id) => groups.get(id)!);
};

export const getReceiptGroupTotals = (receipts: ReceiptRow[]) => {
  const quantity = receipts.reduce(
    (sum, receipt) => sum + receipt.quantity,
    0,
  );
  const amount = receipts.reduce(
    (sum, receipt) => sum + receipt.amount,
    0,
  );
  const paid = receipts[0]?.paid ?? 0;
  return {
    quantity,
    amount,
    paid,
    unpaid: Math.max(0, amount - paid),
  };
};

export const getReceiptStatusClassName = (status: ReceiptStatus) =>
  status === 'cancelled'
    ? 'receipt-status receipt-status-cancelled'
    : status === 'received'
      ? 'receipt-status receipt-status-received'
      : status === 'new'
        ? 'receipt-status receipt-status-new'
        : 'receipt-status receipt-status-approved';

const hexColorToRgb = (value: string) => {
  const normalized = value.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
};

export const getWarehouseBadgeAccentStyle = (
  color?: string,
): CSSProperties | undefined => {
  if (!color) return undefined;
  const rgb = hexColorToRgb(color);
  if (!rgb) return undefined;
  return {
    '--warehouse-badge-accent': color,
    '--warehouse-badge-accent-bg': `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`,
    '--warehouse-badge-accent-border': `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.34)`,
  } as CSSProperties;
};

const translateWarehouseKey = (
  translate: TFunction,
  key: string,
  fallback: string,
) => {
  const translated = translate(key);
  return translated === key ? fallback : translated;
};

export const getWarehouseColumnLabelKey = (
  columnKey: StockColumnKey | ReceiptsColumnKey,
  tab: WarehouseColumnsTab,
) => `warehouse.tables.${tab}.columns.${columnKey}`;

export const getWarehouseColumnLabel = (
  columnKey: StockColumnKey | ReceiptsColumnKey,
  tab: WarehouseColumnsTab,
  translate: TFunction = i18n.t.bind(i18n),
) => {
  const tableKey = getWarehouseColumnLabelKey(columnKey, tab);
  const tableLabel = translateWarehouseKey(translate, tableKey, '');
  if (tableLabel) return tableLabel;
  return translateWarehouseKey(
    translate,
    `warehouse.columns.${columnKey}`,
    columnKey,
  );
};

export const getWarehouseSearchModeLabel = (
  mode: WarehouseSearchMode,
  translate: TFunction = i18n.t.bind(i18n),
) =>
  translateWarehouseKey(
    translate,
    `warehouse.searchModes.${mode}`,
    mode,
  );
