import type { MouseEvent as ReactMouseEvent } from 'react';
import JsBarcode from 'jsbarcode';
import type { Employee } from '../../../../../entities/employee';
import type {
  Sale,
  SaleCostAuditEntry,
  SaleCostSnapshot,
  ServiceCostMethod,
} from '../../../../../entities/sale';
import { isRepairOrder } from '../../../../../entities/sale';
import {
  formatSaleKit,
  formatSaleKitLabel,
  getSaleKit,
  getSaleListItemSerial,
  getSaleListLineItems,
  getSaleListPrimaryItem,
  getSaleProductArticle,
  getSaleProductId,
  getSaleProductName,
  getSaleProductSerialNumber,
} from '../../../../../entities/sale';
import {
  formatCurrency,
  formatDateTime,
} from '../../../../../shared/lib/format';
import { sanitizePrintHtml } from '../../../../../shared/lib/sanitizeHtml';
import i18n from '../../../../../shared/i18n/config';
import { formatAmountInWords, formatPrintAmount, printT } from '../../../../../shared/lib/printFormatting';
import { formatPhoneForPrint } from '../../../../../shared/lib/phoneFormatter';
import { getSaleClientDisplayName } from '../../../model/sale-client-display';
import { groupPrintProductLineItems } from '../../../model/order-line-item-groups';
import type { SupplierOrder } from '../../../../../entities/supplier-order';
import type { WarehouseSettings } from '../../../../../entities/warehouse-settings';
import type {
  Product,
  ProductModelUpdatePayload,
} from '../../../../../entities/product';
import type { CatalogProduct } from '../../../../../entities/catalog-product';
import type {
  ClientDevice,
  ClientDeviceFormValues,
} from '../../../../../entities/client-device';
import type { PrintForm } from '../../../../../entities/settings';
import {
  formatOrderNumberShort,
  formatPrintAcceptedDate,
  formatPrintAcceptedTime,
  getOrientedLabelSize,
  getIncludedVatAmounts,
  getPrintFormTemplateData,
  getPrintContentMarginVars,
  getWarehouseBarcodePrintForm,
  getWarehouseLabelTemplateData,
  normalizeContentMargins,
  normalizeLabelSize,
  printDocumentStyles,
  printLabelDocumentStyles,
  fitPrintLabelLayout,
  renderPrintTemplate as renderSettingsPrintTemplate,
  type PrintTemplateData,
} from '../../../../../entities/settings';

export type OrdersWorkspaceProps = {
  sales: Sale[];
  employees: Employee[];
  isLoading: boolean;
  activeTab: OrdersTab;
  visibleTabs: OrdersTab[];
  permittedTabs?: OrdersTab[];
  searchValue: string;
  currentEmployee: Employee | null;
  canCreateOrders: boolean;
  onActiveTabChange: (tab: OrdersTab) => void;
  onToggleTabVisibility?: (tab: OrdersTab) => void;
  onSearchChange: (value: string) => void;
  onCreateOrder: (tab: OrdersTab) => void;
  createOrderHref: string;
  getCreateOrderHref: (tab: OrdersTab) => string;
  onSaleUpdate: (sale: Sale) => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
  externalSelectedSaleId?: string | null;
  onExternalSaleOpenHandled?: () => void;
  onSelectedSaleIdChange?: (saleId: string | null) => void;
  onOpenClientCard: (clientId: string) => void;
  products: Product[];
  clientDevices: ClientDevice[];
  catalogProducts: CatalogProduct[];
  printForms: PrintForm[];
  /** Saved print forms for stock labels; `null` while settings are loading. */
  labelPrintForms: PrintForm[] | null;
  printCompanySettings: PrintCompanySettings;
  onCreateClientDevice: (
    payload: ClientDeviceFormValues,
  ) => Promise<boolean>;
  onUpdateClientDevice: (
    deviceId: string,
    payload: ClientDeviceFormValues,
  ) => Promise<boolean>;
  onDeleteClientDevice: (deviceId: string) => Promise<boolean>;
  onUpdateProductModel: (
    payload: ProductModelUpdatePayload,
  ) => Promise<boolean>;
  pendingPaymentSale?: Sale | null;
  onPendingPaymentSaleHandled?: () => void;
};

export type PrintCompanySettings = {
  warehouseSettings?: WarehouseSettings;
  products?: Product[];
  serviceName: string;
  company: string;
  companyAddress: string;
  companyId: string;
  companyIban: string;
  companyEmail: string;
  companySite: string;
};

export type OrderPrintRequest = {
  sale: Sale;
  lineItems: OrderLineItem[];
  paidAmount: number;
  orderNumber: string;
};

export type OrdersTab =
  | 'orders'
  | 'kanban'
  | 'sales'
  | 'supplierOrders'
  | 'supplierInformation'
  | 'ordersReports';
export type OrdersColumnKey =
  | 'orderNumber'
  | 'client'
  | 'status'
  | 'primaryItem'
  | 'price'
  | 'paid'
  | 'term'
  | 'warehouse'
  | 'manager'
  | 'master'
  | 'received'
  | 'createdAt'
  | 'readyDate';
export type OrdersColumnVisibility = Record<
  OrdersTab,
  OrdersColumnKey[]
>;
export const isPlainLeftClick = (
  event: ReactMouseEvent<HTMLAnchorElement>,
) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

export type RepairStatus =
  | 'issued'
  | 'ready'
  | 'new'
  | 'paid'
  | 'away'
  | 'diagnostics'
  | 'pendingApproval'
  | 'inRepair'
  | 'refinement'
  | 'waitingParts'
  | 'clientApproved'
  | 'clientRejected'
  | 'issuedWithoutRepair'
  | 'notPickedUp';
export type SaleStatus =
  | 'new'
  | 'reserved'
  | 'paid'
  | 'issued'
  | 'returned'
  | 'away';
export type OrderStatus = RepairStatus | SaleStatus;
export type PaymentAction =
  | 'deposit'
  | 'depositAndIssue'
  | 'issueWithoutPayment';
export type PaymentTargetStatus =
  | 'issued'
  | 'issuedWithoutRepair'
  | 'paid';
export type TimelineEntry = {
  id: string;
  kind?: 'manual' | 'system';
  author: string;
  message: string;
  createdAt: string;
};
export type PaymentEntry = {
  id: string;
  type: 'deposit' | 'refund';
  paymentMethod: 'cash' | 'non-cash';
  amount: number;
  cashboxId: string;
  cashboxName: string;
  createdAt: string;
  author: string;
};
export type PaymentMethod = 'cash' | 'non-cash';
export type OrderLineItemKind = 'product' | 'service';
export type OrderLineItem = {
  id: string;
  kind: OrderLineItemKind;
  productId?: string;
  catalogProductId?: string;
  serviceId?: string;
  name: string;
  price: number;
  quantity: number;
  warrantyPeriod: number;
  serialNumbers?: string[];
  costMethod?: ServiceCostMethod | null;
  recordedMinutes?: number | null;
  fixedCost?: number | null;
  hourlyCost?: number | null;
  directExpenses?: number | null;
  unitCostOverride?: number | null;
  isCostOverridden?: boolean | null;
  requiresCostAudit?: boolean | null;
  costSnapshot?: SaleCostSnapshot | null;
  auditedCost?: SaleCostSnapshot | null;
  costAuditLog?: SaleCostAuditEntry[];
};
export type RepairTypeFilter = 'all' | 'paid' | 'warranty';
export type SaleTypeFilter = 'all' | 'rapid' | 'regular';
export type OrdersFilters = {
  statuses: OrderStatus[];
  orderNumber: string;
  client: string;
  assigneeId: string;
  warehouse: string;
  repairType: RepairTypeFilter;
  saleType: SaleTypeFilter;
  paymentMethod: '' | PaymentMethod;
  dateFrom: string;
  dateTo: string;
  product: string;
  service: string;
  favoritesOnly: boolean;
  masterIds: string[];
  includeUnassignedMaster: boolean;
};
export type SavedOrdersFilter = {
  id: string;
  employeeId: string;
  name: string;
  icon: string;
  tab: OrdersTab;
  filters: OrdersFilters;
  createdAt: string;
};

export type OrderTabDefinition = {
  key: OrdersTab;
  labelKey: string;
};

export const orderTabs: OrderTabDefinition[] = [
  { key: 'orders', labelKey: 'orders.tabs.orders' },
  { key: 'kanban', labelKey: 'orders.tabs.kanban' },
  { key: 'sales', labelKey: 'orders.tabs.sales' },
  { key: 'supplierOrders', labelKey: 'orders.tabs.supplierOrders' },
  {
    key: 'supplierInformation',
    labelKey: 'orders.tabs.supplierInformation',
  },
  {
    key: 'ordersReports',
    labelKey: 'orders.tabs.ordersReports',
  },
];

export const isRepairOrdersTab = (tab: OrdersTab) =>
  tab === 'orders' || tab === 'kanban';

export const supplierOrderSaleLinkPrefix = '[LINKED_SALE_ID:';
export const supplierOrderClientLinkPrefix = '[LINKED_CLIENT_ID:';
export const orderDetailSectionsStorageKey =
  'project-goods.order-detail-sections';
export const orderDetailRelatedTabStorageKey =
  'project-goods.order-detail-related-tab';

export const buildSupplierOrderLinkNote = (
  saleReference: string,
  clientId: string,
) =>
  `${supplierOrderSaleLinkPrefix}${saleReference}] ${supplierOrderClientLinkPrefix}${clientId}]`;

export const withSupplierOrderLinkNote = (
  note: string,
  saleReference: string,
  clientId: string,
) => {
  const linkNote = buildSupplierOrderLinkNote(
    saleReference,
    clientId,
  );
  const normalizedNote = note.trim();
  const withoutExistingMarkers = normalizedNote
    .replace(/\[LINKED_SALE_ID:[^\]]+\]/gi, '')
    .replace(/\[LINKED_CLIENT_ID:[^\]]+\]/gi, '')
    .trim();
  return withoutExistingMarkers
    ? `${withoutExistingMarkers}\n${linkNote}`
    : linkNote;
};

export const extractLinkedValueFromNote = (
  note: string,
  prefix: string,
) => {
  const pattern = new RegExp(
    `${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\]]+)\\]`,
    'i',
  );
  return note.match(pattern)?.[1]?.trim() ?? '';
};

export const extractLinkedSaleIdFromSupplierOrder = (
  order: SupplierOrder,
) =>
  extractLinkedValueFromNote(
    order.note ?? '',
    supplierOrderSaleLinkPrefix,
  );

export const extractLinkedClientIdFromSupplierOrder = (
  order: SupplierOrder,
) =>
  extractLinkedValueFromNote(
    order.note ?? '',
    supplierOrderClientLinkPrefix,
  );

export const isSupplierOrderLinkedToSale = (
  order: SupplierOrder,
  sale: Sale,
) => {
  const linkedSaleRef = extractLinkedSaleIdFromSupplierOrder(order)
    .trim()
    .toLowerCase();
  if (!linkedSaleRef) return false;

  const saleRecordNumber = (sale.recordNumber ?? '')
    .trim()
    .toLowerCase();
  const saleId = sale.id.trim().toLowerCase();

  return (
    (saleRecordNumber.length > 0 &&
      linkedSaleRef === saleRecordNumber) ||
    (saleId.length > 0 && linkedSaleRef === saleId)
  );
};

export type StoredOrderDetailSectionState = {
  productsOpen?: boolean;
  servicesOpen?: boolean;
  liveFeedOpen?: boolean;
  mainInfoOpen?: boolean;
  noteOpen?: boolean;
};

export type StoredOrderDetailSections = Record<
  string,
  StoredOrderDetailSectionState
>;

export const readOrderDetailSectionsState =
  (): StoredOrderDetailSections => {
    try {
      const raw = JSON.parse(
        window.localStorage.getItem(orderDetailSectionsStorageKey) ??
          '{}',
      ) as StoredOrderDetailSections;
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  };

export const writeOrderDetailSectionsState = (
  value: StoredOrderDetailSections,
) => {
  window.localStorage.setItem(
    orderDetailSectionsStorageKey,
    JSON.stringify(value),
  );
};

export const patchOrderDetailSectionState = (
  saleId: string,
  patch: StoredOrderDetailSectionState,
) => {
  const current = readOrderDetailSectionsState();
  writeOrderDetailSectionsState({
    ...current,
    [saleId]: {
      ...current[saleId],
      ...patch,
    },
  });
};

export const getStoredOrderDetailRelatedTab = (): OrdersTab => {
  try {
    const storedTab = window.localStorage.getItem(
      orderDetailRelatedTabStorageKey,
    );
    return storedTab === 'orders' ||
      storedTab === 'kanban' ||
      storedTab === 'sales' ||
      storedTab === 'supplierOrders' ||
      storedTab === 'supplierInformation' ||
      storedTab === 'ordersReports'
      ? storedTab
      : 'orders';
  } catch {
    return 'orders';
  }
};

export const getSupplierOrderStatusLabel = (
  status: SupplierOrder['status'],
) => {
  const labelKey = `orders.supplier.orderStatuses.${status}`;
  const translated = i18n.t(labelKey);
  return translated === labelKey ? status : translated;
};

export const ordersColumnsStorageKey = 'project-goods.orders-columns';
export const savedOrdersFiltersStorageKey =
  'project-goods.saved-orders-filters';
export const activeOrdersFiltersStorageKey =
  'project-goods.orders-active-filters';
export const filterIconOptions = [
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
  '@',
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
export const allOrdersColumnKeys: OrdersColumnKey[] = [
  'orderNumber',
  'client',
  'status',
  'primaryItem',
  'price',
  'paid',
  'term',
  'warehouse',
  'manager',
  'master',
  'received',
  'createdAt',
  'readyDate',
];
export const defaultVisibleColumns: OrdersColumnVisibility = {
  // Lean defaults for scanability; full set remains available via column picker.
  orders: [
    'orderNumber',
    'client',
    'status',
    'primaryItem',
    'price',
    'paid',
    'term',
    'createdAt',
  ],
  kanban: [
    'orderNumber',
    'client',
    'status',
    'primaryItem',
    'price',
    'paid',
    'term',
    'createdAt',
  ],
  sales: [
    'orderNumber',
    'client',
    'primaryItem',
    'status',
    'price',
    'paid',
    'manager',
    'createdAt',
  ],
  supplierOrders: allOrdersColumnKeys,
  supplierInformation: allOrdersColumnKeys,
  ordersReports: allOrdersColumnKeys,
};
export const availableColumnsByTab: Record<
  OrdersTab,
  OrdersColumnKey[]
> = {
  orders: allOrdersColumnKeys,
  kanban: allOrdersColumnKeys,
  sales: [...defaultVisibleColumns.sales, 'received'],
  supplierOrders: allOrdersColumnKeys,
  supplierInformation: allOrdersColumnKeys,
  ordersReports: allOrdersColumnKeys,
};
export const lockedColumnsByTab: Record<
  OrdersTab,
  OrdersColumnKey[]
> = {
  orders: ['orderNumber'],
  kanban: ['orderNumber'],
  sales: ['orderNumber'],
  supplierOrders: ['orderNumber'],
  supplierInformation: ['orderNumber'],
  ordersReports: ['orderNumber'],
};

export const repairStatuses: Array<{
  key: RepairStatus;
  labelKey: string;
}> = [
  { key: 'ready', labelKey: 'orders.status.repair.ready' },
  { key: 'issued', labelKey: 'orders.status.repair.issued' },
  { key: 'paid', labelKey: 'orders.status.repair.paid' },
  { key: 'new', labelKey: 'orders.status.repair.new' },
  {
    key: 'diagnostics',
    labelKey: 'orders.status.repair.diagnostics',
  },
  {
    key: 'pendingApproval',
    labelKey: 'orders.status.repair.pendingApproval',
  },
  { key: 'inRepair', labelKey: 'orders.status.repair.inRepair' },
  { key: 'refinement', labelKey: 'orders.status.repair.refinement' },
  {
    key: 'waitingParts',
    labelKey: 'orders.status.repair.waitingParts',
  },
  {
    key: 'clientApproved',
    labelKey: 'orders.status.repair.clientApproved',
  },
  {
    key: 'clientRejected',
    labelKey: 'orders.status.repair.clientRejected',
  },
  {
    key: 'issuedWithoutRepair',
    labelKey: 'orders.status.repair.issuedWithoutRepair',
  },
  {
    key: 'notPickedUp',
    labelKey: 'orders.status.repair.notPickedUp',
  },
  { key: 'away', labelKey: 'orders.status.repair.away' },
];
export const saleStatuses: Array<{
  key: SaleStatus;
  labelKey: string;
}> = [
  { key: 'new', labelKey: 'orders.status.sale.new' },
  { key: 'reserved', labelKey: 'orders.status.sale.reserved' },
  { key: 'paid', labelKey: 'orders.status.sale.paid' },
  { key: 'issued', labelKey: 'orders.status.sale.issued' },
  { key: 'returned', labelKey: 'orders.status.sale.returned' },
  { key: 'away', labelKey: 'orders.status.sale.away' },
];
export const finalRepairStatuses: RepairStatus[] = [
  'issued',
  'clientRejected',
  'issuedWithoutRepair',
  'notPickedUp',
];
/** Statuses that mean the device left / was refused — fill Issued / received-by. */
export const handoffRepairStatuses: RepairStatus[] = [
  'issued',
  'clientRejected',
  'issuedWithoutRepair',
];
/** Kanban: active pipeline columns (order matters). */
export const kanbanVisibleRepairStatuses: RepairStatus[] = [
  'new',
  'diagnostics',
  'pendingApproval',
  'clientApproved',
  'waitingParts',
  'inRepair',
  'refinement',
  'ready',
  'paid',
  'away',
];
/** Kanban: hidden completely (no column). */
export const kanbanHiddenRepairStatuses: RepairStatus[] = [
  'issued',
  'issuedWithoutRepair',
  'clientRejected',
  'notPickedUp',
];
/** @deprecated No collapsed columns on Kanban; kept empty for compatibility. */
export const kanbanCollapsedRepairStatuses: RepairStatus[] = [];
export const stockLockedRepairStatuses = new Set<RepairStatus>([
  'clientRejected',
  'issuedWithoutRepair',
]);
export const getStockLockedRepairStatusMessage = () =>
  i18n.t('orders.payment.stockLocked');
export const emptyOrdersFilters: OrdersFilters = {
  statuses: [],
  orderNumber: '',
  client: '',
  assigneeId: '',
  warehouse: '',
  repairType: 'all',
  saleType: 'all',
  paymentMethod: '',
  dateFrom: '',
  dateTo: '',
  product: '',
  service: '',
  favoritesOnly: false,
  masterIds: [],
  includeUnassignedMaster: false,
};

/** Kanban toolbar is master + dates + favorites only (columns are the status filter). */
export const toKanbanFilters = (
  filters: OrdersFilters,
): OrdersFilters => {
  const legacyAssigneeId = filters.assigneeId?.trim() ?? '';
  let masterIds = Array.isArray(filters.masterIds)
    ? [...filters.masterIds]
    : [];
  if (masterIds.length === 0 && legacyAssigneeId) {
    masterIds = [legacyAssigneeId];
  }

  return {
    ...emptyOrdersFilters,
    assigneeId: '',
    masterIds,
    includeUnassignedMaster: filters.includeUnassignedMaster === true,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    favoritesOnly: filters.favoritesOnly === true,
  };
};

export const readActiveOrderFilters = () => {
  try {
    const raw = JSON.parse(
      window.localStorage.getItem(activeOrdersFiltersStorageKey) ??
        '{}',
    ) as Partial<Record<OrdersTab, OrdersFilters>>;

    const normalizeOne = (
      value:
        | (OrdersFilters & {
            date?: string;
          })
        | undefined,
    ): OrdersFilters => {
      if (!value) return emptyOrdersFilters;
      const normalizedLegacyDate = value.date ?? '';
      const saleType =
        value.saleType === 'rapid' || value.saleType === 'regular'
          ? value.saleType
          : 'all';
      return {
        ...emptyOrdersFilters,
        ...value,
        dateFrom: value.dateFrom ?? normalizedLegacyDate,
        dateTo: value.dateTo ?? normalizedLegacyDate,
        favoritesOnly: value.favoritesOnly === true,
        saleType,
        statuses: Array.isArray(value.statuses) ? value.statuses : [],
        masterIds: Array.isArray(value.masterIds) ? value.masterIds : [],
        includeUnassignedMaster: value.includeUnassignedMaster === true,
      };
    };

    return {
      orders: normalizeOne(raw.orders),
      kanban: toKanbanFilters(normalizeOne(raw.kanban ?? raw.orders)),
      sales: normalizeOne(raw.sales),
      supplierOrders: normalizeOne(raw.supplierOrders),
      supplierInformation: normalizeOne(raw.supplierInformation),
      ordersReports: normalizeOne(raw.ordersReports),
    } as Record<OrdersTab, OrdersFilters>;
  } catch {
    return {
      orders: emptyOrdersFilters,
      kanban: emptyOrdersFilters,
      sales: emptyOrdersFilters,
      supplierOrders: emptyOrdersFilters,
      supplierInformation: emptyOrdersFilters,
      ordersReports: emptyOrdersFilters,
    } as Record<OrdersTab, OrdersFilters>;
  }
};

const timelineDetectionMarkers = [
  'changed status to "',
  'змінив статус на "',
  'updated order main information',
  'оновив основну інформацію замовлення',
  'created order with status "',
  'створив замовлення зі статусом "',
  'returned "',
  'returned sale to ',
];

export const normalizeOrderStatus = (
  status: string | null | undefined,
): OrderStatus => {
  const normalized = String(status ?? '')
    .trim()
    .toLowerCase();
  const aliasMap: Record<string, OrderStatus> = {
    issuedwithoutrepair: 'issuedWithoutRepair',
    issuedwithoutrepairing: 'issuedWithoutRepair',
    issued_without_repair: 'issuedWithoutRepair',
    issued_without_repairing: 'issuedWithoutRepair',
    'issued without repair': 'issuedWithoutRepair',
    'issued without repairing': 'issuedWithoutRepair',
    notpickedup: 'notPickedUp',
    not_picked_up: 'notPickedUp',
    'not picked up': 'notPickedUp',
  };
  const repairStatusMap: Record<string, RepairStatus> = {
    new: 'new',
    paid: 'paid',
    away: 'away',
    diagnostics: 'diagnostics',
    pendingapproval: 'pendingApproval',
    inrepair: 'inRepair',
    refinement: 'refinement',
    waitingparts: 'waitingParts',
    clientapproved: 'clientApproved',
    clientrejected: 'clientRejected',
    ready: 'ready',
    issued: 'issued',
    issuedwithoutrepair: 'issuedWithoutRepair',
    issuedwithoutrepairing: 'issuedWithoutRepair',
    notpickedup: 'notPickedUp',
  };
  const saleStatusMap: Record<string, SaleStatus> = {
    new: 'new',
    reserved: 'reserved',
    paid: 'paid',
    issued: 'issued',
    returned: 'returned',
    away: 'away',
  };
  const compact = normalized.replace(/[\s_-]+/g, '');

  return (
    aliasMap[normalized] ??
    aliasMap[compact] ??
    repairStatusMap[compact] ??
    saleStatusMap[compact] ??
    'new'
  );
};

export const getStatusOptionsForSale = (sale: Sale) =>
  isRepairOrder(sale) ? repairStatuses : saleStatuses;

export const getStatusLabel = (sale: Sale, status: OrderStatus) => {
  const option = getStatusOptionsForSale(sale).find(
    (option) => option.key === status,
  );
  return option ? i18n.t(option.labelKey) : status;
};

export const buildChangedStatusTimelineMessage = (
  author: string,
  sale: Sale,
  status: OrderStatus,
) =>
  i18n.t('orders.timeline.changedStatus', {
    author,
    status: getStatusLabel(sale, status),
  });

export const buildAddedItemTimelineMessage = (
  author: string,
  kind: string,
  name: string,
) => i18n.t('orders.timeline.addedItem', { author, kind, name });

export const buildRemovedProductTimelineMessage = (
  author: string,
  name: string,
) => i18n.t('orders.timeline.removedProduct', { author, name });

export const buildRemovedServiceTimelineMessage = (
  author: string,
  name: string,
) => i18n.t('orders.timeline.removedService', { author, name });

export const buildBoundSerialsTimelineMessage = (
  author: string,
  name: string,
) => i18n.t('orders.timeline.boundSerials', { author, name });

export const buildUpdatedMainInfoTimelineMessage = (author: string) =>
  i18n.t('orders.timeline.updatedMainInfo', { author });

export const buildUpdatedUserNoteTimelineMessage = (author: string) =>
  i18n.t('orders.timeline.updatedUserNote', { author });

/** Order history line for a kit edit, e.g. `Олена оновив комплект: ЗП → ЗП, сумка.` */
export type SaleKitChange = {
  type: 'add' | 'remove';
  items: readonly string[];
};

/** One order-history line per kit add / remove in the order card. */
export const buildKitChangeTimelineMessage = (
  author: string,
  change: SaleKitChange,
) =>
  i18n.t(
    change.type === 'add'
      ? 'orders.timeline.addedKitItems'
      : 'orders.timeline.removedKitItems',
    {
      author,
      items: formatSaleKit(change.items),
      interpolation: { escapeValue: false },
    },
  );

export const readSavedOrderFilters = () => {
  try {
    const raw = JSON.parse(
      window.localStorage.getItem(savedOrdersFiltersStorageKey) ??
        '[]',
    ) as SavedOrdersFilter[];
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item) =>
        Boolean(item?.id) &&
        Boolean(item?.employeeId) &&
        Boolean(item?.name) &&
        (item?.tab === 'orders' ||
          item?.tab === 'sales' ||
          item?.tab === 'supplierOrders' ||
          item?.tab === 'supplierInformation') &&
        item?.filters,
    );
  } catch {
    return [];
  }
};

export const createOrderLineItem = (
  sale: Sale,
  kind: OrderLineItemKind,
): OrderLineItem => ({
  id: `${sale.id}-${kind}-default`,
  kind,
  productId: kind === 'product' ? getSaleProductId(sale) : undefined,
  serviceId: undefined,
  name:
    kind === 'product'
      ? getSaleProductName(sale, i18n.t('orders.fallbacks.product'))
      : i18n.t('orders.fallbacks.repair'),
  price: sale.salePrice,
  quantity: sale.quantity,
  warrantyPeriod: kind === 'service' ? 1 : 0,
});

export const getWarrantyOptions = () => [
  { labelKey: 'orders.warranty.none', value: 0 },
  { labelKey: 'orders.warranty.day30', value: 1 },
  { labelKey: 'orders.warranty.month3', value: 3 },
  { labelKey: 'orders.warranty.month6', value: 6 },
  { labelKey: 'orders.warranty.year1', value: 12 },
  { labelKey: 'orders.warranty.year2', value: 24 },
  { labelKey: 'orders.warranty.year3', value: 36 },
];

export const getDefaultLineItems = (sale: Sale) =>
  isRepairOrder(sale) ? [] : [createOrderLineItem(sale, 'product')];

export const getDiscount = (sale: Sale) =>
  ({
    mode: sale.discount?.mode === 'amount' ? 'amount' : 'percent',
    value:
      Number.isFinite(sale.discount?.value) &&
      (sale.discount?.value ?? 0) > 0
        ? Number(sale.discount?.value)
        : 0,
  }) as const;

export const getDiscountAmount = (sale: Sale, total: number) => {
  const discount = getDiscount(sale);
  if (discount.value <= 0 || total <= 0) return 0;
  if (discount.mode === 'percent') {
    return Math.min(
      Math.round(((total * discount.value) / 100) * 100) / 100,
      total,
    );
  }
  return Math.min(Math.round(discount.value * 100) / 100, total);
};

export const getOrderBaseTotal = (
  sale: Sale,
  lineItems: OrderLineItem[] = Array.isArray(sale.lineItems)
    ? sale.lineItems
    : getDefaultLineItems(sale),
) =>
  lineItems.length > 0
    ? lineItems.reduce(
        (total, item) => total + item.price * item.quantity,
        0,
      )
    : Array.isArray(sale.lineItems)
      ? 0
      : sale.salePrice;

export const getOrderTotal = (
  sale: Sale,
  lineItems: OrderLineItem[] = Array.isArray(sale.lineItems)
    ? sale.lineItems
    : getDefaultLineItems(sale),
) =>
  (() => {
    const baseTotal = getOrderBaseTotal(sale, lineItems);
    const discountAmount = getDiscountAmount(sale, baseTotal);
    return Math.max(
      Math.round((baseTotal - discountAmount) * 100) / 100,
      0,
    );
  })();

export const getLineItemsTotal = (lineItems: OrderLineItem[]) =>
  lineItems.reduce(
    (total, item) => total + item.price * item.quantity,
    0,
  );
export const getLineItemsQuantity = (lineItems: OrderLineItem[]) =>
  lineItems.reduce((total, item) => total + item.quantity, 0);
export const getLineItemRefundableAmount = (
  sale: Sale,
  lineItem: OrderLineItem,
  lineItems: OrderLineItem[] = Array.isArray(sale.lineItems)
    ? sale.lineItems
    : getDefaultLineItems(sale),
) => {
  const baseTotal = getOrderBaseTotal(sale, lineItems);
  const itemTotal =
    Math.round(lineItem.price * lineItem.quantity * 100) / 100;
  if (baseTotal <= 0 || itemTotal <= 0) return 0;
  const orderTotal = getOrderTotal(sale, lineItems);
  const ratio = itemTotal / baseTotal;
  const discountedItemTotal =
    Math.round(orderTotal * ratio * 100) / 100;
  return Math.max(Math.min(discountedItemTotal, itemTotal), 0);
};
export const getSerialSelectionMaxRefund = (
  sale: Sale,
  lineItem: OrderLineItem,
  lineItems: OrderLineItem[],
  selectedCount: number,
  paidAmount: number,
) => {
  if (selectedCount <= 0 || lineItem.quantity <= 0) return 0;
  const lineRefundable = getLineItemRefundableAmount(
    sale,
    lineItem,
    lineItems,
  );
  const share =
    selectedCount === lineItem.quantity
      ? lineRefundable
      : (lineRefundable * selectedCount) / lineItem.quantity;
  return Math.round(Math.max(0, Math.min(share, paidAmount)) * 100) / 100;
};
export const normalizeProductLookupValue = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, ' ');

export const isProductAvailableForOrder = (product: Product) =>
  product.isActive && product.isInStock && product.freeQuantity > 0;

export const isRepairDevicePlaceholderLineItem = (
  sale: Sale,
  item: OrderLineItem,
) => {
  if (!isRepairOrder(sale)) return false;
  if (item.kind !== 'product') return false;
  if ((item.productId ?? '').trim()) return false;
  if ((item.serialNumbers ?? []).length > 0) return false;

  const normalizedItemName = normalizeProductLookupValue(item.name);
  const normalizedDeviceName = normalizeProductLookupValue(
    getPrimaryDeviceName(sale),
  );
  if (!normalizedItemName || !normalizedDeviceName) return false;
  if (normalizedItemName !== normalizedDeviceName) return false;

  const hasLegacyPrice =
    Math.abs((item.price ?? 0) - sale.salePrice) < 0.01;
  const hasLegacyQuantity =
    Number(item.quantity ?? 0) === Number(sale.quantity ?? 0);

  return hasLegacyPrice && hasLegacyQuantity;
};

const hasBoundWarehouseSerial = (item: OrderLineItem) =>
  (item.serialNumbers ?? []).some(
    (serial) => String(serial ?? '').trim().length > 0,
  );

export const getProductLinesMissingWarehouseSerials = (
  sale: Sale,
  lineItems: OrderLineItem[],
): OrderLineItem[] =>
  lineItems.filter(
    (item) =>
      item.kind === 'product' &&
      Number(item.quantity ?? 0) > 0 &&
      !isRepairDevicePlaceholderLineItem(sale, item) &&
      !hasBoundWarehouseSerial(item),
  );

export const hasShippedStockProducts = (
  sale: Sale,
  lineItems: OrderLineItem[] = Array.isArray(sale.lineItems)
    ? sale.lineItems
    : getDefaultLineItems(sale),
) =>
  isRepairOrder(sale) &&
  lineItems
    .filter((item) => !isRepairDevicePlaceholderLineItem(sale, item))
    .some(
      (item) =>
        item.kind === 'product' &&
        (item.serialNumbers ?? []).some((serial) => serial.trim()),
    );

export const isRepairStatusChangeLockedByStock = (
  sale: Sale,
  nextStatus: OrderStatus,
  lineItems?: OrderLineItem[],
) =>
  isRepairOrder(sale) &&
  normalizeOrderStatus(sale.status) !== nextStatus &&
  stockLockedRepairStatuses.has(nextStatus as RepairStatus) &&
  hasShippedStockProducts(sale, lineItems);

export const getRemainingPayment = (
  sale: Sale,
  paidAmount: number,
  lineItems: OrderLineItem[] = sale.lineItems?.length
    ? sale.lineItems
    : getDefaultLineItems(sale),
) => Math.max(getOrderTotal(sale, lineItems) - paidAmount, 0);

export const isIssueWithoutPaymentBlockedForSale = (
  sale: Sale,
  paymentTargetStatus: PaymentTargetStatus,
  lineItems: OrderLineItem[],
  currentPaymentRemaining: number,
) => {
  const hasProductLineItems = lineItems.some(
    (item) => item.kind === 'product' && item.quantity > 0,
  );
  return (
    isRepairStatusChangeLockedByStock(
      sale,
      paymentTargetStatus,
      lineItems,
    ) ||
    (!isRepairOrder(sale) &&
      paymentTargetStatus === 'issued' &&
      currentPaymentRemaining > 0) ||
    (isRepairOrder(sale) &&
      paymentTargetStatus !== 'paid' &&
      hasProductLineItems &&
      currentPaymentRemaining > 0)
  );
};

export const getLatestDepositPaymentMethod = (
  sale: Sale,
): PaymentMethod | null => {
  const deposits = (sale.paymentHistory ?? []).filter(
    (item) => item.type === 'deposit',
  );
  if (deposits.length === 0) return null;
  if (deposits.length === 1) {
    return deposits[0].paymentMethod === 'non-cash'
      ? 'non-cash'
      : 'cash';
  }
  const sorted = [...deposits].sort((a, b) => {
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return timeB - timeA;
  });
  return sorted[0].paymentMethod === 'non-cash' ? 'non-cash' : 'cash';
};

export const hasNonCashPayment = (sale: Sale) =>
  (sale.paidAmount ?? 0) > 0 &&
  getLatestDepositPaymentMethod(sale) === 'non-cash';

export const isClosingStatus = (sale: Sale, status: OrderStatus) =>
  isRepairOrder(sale)
    ? status === 'issued' || status === 'issuedWithoutRepair'
    : status === 'paid';

export const shouldCaptureReceivedBy = (
  sale: Sale,
  status: OrderStatus,
) =>
  isRepairOrder(sale)
    ? handoffRepairStatuses.includes(status as RepairStatus)
    : status === 'reserved' ||
      status === 'paid' ||
      status === 'returned';

export const getRepairCompletionDate = (sale: Sale) => {
  if (!isRepairOrder(sale)) return sale.saleDate;

  const timeline = sale.timeline ?? [];
  if (timeline.length === 0) return sale.saleDate;

  const completionLabels = new Set(
    handoffRepairStatuses.map((status) =>
      getStatusLabel(sale, status).toLowerCase(),
    ),
  );
  const completionEntry = timeline.find((entry) => {
    const text = entry.message.toLowerCase();
    if (
      !text.includes('changed status to') &&
      !text.includes('змінив статус на')
    ) {
      return false;
    }
    return Array.from(completionLabels).some((label) =>
      text.includes(`"${label}"`),
    );
  });

  return completionEntry?.createdAt ?? sale.saleDate;
};

export const isSalePaymentStatus = (status: OrderStatus) =>
  status === 'paid';

export const shouldOpenPaymentModalForStatusChange = (
  nextStatus: OrderStatus,
  remainingPayment: number,
) =>
  remainingPayment > 0 &&
  (nextStatus === 'issued' || nextStatus === 'paid');
export const canRefundFromStatus = (
  sale: Sale,
  status: OrderStatus,
) =>
  isRepairOrder(sale)
    ? status !== 'issued' &&
      status !== 'clientRejected' &&
      status !== 'issuedWithoutRepair'
    : true;
export const getSalePaidAmount = (sale: Sale) => {
  const history = sale.paymentHistory ?? [];
  if (history.length > 0) {
    const historyPaidAmount = history.reduce((total, entry) => {
      const amount = Number(entry.amount);
      if (!Number.isFinite(amount)) return total;
      return entry.type === 'refund'
        ? total - amount
        : total + amount;
    }, 0);
    return Math.max(Math.round(historyPaidAmount * 100) / 100, 0);
  }
  return sale.paidAmount ?? 0;
};
export const hasSaleReturnObligations = (
  sale: Sale,
  lineItems: OrderLineItem[] = Array.isArray(sale.lineItems)
    ? sale.lineItems
    : getDefaultLineItems(sale),
) =>
  !isRepairOrder(sale) &&
  (lineItems.some((item) => item.kind === 'product') ||
    getSalePaidAmount(sale) > 0);
export const saleEditableStatuses = new Set<OrderStatus>([
  'new',
  'reserved',
  'paid',
  'away',
]);

export const repairEditableStatuses = new Set<RepairStatus>([
  'new',
  'paid',
  'away',
  'diagnostics',
  'pendingApproval',
  'inRepair',
  'refinement',
  'waitingParts',
  'clientApproved',
  'ready',
]);

export const ORDER_STATUS_MENU_WIDTH = 230;
export const ORDER_EXTRA_LINES_MENU_WIDTH = 360;
export const ORDER_STATUS_MENU_MAX_HEIGHT = 260;
export const ORDER_STATUS_MENU_GAP = 4;
export const ORDER_STATUS_MENU_VIEWPORT_PADDING = 8;
export const ORDER_STATUS_MENU_MIN_HEIGHT = 120;
export const EMPTY_LINE_ITEM_SERIAL = '—';

export type OrderStatusMenuPosition = {
  top?: number;
  left: number;
  maxHeight: number;
  placement: 'below' | 'above';
  /** Distance from the viewport bottom; used when placement is `above`. */
  bottom?: number;
};

export const computeAnchoredMenuPosition = (
  anchorRect: Pick<DOMRect, 'top' | 'bottom' | 'left' | 'width'>,
  viewport: { width: number; height: number } = {
    width: window.innerWidth,
    height: window.innerHeight,
  },
  menuWidth = ORDER_STATUS_MENU_WIDTH,
): OrderStatusMenuPosition => {
  const menuMaxHeight = ORDER_STATUS_MENU_MAX_HEIGHT;
  const gap = ORDER_STATUS_MENU_GAP;
  const pad = ORDER_STATUS_MENU_VIEWPORT_PADDING;

  const spaceBelow = viewport.height - anchorRect.bottom - gap - pad;
  const spaceAbove = anchorRect.top - gap - pad;
  const openBelow = spaceBelow >= spaceAbove;
  const availableSpace = openBelow ? spaceBelow : spaceAbove;
  const maxHeight = Math.max(
    ORDER_STATUS_MENU_MIN_HEIGHT,
    Math.min(menuMaxHeight, availableSpace),
  );

  let top = openBelow
    ? anchorRect.bottom + gap
    : anchorRect.top - gap - maxHeight;
  top = Math.max(
    pad,
    Math.min(top, viewport.height - pad - maxHeight),
  );

  let left = anchorRect.left;
  left = Math.max(
    pad,
    Math.min(left, viewport.width - menuWidth - pad),
  );

  return {
    top,
    left,
    maxHeight,
    placement: openBelow ? 'below' : 'above',
  };
};

export const computeOrderStatusMenuPosition = (
  anchorRect: Pick<DOMRect, 'top' | 'bottom' | 'left' | 'width'>,
  viewport: { width: number; height: number } = {
    width: window.innerWidth,
    height: window.innerHeight,
  },
): OrderStatusMenuPosition =>
  computeAnchoredMenuPosition(
    anchorRect,
    viewport,
    ORDER_STATUS_MENU_WIDTH,
  );

export const computeOrderExtraLinesMenuPosition = (
  anchorRect: Pick<DOMRect, 'top' | 'bottom' | 'left' | 'width'>,
  viewport: { width: number; height: number } = {
    width: window.innerWidth,
    height: window.innerHeight,
  },
): OrderStatusMenuPosition => {
  const position = computeAnchoredMenuPosition(
    anchorRect,
    viewport,
    ORDER_EXTRA_LINES_MENU_WIDTH,
  );
  if (position.placement !== 'above') return position;

  return {
    ...position,
    top: undefined,
    // Grow the short item list upward from the trigger instead of
    // reserving ORDER_STATUS_MENU_MAX_HEIGHT (260px) of empty space.
    bottom: viewport.height - anchorRect.top + ORDER_STATUS_MENU_GAP,
  };
};

export const isOrderEditableStatus = (
  sale: Sale,
  status: OrderStatus,
) =>
  isRepairOrder(sale)
    ? repairEditableStatuses.has(status as RepairStatus)
    : saleEditableStatuses.has(status);

/**
 * Paid sales stay editable, but cannot keep `paid` with unpaid products.
 * Returns `new` so workspace patches reopen the sale (mirrors backend
 * `resolveEditableSaleStatus`); otherwise undefined (leave status unchanged).
 */
export const getReopenedSaleStatusForLineItems = (
  sale: Sale,
  nextLineItems: OrderLineItem[],
  paidAmount: number = getSalePaidAmount(sale),
  discount: Sale['discount'] = getDiscount(sale),
): OrderStatus | undefined => {
  if (isRepairOrder(sale)) return undefined;
  const status = normalizeOrderStatus(sale.status);
  if (status !== 'paid') return undefined;
  if (!nextLineItems.some((item) => item.kind === 'product'))
    return undefined;

  const total = getOrderTotal(
    {
      ...sale,
      discount: discount ?? { mode: 'percent', value: 0 },
    },
    nextLineItems,
  );
  if (paidAmount < total) {
    return 'new';
  }
  return undefined;
};

export const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

export const renderLineItemsTable = (
  items: OrderLineItem[],
) => {
  if (items.length === 0) {
    return '';
  }

  const rows = groupPrintProductLineItems(items)
    .map(
      (group) => `
        <tr>
          <td>${escapeHtml(group.name)}</td>
          <td>${escapeHtml(String(group.totalQuantity))}</td>
          <td>${escapeHtml(formatCurrency(group.price))}</td>
          <td>${escapeHtml(formatCurrency(group.price * group.totalQuantity))}</td>
        </tr>
      `,
    )
    .join('');

  return `
    <table class="print-line-table">
      <thead>
        <tr>
          <th>${printT('orders.print.table.name')}</th>
          <th>${printT('orders.print.table.quantityShort')}</th>
          <th>${printT('orders.print.table.price')}</th>
          <th>${printT('orders.print.table.sum')}</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
};

export const formatInvoiceAmount = formatPrintAmount;

export { formatAmountInWords, numberToUkrainianWords, pluralizeUk } from '../../../../../shared/lib/printFormatting';

export const renderInvoiceItemsTable = (sale: Sale) => {
  const sourceItems = (sale.lineItems ?? []).filter((item) => item.quantity > 0);
  if (sourceItems.length === 0) return '';
  const items = groupPrintProductLineItems(sourceItems).map(
    (group, index) => {
      const amount = group.price * group.totalQuantity;
      const kind = group.items[0]?.kind;
      return `
        <tr>
          <td>${index + 1}.</td>
          <td>
            <strong>${escapeHtml(group.name)}</strong>
            <span class="invoice-item-description">${escapeHtml(
              group.serialNumbers.length
                ? printT('orders.print.invoice.serialNumber', {
                    serials: group.serialNumbers.join(', '),
                  })
                : kind === 'service'
                  ? printT('orders.print.invoice.itemTypeService')
                  : printT('orders.print.invoice.itemTypeProduct'),
            )}</span>
          </td>
          <td>${formatInvoiceAmount(group.totalQuantity)}</td>
          <td>${formatInvoiceAmount(group.price)}</td>
          <td>0%</td>
          <td>${formatInvoiceAmount(amount)}</td>
          <td>${formatInvoiceAmount(amount)}</td>
        </tr>
      `;
    },
  );

  if (items.length === 0) {
    items.push(`
      <tr>
        <td>1.</td>
        <td><strong>${escapeHtml(getPrimaryDeviceName(sale))}</strong></td>
        <td>${formatInvoiceAmount(1)}</td>
        <td>${formatInvoiceAmount(sale.salePrice)}</td>
        <td>0%</td>
        <td>${formatInvoiceAmount(sale.salePrice)}</td>
        <td>${formatInvoiceAmount(sale.salePrice)}</td>
      </tr>
    `);
  }

  return `
    <table class="invoice-items-table">
      <thead>
        <tr>
          <th style="width: 34px;">${printT('orders.print.table.number')}</th>
          <th>${printT('orders.print.table.name')}</th>
          <th style="width: 74px;">${printT('orders.print.table.quantity')}</th>
          <th style="width: 72px;">${printT('orders.print.table.priceWithoutVat')}</th>
          <th style="width: 64px;">${printT('orders.print.table.vatRate')}</th>
          <th style="width: 82px;">${printT('orders.print.table.sumWithoutVat')}</th>
          <th style="width: 82px;">${printT('orders.print.table.sumWithVat')}</th>
        </tr>
      </thead>
      <tbody>${items.join('')}</tbody>
    </table>
  `;
};

const getLabelProductData = (
  lineItems: OrderLineItem[],
  orderNumber: string,
) => {
  const productItem =
    lineItems.find(
      (item) =>
        item.kind === 'product' &&
        (item.serialNumbers ?? []).some((serial) => serial.trim()),
    ) ?? lineItems.find((item) => item.kind === 'product');
  const serialNumber =
    productItem?.serialNumbers
      ?.find((serial) => serial.trim())
      ?.trim() ?? '';

  return {
    labelCode: serialNumber || orderNumber,
    labelTitle: productItem?.name ?? '',
    labelContact: '',
  };
};

export const resolvePrintServiceCenter = (
  lineItems: OrderLineItem[],
  settings?: WarehouseSettings,
  products: Product[] = [],
) => {
  if (!settings) return undefined;
  const productItems = lineItems.filter((item) => item.kind === 'product');
  const relatedProducts = products.filter((product) => productItems.some((item) =>
    item.productId === product.id || (product.serialNumber && item.serialNumbers?.includes(product.serialNumber)),
  ));
  const warehouseIds = new Set(relatedProducts.map((product) => product.warehouseId).filter(Boolean));
  const centerIds = new Set(settings.warehouses
    .filter((warehouse) => warehouseIds.has(warehouse.id))
    .map((warehouse) => warehouse.serviceCenterId).filter(Boolean));
  if (centerIds.size === 1) return settings.serviceCenters.find((center) => centerIds.has(center.id));
  if (centerIds.size === 0 && settings.serviceCenters.length === 1) return settings.serviceCenters[0];
  return undefined;
};

export const getPrintTemplateData = (
  sale: Sale,
  lineItems: OrderLineItem[],
  paidAmount: number,
  orderNumber: string,
  companySettings: PrintCompanySettings,
): PrintTemplateData => {
  const total = getOrderTotal(sale, lineItems);
  const totalAmount = Math.round(total * 100) / 100;
  const includedVat = getIncludedVatAmounts(totalAmount);
  const productItems = lineItems.filter(
    (item) => item.kind === 'product',
  );
  const serviceItems = lineItems.filter(
    (item) => item.kind === 'service',
  );
  const createdAt = formatDateTime(sale.createdAt);
  const isRepair = isRepairOrder(sale);
  const isRepairLabel =
    isRepair || orderNumber.trim().toLowerCase().startsWith('r');
  const repairLabelData = {
    labelCode: orderNumber,
    labelTitle: getSaleProductName(sale),
    labelContact: formatPhoneForPrint(sale.client.phone),
  };
  const saleLabelData = getLabelProductData(lineItems, orderNumber);
  const labelData = isRepairLabel ? repairLabelData : saleLabelData;
  const serviceCenter = resolvePrintServiceCenter(lineItems, companySettings.warehouseSettings, companySettings.products);
  const statusOption = getStatusOptionsForSale(sale).find((option) => option.key === normalizeOrderStatus(sale.status));
  return {
    id: sale.id,
    orderNumber,
    repair_order_reference: isRepair ? `Ремонтне замовлення №${orderNumber}` : '',
    service_center_phone: formatPhoneForPrint(serviceCenter?.phone ?? ''),
    date: createdAt.split(',')[0] ?? createdAt,
    status: statusOption ? printT(statusOption.labelKey) : sale.status,
    clientName: getSaleClientDisplayName(sale, printT),
    clientPhone: sale.isRapidSale ? '' : formatPhoneForPrint(sale.client.phone),
    deviceName: isRepair ? getSaleProductName(sale) : '',
    serialNumber: isRepair ? getSaleProductSerialNumber(sale) : '',
    kit: isRepair ? formatSaleKit(getSaleKit(sale)) : '',
    kitLabel: isRepair ? formatSaleKitLabel(getSaleKit(sale)) : '',
    orderNumberShort: formatOrderNumberShort(orderNumber),
    acceptedDate: formatPrintAcceptedDate(sale.createdAt),
    acceptedTime: formatPrintAcceptedTime(sale.createdAt),
    article: isRepair ? getSaleProductArticle(sale) : '',
    defect: sale.note || '-',
    comment: sale.note || '-',
    total: formatCurrency(total),
    paid: formatCurrency(paidAmount),
    toPay: formatCurrency(
      getRemainingPayment(sale, paidAmount, lineItems),
    ),
    currency: printT('orders.print.currency.short'),
    discount:
      getDiscount(sale).value > 0
        ? `${getDiscount(sale).value}${getDiscount(sale).mode === 'percent' ? '%' : ' грн'}`
        : '0 грн',
    note: sale.note || '-',
    managerName: sale.manager?.name ?? '-',
    masterName: sale.master?.name ?? '-',
    company:
      companySettings.serviceName || companySettings.company || '-',
    company_address: companySettings.companyAddress || '-',
    company_id: companySettings.companyId || '-',
    company_iban: companySettings.companyIban || '-',
    company_email: companySettings.companyEmail || '',
    company_site: companySettings.companySite || '',
    customer_reg_id: sale.client.registrationId || '',
    customer_address: sale.client.address || '',
    customer_iban: sale.client.iban || '',
    due_date: createdAt.split(',')[0] ?? createdAt,
    warehouse: printT('orders.columns.serviceCenter'),
    warehouse_address: '-',
    warehouse_phone: '-',
    net_amount: `${formatInvoiceAmount(totalAmount)} ${printT('orders.print.currency.short')}`,
    vat_amount: printT('orders.print.currency.zeroVat'),
    vat_included_net_amount: `${formatInvoiceAmount(includedVat.net)} ${printT('orders.print.currency.short')}`,
    vat_included_vat_amount: `${formatInvoiceAmount(includedVat.vat)} ${printT('orders.print.currency.short')}`,
    total_amount: `${formatInvoiceAmount(totalAmount)} ${printT('orders.print.currency.short')}`,
    total_written: formatAmountInWords(totalAmount),
    seller_occupation: printT('orders.print.invoice.director'),
    seller_name: sale.manager?.name ?? '-',
    note_label: printT('orders.print.invoice.noteLabel'),
    products_table: renderLineItemsTable(productItems),
    services_table: renderLineItemsTable(serviceItems),
    invoice_items_table: renderInvoiceItemsTable({
      ...sale,
      lineItems,
    }),
    barcode: labelData.labelCode,
    labelCode: labelData.labelCode,
    labelTitle: labelData.labelTitle,
    labelContact: labelData.labelContact,
    createdAt,
  };
};

export const buildOrderNumber = (sale: Sale) =>
  sale.recordNumber ?? i18n.t('orders.fallbacks.recordNumber');

export const formatReadyDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  const language = i18n.resolvedLanguage || i18n.language || 'uk';
  const locale = language.toLowerCase().startsWith('en')
    ? 'en-GB'
    : 'uk-UA';
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
};

export const getWarehouseLabel = (sale: Sale) => {
  void sale;
  return i18n.t('orders.columns.serviceCenter');
};

export type WarehouseSerialPrintItem = {
  name: string;
  article?: string;
  serialNumber: string;
};

/**
 * Result of a warehouse label print request. `settings-loading`: the saved
 * print forms are not loaded yet, nothing is printed (no built-in fallback).
 */
export type WarehouseLabelPrintResult = 'printed' | 'empty' | 'settings-loading';

/** `null` print forms mean the settings are not loaded yet. */
export const printWarehouseSerialLabels = async (
  items: WarehouseSerialPrintItem[],
  printForms: PrintForm[] | null,
  title: string,
): Promise<WarehouseLabelPrintResult> => {
  if (printForms === null) return 'settings-loading';
  const printableItems = items.filter((item) =>
    item.serialNumber.trim(),
  );
  if (printableItems.length === 0) return 'empty';

  const barcodeForm = getWarehouseBarcodePrintForm(printForms);
  const pageSize = barcodeForm.pageSize ?? 'label';
  const labelSize = normalizeLabelSize(barcodeForm.labelSize);
  const orientation = barcodeForm.orientation ?? 'landscape';
  const body = printableItems
    .map((item) =>
      buildOrderPrintBody(
        [barcodeForm],
        getWarehouseLabelTemplateData(item),
        1,
        pageSize,
        labelSize,
        orientation,
      ),
    )
    .join('');

  await openOrderPrintWindow({
    title,
    body,
    pageSize,
    labelSize,
    orientation,
    orderNumber: printableItems[0]?.serialNumber ?? '',
    shouldPrint: true,
    autoClose: true,
    batchLabels: printableItems.length > 1,
  });
  return 'printed';
};

export type SerialPrintItem = WarehouseSerialPrintItem;

export const printSerialNumbers = (
  items: SerialPrintItem[],
  printForms: PrintForm[] | null,
  title = printT('warehouse.print.serialNumbersTitle'),
) => printWarehouseSerialLabels(items, printForms, title);

export const renderOrderPrintCodes = async (
  root: HTMLElement | Document,
  fallbackValue: string,
) => {
  root
    .querySelectorAll<SVGSVGElement>('svg[data-barcode-value]')
    .forEach((node) => {
      if (
        node.ownerDocument.defaultView?.navigator.userAgent.includes(
          'jsdom',
        )
      ) {
        return;
      }
      const value = node.dataset.barcodeValue || fallbackValue;
      const isLabelBarcode = Boolean(node.closest('.print-label'));
      try {
        JsBarcode(node, value, {
          format: 'CODE128',
          displayValue: !isLabelBarcode,
          fontSize: isLabelBarcode ? 18 : 12,
          textMargin: isLabelBarcode ? 1 : 2,
          height: isLabelBarcode ? 52 : 44,
          margin: 0,
        });
        // Slim label barcodes are stretched to a fixed ~5 mm box.
        if (node.closest('.print-code-row-slim')) {
          node.setAttribute('preserveAspectRatio', 'none');
        }
      } catch {
        node.replaceWith(node.ownerDocument.createTextNode(value));
      }
    });
  fitPrintLabelLayout(root);
};

export const buildOrderPrintBody = (
  forms: PrintForm[],
  templateData: PrintTemplateData,
  copies: number,
  pageSize: PrintForm['pageSize'],
  activeLabelSize: NonNullable<PrintForm['labelSize']>,
  orientation: PrintForm['orientation'],
) =>
  Array.from({ length: Math.max(1, copies) })
    .flatMap(() => forms)
    .map((form) => {
      const isLabel =
        pageSize === 'label' || form.pageSize === 'label';
      const labelSize = getOrientedLabelSize(
        pageSize === 'label'
          ? activeLabelSize
          : normalizeLabelSize(form.labelSize),
        pageSize === 'label' ? orientation : form.orientation,
      );
      const contentMargins = normalizeContentMargins(
        form.contentMargins,
        form.pageSize ?? pageSize,
      );
      const marginVars = getPrintContentMarginVars(contentMargins);
      const labelStyle = isLabel
        ? ` style="--label-width: ${labelSize.widthMm}mm; --label-height: ${labelSize.heightMm}mm; ${marginVars};"`
        : ` style="${marginVars};"`;

      return `
        <section class="print-form ${isLabel ? 'print-form-label' : ''}"${labelStyle}>
          ${renderSettingsPrintTemplate(form.content, getPrintFormTemplateData(form, templateData), form.contentFormat)}
        </section>
      `;
    })
    .join('');

export const buildOrderPrintHtml = ({
  title,
  body,
  pageSize,
  labelSize,
  orientation,
  screenPreview = false,
  batchLabels = false,
}: {
  title: string;
  body: string;
  pageSize: PrintForm['pageSize'];
  labelSize: NonNullable<PrintForm['labelSize']>;
  orientation: PrintForm['orientation'];
  screenPreview?: boolean;
  batchLabels?: boolean;
}) => {
  const orientedLabelSize = getOrientedLabelSize(
    labelSize,
    orientation,
  );
  const isLabel = pageSize === 'label';
  const pageRule = isLabel
    ? `@page { size: ${orientedLabelSize.widthMm}mm ${orientedLabelSize.heightMm}mm; margin: 0; }`
    : `@page { size: A4 ${orientation}; margin: 12mm; }`;
  const labelStyle = isLabel
    ? ` style="--label-width: ${orientedLabelSize.widthMm}mm; --label-height: ${orientedLabelSize.heightMm}mm;"`
    : '';
  const htmlClasses = [
    isLabel ? 'print-html-label' : '',
    isLabel && batchLabels ? 'print-html-label-batch' : '',
    screenPreview ? 'print-screen-preview' : '',
  ].filter(Boolean);
  const bodyClasses = [
    isLabel ? 'print-body-label' : '',
    isLabel && batchLabels ? 'print-body-label-batch' : '',
    screenPreview ? 'print-screen-preview' : '',
  ].filter(Boolean);
  const htmlClass = htmlClasses.length
    ? ` class="${htmlClasses.join(' ')}"`
    : '';
  const bodyClass = bodyClasses.length
    ? ` class="${bodyClasses.join(' ')}"`
    : '';

  return `
    <!doctype html>
    <html lang="uk"${htmlClass}${labelStyle}>
      <head>
        <title>${title}</title>
        <style>
          ${pageRule}
          ${printDocumentStyles}
          ${isLabel ? printLabelDocumentStyles : ''}
        </style>
      </head>
      <body${bodyClass}${labelStyle}>${body}</body>
    </html>
  `;
};

export const openOrderPrintWindow = async ({
  title,
  body,
  pageSize,
  labelSize,
  orientation,
  orderNumber,
  shouldPrint,
  autoClose,
  batchLabels = false,
}: {
  title: string;
  body: string;
  pageSize: PrintForm['pageSize'];
  labelSize: NonNullable<PrintForm['labelSize']>;
  orientation: PrintForm['orientation'];
  orderNumber: string;
  shouldPrint: boolean;
  autoClose: boolean;
  batchLabels?: boolean;
}) => {
  const printWindow = window.open(
    '',
    '_blank',
    'width=980,height=760',
  );
  if (!printWindow) return;

  printWindow.document.write(
    buildOrderPrintHtml({
      title,
      body: sanitizePrintHtml(body),
      pageSize,
      labelSize,
      orientation,
      screenPreview: !shouldPrint,
      batchLabels,
    }),
  );
  printWindow.document.close();
  await renderOrderPrintCodes(printWindow.document, orderNumber);
  printWindow.focus();
  if (shouldPrint) {
    if (autoClose) {
      printWindow.addEventListener(
        'afterprint',
        () => printWindow.close(),
        {
          once: true,
        },
      );
    }
    const triggerPrint = () => printWindow.print();
    if (pageSize === 'label') {
      // wait a frame (or two) to ensure layout and JsBarcode SVG are ready for label physical size
      requestAnimationFrame(() =>
        requestAnimationFrame(triggerPrint),
      );
    } else {
      triggerPrint();
    }
  }
};

export const getIsoDatePart = (value: string) => value.slice(0, 10);
export const isIsoDateWithinRange = (
  isoDate: string,
  dateFrom: string,
  dateTo: string,
) => {
  if (!dateFrom && !dateTo) return true;
  if (dateFrom && isoDate < dateFrom) return false;
  if (dateTo && isoDate > dateTo) return false;
  return true;
};

export const formatPhoneNumber = (value: string) => {
  const groups = getPhoneNumberGroups(value);

  return groups.length > 0
    ? groups.join(' ')
    : value.replace(/^\+?38\s*/, '');
};

export const getPhoneNumberGroups = (value: string) => {
  const digits = value.replace(/\D/g, '');
  const localDigits = digits.startsWith('38')
    ? digits.slice(2)
    : digits;
  const tenDigitMatch = localDigits.match(
    /^(\d{3})(\d{3})(\d{2})(\d{2})$/,
  );
  const elevenDigitMatch = localDigits.match(
    /^(\d{3})(\d{4})(\d{2})(\d{2})$/,
  );

  if (tenDigitMatch) {
    return tenDigitMatch.slice(1);
  }

  if (elevenDigitMatch) {
    return elevenDigitMatch.slice(1);
  }

  return [];
};

export const getCreatedTime = (sale: Sale) =>
  new Date(sale.createdAt).getTime();

export const getOrdersSearchPlaceholder = (activeTab: OrdersTab) =>
  isRepairOrdersTab(activeTab)
    ? i18n.t('orders.toolbar.searchPlaceholder.orders')
    : i18n.t('orders.toolbar.searchPlaceholder.sales');

export const ORDERS_CELL_MAX_LENGTH = 15;

export const truncateOrdersCellText = (
  value: string,
  maxLength: number = ORDERS_CELL_MAX_LENGTH,
) => {
  const normalizedValue = value.trim();
  if (normalizedValue.length <= maxLength) {
    return normalizedValue;
  }
  return `${normalizedValue.slice(0, maxLength)}...`;
};

export const ORDERS_COLUMN_MIN_WIDTH: Record<
  OrdersColumnKey,
  number
> = {
  orderNumber: 140,
  client: 200,
  status: 160,
  primaryItem: 200,
  price: 110,
  paid: 110,
  term: 80,
  warehouse: 140,
  manager: 140,
  master: 140,
  received: 140,
  createdAt: 120,
  readyDate: 120,
};

export const getOrdersTableMinWidth = (
  columnKeys: OrdersColumnKey[],
) =>
  Math.max(
    720,
    columnKeys.reduce(
      (total, columnKey) =>
        total + ORDERS_COLUMN_MIN_WIDTH[columnKey],
      0,
    ),
  );

export const getOrdersColumnClassName = (
  columnKey: OrdersColumnKey,
) => {
  switch (columnKey) {
    case 'orderNumber':
      return 'orders-col-order-number';
    case 'client':
      return 'orders-col-client';
    case 'status':
      return 'orders-col-status';
    case 'primaryItem':
      return 'orders-col-primary-item';
    case 'price':
      return 'orders-col-price';
    case 'paid':
      return 'orders-col-paid';
    case 'term':
      return 'orders-col-term';
    case 'warehouse':
      return 'orders-col-warehouse';
    case 'manager':
      return 'orders-col-manager';
    case 'master':
      return 'orders-col-master';
    case 'received':
      return 'orders-col-received';
    case 'createdAt':
      return 'orders-col-created-at';
    case 'readyDate':
      return 'orders-col-ready-date';
    default:
      return '';
  }
};

export const isLegacyFullOrdersColumnSet = (
  columns: OrdersColumnKey[] | undefined,
) =>
  Array.isArray(columns) &&
  columns.length === allOrdersColumnKeys.length &&
  allOrdersColumnKeys.every((key) => columns.includes(key));

export const legacySalesDefaultColumnKeys: OrdersColumnKey[] = [
  'orderNumber',
  'client',
  'status',
  'price',
  'paid',
  'createdAt',
];

export const isLegacySalesColumnSet = (
  columns: OrdersColumnKey[] | undefined,
) =>
  Array.isArray(columns) &&
  columns.length === legacySalesDefaultColumnKeys.length &&
  legacySalesDefaultColumnKeys.every((key) => columns.includes(key));

export const getPrimaryItemColumnLabel = (activeTab: OrdersTab) =>
  isRepairOrdersTab(activeTab)
    ? i18n.t('orders.columns.device')
    : i18n.t('orders.columns.product');

export const getDeviceLineItem = (sale: Sale) =>
  (sale.lineItems ?? []).find((item) => item.kind === 'product') ??
  null;

export const getPrimaryDeviceName = (sale: Sale) => {
  const snapshotName = sale.product?.name?.trim();
  if (
    snapshotName &&
    snapshotName.toUpperCase() !== 'REPAIR PLACEHOLDER'
  ) {
    return snapshotName;
  }
  const deviceItem = getDeviceLineItem(sale);
  if (deviceItem?.name?.trim()) return deviceItem.name.trim();
  return getSaleProductName(sale, i18n.t('orders.fallbacks.device'));
};

export const getPrimaryDeviceSerial = (sale: Sale) => {
  return getSaleProductSerialNumber(sale);
};

export const getPrimaryItemCellContent = (
  sale: Sale,
  activeTab: OrdersTab,
) =>
  isRepairOrdersTab(activeTab)
    ? getPrimaryDeviceName(sale)
    : getSaleListPrimaryItem(sale)?.name?.trim() ||
      i18n.t('orders.toolbar.noItems');

export const getPrimaryItemExtraLineCount = (sale: Sale) => {
  const count = getSaleListLineItems(sale).length;
  return count > 1 ? count - 1 : 0;
};

export type SaleListDropdownItem = {
  id: string;
  name: string;
  serial: string;
  price: number;
  quantity: number;
};

export const getSaleListDropdownItemSerial = (
  item: Pick<OrderLineItem, 'serialNumbers'>,
) => getSaleListItemSerial(item) || EMPTY_LINE_ITEM_SERIAL;

export const getSaleListDropdownItems = (
  sale: Sale,
): SaleListDropdownItem[] =>
  getSaleListLineItems(sale).map((item, index) => ({
    id: item.id || `line-${index}`,
    name: item.name?.trim() || '',
    serial: getSaleListDropdownItemSerial(item),
    price: item.price,
    quantity: item.quantity,
  }));

export const formatSaleListDropdownPrice = (
  item: Pick<SaleListDropdownItem, 'price' | 'quantity'>,
) => {
  const price = formatCurrency(item.price);
  return item.quantity > 1 ? `${price} × ${item.quantity}` : price;
};

export const isUrgentRepairOrder = (sale: Sale) => {
  if (!isRepairOrder(sale)) return false;
  const normalizedNote = sale.note.toLowerCase();
  return (
    normalizedNote.includes('urgent repair') ||
    normalizedNote.includes('urgentrepair') ||
    normalizedNote.includes('терміновий ремонт')
  );
};

export const getColumnLabel = (
  columnKey: OrdersColumnKey,
  activeTab: OrdersTab,
) => {
  switch (columnKey) {
    case 'orderNumber':
      return i18n.t('orders.columns.orderNumber');
    case 'manager':
      return i18n.t('orders.columns.manager');
    case 'received':
      return i18n.t('orders.columns.received');
    case 'master':
      return i18n.t('orders.columns.master');
    case 'status':
      return i18n.t('orders.columns.status');
    case 'primaryItem':
      return getPrimaryItemColumnLabel(activeTab);
    case 'price':
      return i18n.t('orders.columns.price');
    case 'paid':
      return i18n.t('orders.columns.paid');
    case 'client':
      return i18n.t('orders.columns.client');
    case 'term':
      return i18n.t('orders.columns.term');
    case 'warehouse':
      return i18n.t('orders.columns.warehouse');
    case 'createdAt':
      return i18n.t('orders.columns.createdAt');
    case 'readyDate':
      return i18n.t('orders.columns.readyDate');
    default:
      return '';
  }
};

export const readVisibleColumns = (): OrdersColumnVisibility => {
  try {
    const saved = JSON.parse(
      window.localStorage.getItem(ordersColumnsStorageKey) ?? '{}',
    ) as Partial<OrdersColumnVisibility>;
    const sanitizeColumns = (
      columns: OrdersColumnKey[] | undefined,
      tab: OrdersTab,
    ) => {
      if (isLegacyFullOrdersColumnSet(columns)) {
        return defaultVisibleColumns[tab];
      }
      if (tab === 'sales' && isLegacySalesColumnSet(columns)) {
        return defaultVisibleColumns.sales;
      }

      const safeColumns =
        columns?.filter((columnKey) =>
          availableColumnsByTab[tab].includes(columnKey),
        ) ?? [];
      const orderedColumns = availableColumnsByTab[tab].filter(
        (columnKey) => safeColumns.includes(columnKey),
      );

      return orderedColumns.length > 0
        ? orderedColumns
        : defaultVisibleColumns[tab];
    };

    return {
      orders: sanitizeColumns(saved.orders, 'orders'),
      kanban: sanitizeColumns(saved.kanban ?? saved.orders, 'kanban'),
      sales: sanitizeColumns(saved.sales, 'sales'),
      supplierOrders: defaultVisibleColumns.orders,
      supplierInformation: defaultVisibleColumns.orders,
      ordersReports: defaultVisibleColumns.orders,
    };
  } catch {
    return defaultVisibleColumns;
  }
};

export const isSystemTimelineMessage = (message: string) => {
  const normalized = message.trim().toLowerCase();
  return timelineDetectionMarkers.some((marker) =>
    normalized.includes(marker.toLowerCase()),
  );
};
