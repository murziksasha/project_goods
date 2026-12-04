import type React from 'react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../../../../shared/i18n/config';
import {
  hasAnyEmployeePermission,
  hasEmployeePermission,
} from '../../../../../entities/employee';
import type { Sale } from '../../../../../entities/sale';
import {
  areSaleKitsEqual,
  getSaleKit,
  isRepairOrder,
  isSaleConflictError,
  normalizeSaleKit,
} from '../../../../../entities/sale';
import {
  getSaleListItemSerialNumbers,
  getSaleListLineItems,
  getSaleListPrimaryItem,
} from '../../../../../entities/sale';
import { formatCurrency } from '../../../../../shared/lib/format';
import { scrollDashboardMainToTop } from '../../../../../shared/lib/scrollDashboardMain';
import {
  formatMoneyAmount,
  parseMoney,
  roundMoney,
} from '../../../../../shared/lib/decimal';
import { getSaleClientPhones } from '../../../../../entities/client';
import type { ClientStatus } from '../../../../../entities/client';
import {
  getClientStatusClass,
  getClientStatusColor,
  getClientStatusLabelKey,
  getEffectiveClientStatusLogic,
} from '../../../../../entities/client';
import { findFirstMatchedAdditionalPhone } from '../../../../../shared/lib/phone-search';
import { getCashboxes } from '../../../../../entities/finance';
import {
  acceptSalePayment as acceptSalePaymentRequest,
  getSaleById,
  refundSalePayment as refundSalePaymentRequest,
  returnSale as returnSaleRequest,
  returnSaleLineItemBySerials,
  returnSaleLineItemToStock,
  updateSaleFavorite,
  updateSaleWorkspace,
} from '../../../../../entities/sale';
import {
  createSavedFilter as createSavedFilterRequest,
  deleteSavedFilter as deleteSavedFilterRequest,
  listSavedFilters,
} from '../../../../../entities/saved-filter';
import {
  invalidateSupplierOrderQueries,
  useSupplierOrdersQuery,
} from '../../../../../entities/supplier-order';
import { useWarehouseSettingsQuery } from '../../../../../entities/warehouse-settings';
import type { Cashbox } from '../../../../../entities/finance';
import {
  isKanbanVisibleSale,
  kanbanSortKey,
  saleMatchesKanbanMasterFilter,
} from '../../kanban/repair-kanban';
import { RepairKanbanBoard } from '../../kanban/RepairKanbanBoard';
import { OrdersActiveFilterChips } from './OrdersActiveFilterChips';
import { OrdersWorkspaceFilterPanel } from './OrdersWorkspaceFilterPanel';
import { OrdersWorkspaceListHeader } from './OrdersWorkspaceListHeader';
import { OrdersWorkspaceModals } from './OrdersWorkspaceModals';
import { OrdersWorkspaceTableSection } from './OrdersWorkspaceTableSection';
import { TruncatedTextTooltip } from '../../../../../shared/ui/TruncatedTextTooltip';
import { useSaleDetail } from '../../../../../entities/sale';
import { useSalesPageQuery } from '../../../../../entities/sale';
import { useStoredPageSize } from '../../../../../shared/lib/page-size-preference';
import {
  saleMatchesClientFilter,
  saleMatchesListQuery,
} from './orders-list-search';
import { buildOrdersSalesListParams } from './orders-sales-query';

import { OrderDetailCard } from '../order-detail/OrderDetailCard';
import { OrderDetailCardSkeleton } from '../order-detail/OrderDetailCardSkeleton';
import { getOrderLink } from '../create-order/create-order-card-shared';
import {
  canRemoveLineItemAfterPayment,
  patchLineItemsById,
  removeLineItemsById,
} from '../../../model/line-item-ops';
import {
  createSaleWorkspaceUpdateQueue,
  type SaleWorkspaceQueuePayload,
  type SaleWorkspaceUpdater,
} from '../../../model/sale-workspace-update-queue';
import { createRuntimeId } from '../../../../../shared/lib/runtime-id';
import { getClientStatsMap } from '../../../model/clients-workspace';
import {
  getSaleClientDisplayName,
  isRapidSaleClientLinkDisabled,
} from '../../../model/sale-client-display';
import {
  activeOrdersFiltersStorageKey,
  availableColumnsByTab,
  defaultVisibleColumns,
  buildOrderNumber,
  canRefundFromStatus,
  emptyOrdersFilters,
  filterIconOptions,
  formatReadyDate,
  getCreatedTime,
  getOrdersTableMinWidth,
  getDefaultLineItems,
  getDiscount,
  getIsoDatePart,
  getLatestDepositPaymentMethod,
  getLineItemRefundableAmount,
  getLineItemsTotal,
  getOrderTotal,
  getPrimaryDeviceName,
  getPrimaryDeviceSerial,
  getPrimaryItemCellContent,
  getPrimaryItemExtraLineCount,
  getRepairCompletionDate,
  getRemainingPayment,
  getSalePaidAmount,
  getSerialSelectionMaxRefund,
  buildAddedItemTimelineMessage,
  buildBoundSerialsTimelineMessage,
  buildChangedStatusTimelineMessage,
  buildRemovedProductTimelineMessage,
  buildRemovedServiceTimelineMessage,
  buildUpdatedMainInfoTimelineMessage,
  buildKitChangeTimelineMessage,
  type SaleKitChange,
  buildUpdatedUserNoteTimelineMessage,
  getStatusLabel,
  getWarehouseLabel,
  hasNonCashPayment,
  hasSaleReturnObligations,
  isOrderEditableStatus,
  getReopenedSaleStatusForLineItems,
  isClosingStatus,
  isIsoDateWithinRange,
  isPlainLeftClick,
  isRepairDevicePlaceholderLineItem,
  isRepairOrdersTab,
  isRepairStatusChangeLockedByStock,
  isSalePaymentStatus,
  shouldOpenPaymentModalForStatusChange,
  isUrgentRepairOrder,
  lockedColumnsByTab,
  computeOrderExtraLinesMenuPosition,
  computeOrderStatusMenuPosition,
  normalizeOrderStatus,
  type OrderStatusMenuPosition,
  ordersColumnsStorageKey,
  readActiveOrderFilters,
  readSavedOrderFilters,
  readVisibleColumns,
  toKanbanFilters,
  repairStatuses,
  saleStatuses,
  savedOrdersFiltersStorageKey,
  shouldCaptureReceivedBy,
  stockLockedRepairStatuses,
  getStockLockedRepairStatusMessage,
  type OrderLineItem,
  type OrderPrintRequest,
  type OrderStatus,
  type OrdersColumnKey,
  type OrdersColumnVisibility,
  type OrdersFilters,
  type OrdersTab,
  type OrdersWorkspaceProps,
  type PaymentAction,
  type PaymentMethod,
  type PaymentTargetStatus,
  type RepairStatus,
  type SavedOrdersFilter,
  type TimelineEntry,
} from './orders-workspace-shared';

import { CopyableValue } from '../../../../../shared/ui/CopyableValue';
import { ListedPhones } from '../../shared/ListedPhones';

const isSaleResponse = (value: unknown): value is Sale => {
  if (typeof value !== 'object' || value === null) return false;

  const sale = value as Partial<Sale>;
  return (
    typeof sale.id === 'string' &&
    typeof sale.saleDate === 'string' &&
    typeof sale.kind === 'string' &&
    typeof sale.status === 'string' &&
    typeof sale.client === 'object' &&
    sale.client !== null &&
    Array.isArray(sale.timeline) &&
    Array.isArray(sale.paymentHistory)
  );
};

export const OrdersWorkspace: React.FC<OrdersWorkspaceProps> = ({
  sales,
  employees,
  isLoading,
  activeTab,
  visibleTabs,
  permittedTabs,
  searchValue,
  currentEmployee,
  canCreateOrders,
  onActiveTabChange,
  onToggleTabVisibility,
  onSearchChange,
  onCreateOrder,
  createOrderHref,
  getCreateOrderHref,
  onSaleUpdate,
  onError,
  onSuccess,
  externalSelectedSaleId = null,
  onExternalSaleOpenHandled,
  onSelectedSaleIdChange,
  onOpenClientCard,
  products,
  clientDevices,
  catalogProducts,
  printForms,
  labelPrintForms,
  printCompanySettings,
  onCreateClientDevice,
  onUpdateClientDevice,
  onDeleteClientDevice,
  onUpdateProductModel,
  pendingPaymentSale = null,
  onPendingPaymentSaleHandled,
}) => {
  const { t } = useTranslation();
  const currentEmployeeName =
    currentEmployee?.name ??
    t('orders.messages.errors.unknownEmployee');
  const canPayOrders = hasEmployeePermission(
    currentEmployee,
    'finance.orders.pay',
  );
  const canPaySales = hasEmployeePermission(
    currentEmployee,
    'finance.sales.pay',
  );
  const canPaySaleItem = useCallback(
    (sale: Sale) => (isRepairOrder(sale) ? canPayOrders : canPaySales),
    [canPayOrders, canPaySales],
  );
  const canCreateFinanceWithdraw = hasEmployeePermission(
    currentEmployee,
    'finance.transactions.withdraw',
  );
  const canChatInOrders = hasEmployeePermission(
    currentEmployee,
    'orders.chat',
  );
  const canUpdateKanbanBoard = hasEmployeePermission(
    currentEmployee,
    'kanban.use',
  );
  const canAssignOrderStatus = (
    sale: Sale,
    nextStatus: OrderStatus,
  ) => {
    if (nextStatus === 'away') return true;
    if (isRepairOrder(sale)) {
      return hasAnyEmployeePermission(currentEmployee, [
        'orders.manage',
        'kanban.use',
      ]);
    }
    return hasEmployeePermission(currentEmployee, 'sales.manage');
  };
  const canEditOpenedSaleWorkspace = hasAnyEmployeePermission(
    currentEmployee,
    ['orders.manage', 'sales.manage'],
  );
  const canViewSupplierOrders =
    hasEmployeePermission(currentEmployee, 'supplierOrders.view') ||
    hasEmployeePermission(currentEmployee, 'supplierOrders.manage');
  const [visibleColumns, setVisibleColumns] =
    useState<OrdersColumnVisibility>(readVisibleColumns);
  const [isColumnsMenuOpen, setIsColumnsMenuOpen] = useState(false);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(
    null,
  );
  const [printRequest, setPrintRequest] =
    useState<OrderPrintRequest | null>(null);
  const [openStatusSaleId, setOpenStatusSaleId] = useState<
    string | null
  >(null);
  const [statusMenuPosition, setStatusMenuPosition] =
    useState<OrderStatusMenuPosition | null>(null);
  const statusMenuOptionsRef = useRef<HTMLDivElement>(null);
  const [openExtraLinesSaleId, setOpenExtraLinesSaleId] = useState<
    string | null
  >(null);
  const [extraLinesMenuPosition, setExtraLinesMenuPosition] =
    useState<OrderStatusMenuPosition | null>(null);
  const extraLinesMenuRef = useRef<HTMLDivElement>(null);
  const ordersTableWrapRef = useRef<HTMLDivElement>(null);
  const [paymentSale, setPaymentSale] = useState<Sale | null>(null);
  const [refundSale, setRefundSale] = useState<Sale | null>(null);
  const [returnSale, setReturnSale] = useState<Sale | null>(null);
  const [fullReturnSale, setFullReturnSale] = useState<Sale | null>(
    null,
  );
  const [returnLineItem, setReturnLineItem] =
    useState<OrderLineItem | null>(null);
  const [serialReturnSale, setSerialReturnSale] = useState<Sale | null>(null);
  const [serialReturnLineItem, setSerialReturnLineItem] =
    useState<OrderLineItem | null>(null);
  const [serialReturnSerials, setSerialReturnSerials] = useState<string[]>([]);
  const [serialReturnAmount, setSerialReturnAmount] = useState('');
  const [paymentTargetStatus, setPaymentTargetStatus] =
    useState<PaymentTargetStatus>('issued');
  const [cashboxes, setCashboxes] = useState<Cashbox[]>([]);
  const [selectedCashboxId, setSelectedCashboxId] = useState('');
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('cash');
  const paymentModalCashboxes = useMemo(() => {
    if (paymentMethod !== 'non-cash') return cashboxes;
    return cashboxes.filter((c) => c.isNonCash);
  }, [cashboxes, paymentMethod]);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [selectedRefundCashboxId, setSelectedRefundCashboxId] =
    useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const warehouseSettingsQuery = useWarehouseSettingsQuery();
  const warehouses = useMemo(
    () => warehouseSettingsQuery.data?.warehouses ?? [],
    [warehouseSettingsQuery.data?.warehouses],
  );
  const [returnRefundAmount, setReturnRefundAmount] = useState('');
  const [returnWarehouse, setReturnWarehouse] = useState(() =>
    i18n.t('orders.columns.serviceCenter'),
  );
  const [isPaymentModalLoading, setIsPaymentModalLoading] =
    useState(false);
  const [isPaymentSaving, setIsPaymentSaving] = useState(false);
  const [isRefundModalLoading, setIsRefundModalLoading] =
    useState(false);
  const [isRefundSaving, setIsRefundSaving] = useState(false);
  const [isReturnModalLoading, setIsReturnModalLoading] =
    useState(false);
  const [isReturnSaving, setIsReturnSaving] = useState(false);
  const [isSerialReturnModalLoading, setIsSerialReturnModalLoading] =
    useState(false);
  const [isSerialReturnSaving, setIsSerialReturnSaving] = useState(false);
  const [isFullReturnModalLoading, setIsFullReturnModalLoading] =
    useState(false);
  const [isFullReturnSaving, setIsFullReturnSaving] = useState(false);
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [isStatusFilterOpen, setIsStatusFilterOpen] = useState(false);
  const [isSaveFilterDrawerOpen, setIsSaveFilterDrawerOpen] =
    useState(false);
  const saveFilterDrawerSessionRef = useRef(0);
  const handleSetIsSaveFilterDrawerOpen: Dispatch<SetStateAction<boolean>> = (
    action,
  ) => {
    setIsSaveFilterDrawerOpen((prev) => {
      const next = typeof action === 'function' ? action(prev) : action;
      if (next && !prev) {
        saveFilterDrawerSessionRef.current += 1;
      }
      return next;
    });
  };
  const [savedFilters, setSavedFilters] = useState<
    SavedOrdersFilter[]
  >([]);
  const [newFilterName, setNewFilterName] = useState('');
  const [newFilterIcon, setNewFilterIcon] = useState(
    filterIconOptions[0],
  );
  const [storedActiveFilters, setStoredActiveFilters] = useState<
    Record<OrdersTab, OrdersFilters>
  >(readActiveOrderFilters);
  const [draftFilters, setDraftFilters] = useState<OrdersFilters>(
    () => readActiveOrderFilters()[activeTab],
  );
  const [appliedFilters, setAppliedFilters] = useState<OrdersFilters>(
    () => readActiveOrderFilters()[activeTab],
  );
  const [pageByTab, setPageByTab] = useState<
    Record<OrdersTab, number>
  >({
    orders: 1,
    kanban: 1,
    sales: 1,
    supplierOrders: 1,
    supplierInformation: 1,
    ordersReports: 1,
  });
  const [ordersPageSize, setOrdersPageSize] = useStoredPageSize('orders');
  const [salesPageSize, setSalesPageSize] = useStoredPageSize('sales');
  const [warningMessage, setWarningMessage] = useState<string | null>(
    null,
  );
  const [debouncedSearchValue, setDebouncedSearchValue] =
    useState(searchValue);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearchValue(searchValue);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchValue]);
  const columnsMenuRef = useRef<HTMLDivElement | null>(null);
  const statusFilterRef = useRef<HTMLDivElement | null>(null);
  const canManageSavedFilters = Boolean(currentEmployee?.id);
  const employeeSavedFilters = useMemo(() => {
    if (!currentEmployee?.id) return [];
    return savedFilters
      .filter((item) => item.employeeId === currentEmployee.id)
      .sort(
        (first, second) =>
          new Date(second.createdAt).getTime() -
          new Date(first.createdAt).getTime(),
      );
  }, [currentEmployee?.id, savedFilters]);
  const visibleSavedFilters = useMemo(
    () =>
      employeeSavedFilters.filter((item) => item.tab === activeTab),
    [activeTab, employeeSavedFilters],
  );
  const visibleColumnKeys = visibleColumns[activeTab];
  const tableMinWidth = getOrdersTableMinWidth(visibleColumnKeys);
  const currentPage = pageByTab[activeTab];
  const currentPageSize =
    activeTab === 'sales'
      ? salesPageSize
      : activeTab === 'orders'
        ? ordersPageSize
        : 30;
  const usesServerList =
    activeTab === 'orders' ||
    activeTab === 'sales' ||
    activeTab === 'kanban';
  const salesListParams = useMemo(
    () =>
      buildOrdersSalesListParams({
        tab: activeTab,
        filters: appliedFilters,
        searchValue: debouncedSearchValue,
        page: currentPage,
        pageSize: currentPageSize,
      }),
    [
      activeTab,
      appliedFilters,
      currentPage,
      currentPageSize,
      debouncedSearchValue,
    ],
  );
  const salesPageQuery = useSalesPageQuery(
    usesServerList,
    salesListParams,
    {
      poll: true,
    },
  );
  const listSource =
    usesServerList && salesPageQuery.isSuccess && salesPageQuery.data
      ? salesPageQuery.data.items
      : sales;
  const tabSales = useMemo(
    () =>
      listSource.filter((sale) =>
        isRepairOrdersTab(activeTab)
          ? isRepairOrder(sale)
          : !isRepairOrder(sale),
      ),
    [activeTab, listSource],
  );
  const clientStatsMap = useMemo(
    () => getClientStatsMap(sales),
    [sales],
  );
  const statusOptionsForActiveTab = useMemo(
    () =>
      isRepairOrdersTab(activeTab) ? repairStatuses : saleStatuses,
    [activeTab],
  );
  const statusKeysForActiveTab = useMemo(
    () =>
      new Set(statusOptionsForActiveTab.map((option) => option.key)),
    [statusOptionsForActiveTab],
  );
  const assigneeOptions = useMemo(() => {
    const activeEmployees = employees.filter(
      (employee) => employee.isActive,
    );
    if (activeTab === 'kanban') {
      return activeEmployees
        .filter(
          (employee) =>
            employee.role === 'master' ||
            hasEmployeePermission(employee, 'repairs.execute'),
        )
        .map((employee) => ({
          id: employee.id,
          label: employee.name,
        }))
        .sort((first, second) =>
          first.label.localeCompare(second.label),
        );
    }
    if (activeTab === 'sales') {
      return activeEmployees
        .filter(
          (employee) =>
            employee.role === 'manager' ||
            employee.role === 'owner' ||
            hasAnyEmployeePermission(employee, [
              'sales.manage',
              'orders.manage',
            ]),
        )
        .map((employee) => ({
          id: employee.id,
          label: employee.name,
        }))
        .sort((first, second) =>
          first.label.localeCompare(second.label),
        );
    }
    return activeEmployees
      .map((employee) => ({
        id: employee.id,
        label:
          employee.role === 'master' ||
          hasEmployeePermission(employee, 'repairs.execute')
            ? t('orders.toolbar.assignee.master', {
                name: employee.name,
              })
            : t('orders.toolbar.assignee.manager', {
                name: employee.name,
              }),
      }))
      .sort((first, second) =>
        first.label.localeCompare(second.label),
      );
  }, [activeTab, employees, t]);
  const activeFiltersCount = useMemo(() => {
    if (activeTab === 'kanban') {
      const isMasterFiltered = Boolean(
        appliedFilters.includeUnassignedMaster ||
          (appliedFilters.masterIds && appliedFilters.masterIds.length > 0),
      );
      return (
        (isMasterFiltered ? 1 : 0) +
        (appliedFilters.dateFrom ? 1 : 0) +
        (appliedFilters.dateTo ? 1 : 0) +
        (appliedFilters.favoritesOnly ? 1 : 0)
      );
    }
    return (
      appliedFilters.statuses.length +
      (appliedFilters.orderNumber.trim() ? 1 : 0) +
      (appliedFilters.client.trim() ? 1 : 0) +
      (appliedFilters.assigneeId ? 1 : 0) +
      (activeTab === 'sales'
        ? appliedFilters.saleType !== 'all'
          ? 1
          : 0
        : appliedFilters.repairType !== 'all'
          ? 1
          : 0) +
      (appliedFilters.paymentMethod ? 1 : 0) +
      (appliedFilters.dateFrom ? 1 : 0) +
      (appliedFilters.dateTo ? 1 : 0) +
      (appliedFilters.product.trim() ? 1 : 0) +
      (appliedFilters.service.trim() ? 1 : 0) +
      (appliedFilters.favoritesOnly ? 1 : 0)
    );
  }, [activeTab, appliedFilters]);

  const filteredOrders = useMemo(() => {
    const query = searchValue.trim();
    const listFilters =
      activeTab === 'kanban'
        ? toKanbanFilters(appliedFilters)
        : appliedFilters;
    const sortedTabSales =
      activeTab === 'kanban'
        ? [...tabSales].sort(
            (a, b) => kanbanSortKey(a) - kanbanSortKey(b),
          )
        : [...tabSales].sort(
            (firstSale, secondSale) =>
              getCreatedTime(secondSale) - getCreatedTime(firstSale),
          );
    const orderNumberValue = listFilters.orderNumber
      .trim()
      .toLowerCase();
    const clientValue = listFilters.client.trim();
    const productValue = listFilters.product.trim().toLowerCase();
    const serviceValue = listFilters.service.trim().toLowerCase();

    return sortedTabSales.filter((sale) => {
      if (activeTab === 'kanban' && !isKanbanVisibleSale(sale)) {
        return false;
      }
      const orderNumber = buildOrderNumber(sale);
      const status = normalizeOrderStatus(sale.status);
      const lineItems = isRepairOrdersTab(activeTab)
        ? sale.lineItems?.length
          ? sale.lineItems
          : getDefaultLineItems(sale)
        : getSaleListLineItems(sale);
      const hasWarrantyService = lineItems.some(
        (item) => item.kind === 'service' && item.warrantyPeriod > 0,
      );

      if (listFilters.favoritesOnly && sale.isFavorite !== true) {
        return false;
      }
      if (!saleMatchesListQuery(sale, query, activeTab, t)) {
        return false;
      }
      if (
        orderNumberValue &&
        !String(orderNumber).toLowerCase().includes(orderNumberValue)
      ) {
        return false;
      }
      if (
        clientValue &&
        !saleMatchesClientFilter(sale, clientValue, t)
      ) {
        return false;
      }
      if (
        listFilters.statuses.length > 0 &&
        !listFilters.statuses.includes(status)
      ) {
        return false;
      }
      if (activeTab === 'kanban') {
        const matchesKanbanMaster = saleMatchesKanbanMasterFilter(sale, {
          masterIds: listFilters.masterIds,
          includeUnassignedMaster: listFilters.includeUnassignedMaster,
        });
        if (!matchesKanbanMaster) {
          return false;
        }
      } else if (listFilters.assigneeId) {
        const matchesAssignee =
          activeTab === 'sales'
            ? sale.manager?.id === listFilters.assigneeId
            : sale.master?.id === listFilters.assigneeId ||
              sale.manager?.id === listFilters.assigneeId;
        if (!matchesAssignee) {
          return false;
        }
      }
      if (activeTab === 'sales' && listFilters.saleType !== 'all') {
        const isRapidSale = sale.isRapidSale === true;
        if (listFilters.saleType === 'rapid' && !isRapidSale)
          return false;
        if (listFilters.saleType === 'regular' && isRapidSale)
          return false;
      }
      if (
        activeTab !== 'sales' &&
        listFilters.repairType === 'warranty'
      ) {
        if (!hasWarrantyService) return false;
      }
      if (
        activeTab !== 'sales' &&
        listFilters.repairType === 'paid'
      ) {
        if (hasWarrantyService) return false;
      }
      if (
        listFilters.paymentMethod &&
        getLatestDepositPaymentMethod(sale) !==
          listFilters.paymentMethod
      ) {
        return false;
      }
      if (
        !isIsoDateWithinRange(
          getIsoDatePart(sale.saleDate),
          listFilters.dateFrom,
          listFilters.dateTo,
        )
      ) {
        return false;
      }
      if (
        productValue &&
        ![
          ...(isRepairOrdersTab(activeTab)
            ? [getPrimaryDeviceName(sale)]
            : []),
          ...lineItems
            .filter((item) => item.kind === 'product')
            .map((item) => item.name),
        ].some((value) => value.toLowerCase().includes(productValue))
      ) {
        return false;
      }
      if (
        serviceValue &&
        !lineItems
          .filter((item) => item.kind === 'service')
          .some((item) =>
            item.name.toLowerCase().includes(serviceValue),
          )
      ) {
        return false;
      }
      return true;
    });
  }, [activeTab, appliedFilters, searchValue, t, tabSales]);

  const canManageOrderFavorite = (sale: Sale) =>
    sale.kind === 'sale'
      ? hasEmployeePermission(currentEmployee, 'sales.manage')
      : hasEmployeePermission(currentEmployee, 'orders.manage');

  const toggleFavoritesOnly = () => {
    const nextFilters = {
      ...appliedFilters,
      favoritesOnly: !appliedFilters.favoritesOnly,
    };
    setDraftFilters(nextFilters);
    setAppliedFilters(nextFilters);
    setStoredActiveFilters((current) => ({
      ...current,
      [activeTab]: nextFilters,
    }));
    setPageByTab((current) => ({ ...current, [activeTab]: 1 }));
  };

  const toggleOrderFavorite = async (sale: Sale) => {
    if (!canManageOrderFavorite(sale)) {
      onError(
        sale.kind === 'sale'
          ? t('orders.messages.errors.noManageSalesPermission')
          : t('orders.messages.errors.noManageOrdersPermission'),
      );
      return;
    }

    const nextIsFavorite = !sale.isFavorite;
    onSaleUpdate({ ...sale, isFavorite: nextIsFavorite });
    try {
      onSaleUpdate(
        await updateSaleFavorite(sale.id, {
          isFavorite: nextIsFavorite,
          expectedUpdatedAt: sale.updatedAt,
        }),
      );
    } catch (error) {
      onSaleUpdate(sale);
      if (isSaleConflictError(error)) {
        await reloadSaleAfterConflict(sale.id);
        onError(getSaleConflictMessage());
        return;
      }
      onError(
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedUpdateStar'),
      );
    }
  };

  const paginatedOrders = useMemo(() => {
    if (
      usesServerList &&
      salesPageQuery.isSuccess &&
      activeTab !== 'kanban'
    ) {
      return filteredOrders;
    }
    const start = (currentPage - 1) * currentPageSize;
    return filteredOrders.slice(start, start + currentPageSize);
  }, [
    activeTab,
    currentPage,
    currentPageSize,
    filteredOrders,
    salesPageQuery.isSuccess,
    usesServerList,
  ]);
  const visibleOrdersCount =
    activeTab === 'kanban'
      ? filteredOrders.length
      : (salesPageQuery.data?.total ?? filteredOrders.length);

  const saleDetailQuery = useSaleDetail(selectedSaleId);
  const selectedSale = saleDetailQuery.data ?? null;
  const latestSalesRef = useRef(new Map<string, Sale>());
  const rememberObservedSale = (sale: Sale) => {
    const current = latestSalesRef.current.get(sale.id);
    if (
      !current ||
      new Date(sale.updatedAt).getTime() >=
        new Date(current.updatedAt).getTime()
    ) {
      latestSalesRef.current.set(sale.id, sale);
    }
  };
  const rememberPersistedSale = (sale: Sale) => {
    latestSalesRef.current.set(sale.id, sale);
  };

  useEffect(() => {
    if (selectedSale) rememberObservedSale(selectedSale);
  }, [selectedSale]);
  const shouldLoadSupplierOrders =
    canViewSupplierOrders && Boolean(selectedSale);
  const supplierOrdersQuery = useSupplierOrdersQuery(
    shouldLoadSupplierOrders,
  );
  const supplierOrders = supplierOrdersQuery.data ?? [];

  useEffect(() => {
    if (!supplierOrdersQuery.error) return;
    onError(
      supplierOrdersQuery.error instanceof Error
        ? supplierOrdersQuery.error.message
        : t('orders.messages.errors.failedLoadSupplierOrders'),
    );
  }, [onError, supplierOrdersQuery.error, t]);

  const refreshSupplierOrders = useCallback(async () => {
    await invalidateSupplierOrderQueries();
  }, []);

  useEffect(() => {
    const sanitizeFilters = (current: OrdersFilters) => {
      const nextStatuses = current.statuses.filter((status) =>
        statusKeysForActiveTab.has(status),
      );
      if (nextStatuses.length === current.statuses.length) {
        return current;
      }
      return { ...current, statuses: nextStatuses };
    };
    setDraftFilters((current) => sanitizeFilters(current));
    setAppliedFilters((current) => sanitizeFilters(current));
  }, [statusKeysForActiveTab]);

  useEffect(() => {
    const stored =
      storedActiveFilters[activeTab] ?? emptyOrdersFilters;
    const next =
      activeTab === 'kanban' ? toKanbanFilters(stored) : stored;
    setDraftFilters(next);
    setAppliedFilters(next);
  }, [activeTab, storedActiveFilters]);

  useEffect(() => {
    if (activeTab !== 'supplierOrders') return;
    setIsFilterPanelOpen(false);
    setIsStatusFilterOpen(false);
  }, [activeTab]);

  useEffect(() => {
    setPageByTab((current) => ({ ...current, [activeTab]: 1 }));
  }, [activeTab, debouncedSearchValue]);

  useEffect(() => {
    const pageCount = Math.max(
      1,
      Math.ceil(visibleOrdersCount / currentPageSize),
    );

    if (currentPage > pageCount) {
      setPageByTab((current) => ({
        ...current,
        [activeTab]: pageCount,
      }));
    }
  }, [activeTab, currentPage, currentPageSize, visibleOrdersCount]);

  const toggleStatusFilter = (status: OrderStatus) => {
    setDraftFilters((current) => {
      const hasStatus = current.statuses.includes(status);
      return {
        ...current,
        statuses: hasStatus
          ? current.statuses.filter((key) => key !== status)
          : [...current.statuses, status],
      };
    });
  };
  const toggleAllStatuses = () => {
    setDraftFilters((current) => {
      const isAllSelected =
        current.statuses.length === statusOptionsForActiveTab.length;
      return {
        ...current,
        statuses: isAllSelected
          ? []
          : statusOptionsForActiveTab.map((item) => item.key),
      };
    });
  };
  const toggleFilterPanel = () => {
    setIsFilterPanelOpen((current) => !current);
  };

  const applyFilters = () => {
    const nextFilters =
      activeTab === 'kanban'
        ? toKanbanFilters(draftFilters)
        : {
            ...draftFilters,
            warehouse: '',
            repairType:
              activeTab === 'sales' ? 'all' : draftFilters.repairType,
            saleType:
              activeTab === 'sales' ? draftFilters.saleType : 'all',
            orderNumber: draftFilters.orderNumber.trim(),
            client: draftFilters.client.trim(),
            product: draftFilters.product.trim(),
            service: draftFilters.service.trim(),
          };
    setDraftFilters(nextFilters);
    setAppliedFilters(nextFilters);
    setStoredActiveFilters((current) => ({
      ...current,
      [activeTab]: nextFilters,
    }));
    setPageByTab((current) => ({ ...current, [activeTab]: 1 }));
    setIsStatusFilterOpen(false);
    if (isFilterPanelOpen) {
      toggleFilterPanel();
    }
  };

  const resetFilters = () => {
    setDraftFilters(emptyOrdersFilters);
    setAppliedFilters(emptyOrdersFilters);
    setStoredActiveFilters((current) => ({
      ...current,
      [activeTab]: emptyOrdersFilters,
    }));
    setPageByTab((current) => ({ ...current, [activeTab]: 1 }));
    setIsStatusFilterOpen(false);
  };

  const applyFiltersPatch = (nextFilters: OrdersFilters) => {
    const sanitized =
      activeTab === 'kanban'
        ? toKanbanFilters(nextFilters)
        : { ...nextFilters, warehouse: '' };
    setDraftFilters(sanitized);
    setAppliedFilters(sanitized);
    setStoredActiveFilters((current) => ({
      ...current,
      [activeTab]: sanitized,
    }));
    setPageByTab((current) => ({ ...current, [activeTab]: 1 }));
  };

  const assigneeLabelById = useMemo(
    () =>
      new Map(assigneeOptions.map((item) => [item.id, item.label])),
    [assigneeOptions],
  );
  useEffect(() => {
    if (!currentEmployee?.id) {
      setSavedFilters([]);
      return;
    }
    let cancelled = false;
    const employeeId = currentEmployee.id;
    void (async () => {
      try {
        const remote =
          await listSavedFilters<OrdersFilters>('orders');
        if (remote.length === 0) {
          const legacy = readSavedOrderFilters().filter(
            (item) => item.employeeId === employeeId,
          );
          if (legacy.length > 0) {
            const migrated: SavedOrdersFilter[] = [];
            for (const item of legacy) {
              try {
                const created = await createSavedFilterRequest({
                  scope: 'orders',
                  tab: item.tab,
                  name: item.name,
                  icon: item.icon,
                  filters: item.filters,
                });
                migrated.push({
                  id: created.id,
                  employeeId: created.employeeId,
                  name: created.name,
                  icon: created.icon,
                  tab: created.tab as OrdersTab,
                  filters: created.filters,
                  createdAt: created.createdAt,
                });
              } catch {
                // skip single migrate failure
              }
            }
            if (migrated.length > 0) {
              try {
                window.localStorage.removeItem(
                  savedOrdersFiltersStorageKey,
                );
              } catch {
                // ignore
              }
              if (!cancelled) {
                setSavedFilters(migrated);
              }
              return;
            }
          }
        }
        if (!cancelled) {
          setSavedFilters(
            remote.map((item) => ({
              id: item.id,
              employeeId: item.employeeId,
              name: item.name,
              icon: item.icon,
              tab: item.tab as OrdersTab,
              filters: item.filters,
              createdAt: item.createdAt,
            })),
          );
        }
      } catch (error) {
        if (!cancelled) {
          onError(
            error instanceof Error
              ? error.message
              : t('orders.messages.errors.loadFailed'),
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentEmployee?.id, onError, t]);

  const saveCurrentFilter = () => {
    if (!currentEmployee?.id) {
      onError(t('orders.messages.errors.employeeRequiredForFilters'));
      return;
    }
    const name = newFilterName.trim();
    if (!name) {
      onError(t('orders.messages.errors.enterFilterName'));
      return;
    }
    const filters: OrdersFilters =
      activeTab === 'kanban'
        ? toKanbanFilters(draftFilters)
        : {
            ...draftFilters,
            warehouse: '',
            repairType:
              activeTab === 'sales' ? 'all' : draftFilters.repairType,
            saleType:
              activeTab === 'sales' ? draftFilters.saleType : 'all',
            orderNumber: draftFilters.orderNumber.trim(),
            client: draftFilters.client.trim(),
            product: draftFilters.product.trim(),
            service: draftFilters.service.trim(),
          };
    const saveSession = saveFilterDrawerSessionRef.current;
    void (async () => {
      try {
        const created = await createSavedFilterRequest({
          scope: 'orders',
          tab: activeTab,
          name,
          icon: newFilterIcon,
          filters,
        });
        const nextFilter: SavedOrdersFilter = {
          id: created.id,
          employeeId: created.employeeId,
          name: created.name,
          icon: created.icon,
          tab: created.tab as OrdersTab,
          filters: created.filters,
          createdAt: created.createdAt,
        };
        setSavedFilters((current) => [nextFilter, ...current]);
        if (saveFilterDrawerSessionRef.current === saveSession) {
          setIsSaveFilterDrawerOpen(false);
          setNewFilterName('');
          setNewFilterIcon(filterIconOptions[0]);
        }
        onSuccess(t('orders.messages.success.filterSaved'));
      } catch (error) {
        onError(
          error instanceof Error
            ? error.message
            : t('orders.messages.errors.saveFailed'),
        );
      }
    })();
  };
  const applySavedFilter = (savedFilter: SavedOrdersFilter) => {
    const nextFilters =
      savedFilter.tab === 'kanban'
        ? toKanbanFilters(savedFilter.filters)
        : savedFilter.filters;
    onActiveTabChange(savedFilter.tab);
    setDraftFilters(nextFilters);
    setAppliedFilters(nextFilters);
    setStoredActiveFilters((current) => ({
      ...current,
      [savedFilter.tab]: nextFilters,
    }));
    setIsFilterPanelOpen(true);
    setIsStatusFilterOpen(false);
  };
  const removeSavedFilter = (filterId: string) => {
    void (async () => {
      try {
        await deleteSavedFilterRequest(filterId);
        setSavedFilters((current) =>
          current.filter((item) => item.id !== filterId),
        );
      } catch (error) {
        onError(
          error instanceof Error
            ? error.message
            : t('orders.messages.errors.saveFailed'),
        );
      }
    })();
  };

  useEffect(() => {
    window.localStorage.setItem(
      activeOrdersFiltersStorageKey,
      JSON.stringify(storedActiveFilters),
    );
  }, [storedActiveFilters]);

  useEffect(() => {
    if (!isFilterPanelOpen && !isSaveFilterDrawerOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isSaveFilterDrawerOpen) {
          setIsSaveFilterDrawerOpen(false);
          return;
        }
        if (isStatusFilterOpen) {
          setIsStatusFilterOpen(false);
          return;
        }
        setIsFilterPanelOpen(false);
      }
    };

    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isFilterPanelOpen, isSaveFilterDrawerOpen, isStatusFilterOpen]);

  useEffect(() => {
    if (!isStatusFilterOpen) return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (
        statusFilterRef.current &&
        !statusFilterRef.current.contains(event.target as Node)
      ) {
        setIsStatusFilterOpen(false);
      }
    };

    document.addEventListener('mousedown', closeOnOutsideClick);

    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
    };
  }, [isStatusFilterOpen]);

  useEffect(() => {
    if (!isFilterPanelOpen) {
      setIsStatusFilterOpen(false);
    }
  }, [isFilterPanelOpen]);

  useEffect(() => {
    window.localStorage.setItem(
      ordersColumnsStorageKey,
      JSON.stringify(visibleColumns),
    );
  }, [visibleColumns]);

  useEffect(() => {
    if (!isColumnsMenuOpen) return;

    const closeMenuOnOutsideClick = (event: MouseEvent) => {
      if (
        columnsMenuRef.current &&
        !columnsMenuRef.current.contains(event.target as Node)
      ) {
        setIsColumnsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', closeMenuOnOutsideClick);

    return () => {
      document.removeEventListener(
        'mousedown',
        closeMenuOnOutsideClick,
      );
    };
  }, [isColumnsMenuOpen]);

  useEffect(() => {
    if (!openStatusSaleId) return;

    const closeStatusDropdownOnOutsideClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest('.order-status-menu') ||
        target?.closest('.order-status-options-portal')
      )
        return;
      setOpenStatusSaleId(null);
    };

    document.addEventListener(
      'mousedown',
      closeStatusDropdownOnOutsideClick,
    );

    return () => {
      document.removeEventListener(
        'mousedown',
        closeStatusDropdownOnOutsideClick,
      );
    };
  }, [openStatusSaleId]);

  useEffect(() => {
    if (!openStatusSaleId) return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousDocumentOverflow =
      document.documentElement.style.overflow;
    const tableWrap = ordersTableWrapRef.current;
    const previousTableWrapOverflow = tableWrap?.style.overflow ?? '';

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    if (tableWrap) {
      tableWrap.style.overflow = 'hidden';
    }

    const preventBackgroundScroll = (
      event: WheelEvent | TouchEvent,
    ) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('.order-status-options-portal')) return;
      event.preventDefault();
    };

    document.addEventListener('wheel', preventBackgroundScroll, {
      passive: false,
    });
    document.addEventListener('touchmove', preventBackgroundScroll, {
      passive: false,
    });

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow =
        previousDocumentOverflow;
      if (tableWrap) {
        tableWrap.style.overflow = previousTableWrapOverflow;
      }
      document.removeEventListener('wheel', preventBackgroundScroll);
      document.removeEventListener(
        'touchmove',
        preventBackgroundScroll,
      );
    };
  }, [openStatusSaleId]);

  useEffect(() => {
    if (!openStatusSaleId) {
      setStatusMenuPosition(null);
      return;
    }

    const syncStatusMenuPosition = () => {
      const trigger = document.querySelector<HTMLElement>(
        `[data-status-trigger-id="${openStatusSaleId}"]`,
      );
      if (!trigger) {
        setStatusMenuPosition(null);
        return;
      }

      setStatusMenuPosition(
        computeOrderStatusMenuPosition(
          trigger.getBoundingClientRect(),
        ),
      );
    };

    syncStatusMenuPosition();

    const handleResize = () => {
      setOpenStatusSaleId(null);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [activeTab, openStatusSaleId]);

  useEffect(() => {
    if (!openExtraLinesSaleId) return;

    const closeExtraLinesOnOutsideClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest('[data-extra-lines-trigger-id]') ||
        target?.closest('.order-extra-lines-menu-portal')
      ) {
        return;
      }
      setOpenExtraLinesSaleId(null);
    };

    const closeExtraLinesOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpenExtraLinesSaleId(null);
    };

    document.addEventListener(
      'mousedown',
      closeExtraLinesOnOutsideClick,
    );
    document.addEventListener('keydown', closeExtraLinesOnEscape);

    return () => {
      document.removeEventListener(
        'mousedown',
        closeExtraLinesOnOutsideClick,
      );
      document.removeEventListener(
        'keydown',
        closeExtraLinesOnEscape,
      );
    };
  }, [openExtraLinesSaleId]);

  useEffect(() => {
    if (!openExtraLinesSaleId) {
      setExtraLinesMenuPosition(null);
      return;
    }

    const syncExtraLinesMenuPosition = () => {
      const trigger = document.querySelector<HTMLElement>(
        `[data-extra-lines-trigger-id="${openExtraLinesSaleId}"]`,
      );
      if (!trigger) {
        setOpenExtraLinesSaleId(null);
        setExtraLinesMenuPosition(null);
        return;
      }

      setExtraLinesMenuPosition(
        computeOrderExtraLinesMenuPosition(
          trigger.getBoundingClientRect(),
        ),
      );
    };

    syncExtraLinesMenuPosition();

    const closeExtraLinesMenu = () => {
      setOpenExtraLinesSaleId(null);
    };
    const tableWrap = ordersTableWrapRef.current;

    window.addEventListener('resize', closeExtraLinesMenu);
    tableWrap?.addEventListener('scroll', closeExtraLinesMenu);

    return () => {
      window.removeEventListener('resize', closeExtraLinesMenu);
      tableWrap?.removeEventListener('scroll', closeExtraLinesMenu);
    };
  }, [activeTab, openExtraLinesSaleId]);

  const getLineItems = (sale: Sale) => {
    const sourceItems = Array.isArray(sale.lineItems)
      ? sale.lineItems
      : getDefaultLineItems(sale);
    return sourceItems.filter(
      (item) => !isRepairDevicePlaceholderLineItem(sale, item),
    );
  };

  const getPaidAmount = getSalePaidAmount;

  const openPrintDialog = (
    sale: Sale,
    lineItems = getLineItems(sale),
    paidAmount = getPaidAmount(sale),
  ) => {
    setPrintRequest({
      sale,
      lineItems,
      paidAmount,
      orderNumber: buildOrderNumber(sale),
    });
  };
  const openStatusSale = useMemo(
    () =>
      openStatusSaleId
        ? (sales.find((sale) => sale.id === openStatusSaleId) ?? null)
        : null,
    [openStatusSaleId, sales],
  );
  const openExtraLinesSale = useMemo(() => {
    if (!openExtraLinesSaleId) return null;
    return (
      paginatedOrders.find(
        (sale) => sale.id === openExtraLinesSaleId,
      ) ??
      filteredOrders.find(
        (sale) => sale.id === openExtraLinesSaleId,
      ) ??
      sales.find((sale) => sale.id === openExtraLinesSaleId) ??
      null
    );
  }, [filteredOrders, openExtraLinesSaleId, paginatedOrders, sales]);

  useEffect(() => {
    const options = statusMenuOptionsRef.current;
    if (!openStatusSale || !statusMenuPosition || !options) return;

    const handleWheel = (event: WheelEvent) => {
      event.stopPropagation();
      const { scrollTop, scrollHeight, clientHeight } = options;
      if (scrollHeight <= clientHeight) {
        event.preventDefault();
        return;
      }

      const deltaY = event.deltaY;
      const atTop = scrollTop <= 0;
      const atBottom = scrollTop + clientHeight >= scrollHeight - 1;
      if ((deltaY > 0 && atBottom) || (deltaY < 0 && atTop)) {
        event.preventDefault();
      }
    };

    options.addEventListener('wheel', handleWheel, {
      passive: false,
    });
    return () => options.removeEventListener('wheel', handleWheel);
  }, [openStatusSale, statusMenuPosition]);

  useEffect(() => {
    if (!paymentSale) return;
    const refreshedSale = sales.find(
      (item) => item.id === paymentSale.id,
    );
    if (!refreshedSale) return;
    if (refreshedSale.updatedAt !== paymentSale.updatedAt) {
      setPaymentSale(refreshedSale);
    }
  }, [paymentSale, sales]);

  useEffect(() => {
    if (!paymentSale) return;
    const remainingPayment = getRemainingPayment(
      paymentSale,
      getPaidAmount(paymentSale),
      getLineItems(paymentSale),
    );
    const normalizedRemaining = roundMoney(remainingPayment);
    const formattedRemaining = formatMoneyAmount(normalizedRemaining);
    setPaymentAmount((current) => {
      const parsedCurrent = parseMoney(current);
      if (!Number.isFinite(parsedCurrent) || parsedCurrent < 0) {
        return formattedRemaining;
      }
      if (parsedCurrent > normalizedRemaining) {
        return formattedRemaining;
      }
      return current;
    });
  }, [getPaidAmount, paymentSale]);

  const selectedSaleStatusOptions = selectedSale
    ? isRepairOrder(selectedSale)
      ? repairStatuses
      : saleStatuses
    : repairStatuses;
  const selectedSaleStatus = selectedSale
    ? normalizeOrderStatus(selectedSale.status)
    : 'new';

  const getStatus = (sale: Sale): OrderStatus =>
    normalizeOrderStatus(sale.status);

  const getOrderRemainingPayment = useCallback(
    (sale: Sale) =>
      getRemainingPayment(
        sale,
        getSalePaidAmount(sale),
        getLineItems(sale),
      ),
    [],
  );

  const hasAttachedProducts = (sale: Sale) =>
    getLineItems(sale).some((item) => item.kind === 'product');

  // Timeline / live feed is append-only on the server: workspace payloads carry
  // only the NEW entries (`timeline: [entry]`), never `[entry, ...sale.timeline]`
  // rebuilt from a possibly stale or compact copy.
  const appendTimelineEntry = (
    message: string,
    author: string = currentEmployeeName,
    kind: TimelineEntry['kind'] = 'system',
  ): TimelineEntry => ({
    id: createRuntimeId(),
    kind,
    author,
    message,
    createdAt: new Date().toISOString(),
  });

  const persistSaleWorkspaceRaw = useCallback(
    async (sale: Sale, payload: SaleWorkspaceQueuePayload) => {
      // Live feed comment: send only the new entry. The server appends it
      // atomically without a version check, so a card that is a bit stale
      // (another window just saved) does not lose the comment or revert
      // status/kind from its old copy.
      const isTimelineOnly =
        (payload.timeline?.length ?? 0) > 0 &&
        Object.entries(payload).every(
          ([key, value]) => key === 'timeline' || value === undefined,
        );
      const updatedSale = isTimelineOnly
        ? await updateSaleWorkspace(sale.id, {
            timeline: payload.timeline,
            expectedUpdatedAt: sale.updatedAt,
          })
        : await updateSaleWorkspace(sale.id, {
            kind: sale.kind,
            status: payload.status ?? normalizeOrderStatus(sale.status),
            paidAmount: payload.paidAmount,
            masterId: payload.masterId,
            issuedById: payload.issuedById,
            deviceName: payload.deviceName,
            serialNumber: payload.serialNumber,
            discount: payload.discount,
            timeline: payload.timeline,
            paymentHistory: payload.paymentHistory,
            lineItems: payload.lineItems,
            userNote: payload.userNote,
            kit: payload.kit,
            expectedUpdatedAt: sale.updatedAt,
            kanbanRank: payload.kanbanRank,
          });
      if (!isSaleResponse(updatedSale)) {
        throw new Error(
          'Unexpected sale workspace update response from API.',
        );
      }
      rememberPersistedSale(updatedSale);
      onSaleUpdate(updatedSale);
      return updatedSale;
    },
    [onSaleUpdate],
  );

  const persistSaleWorkspaceRawRef = useRef(persistSaleWorkspaceRaw);

  // 409: another window/user changed the order. Load the latest version into
  // the card (and the queue's latest snapshot) and ask the user to retry.
  const getSaleConflictMessage = useCallback(
    () =>
      t('dashboard.actions.errors.optimisticConflict', {
        entity: t('dashboard.actions.entities.sale'),
      }),
    [t],
  );
  const reloadSaleAfterConflict = useCallback(
    async (saleId: string): Promise<Sale | null> => {
      try {
        const freshSale = await getSaleById(saleId);
        if (isSaleResponse(freshSale)) {
          rememberPersistedSale(freshSale);
          onSaleUpdate(freshSale);
          return freshSale;
        }
      } catch {
        // Keep the conflict message; the next SSE refresh reloads the card.
      }
      return null;
    },
    [onSaleUpdate],
  );

  const handleWorkspaceUpdateError = useCallback(
    async (
      error: unknown,
      fallback = t('orders.messages.errors.failedUpdateStatus'),
      saleId?: string,
    ) => {
      if (isSaleConflictError(error)) {
        if (saleId) await reloadSaleAfterConflict(saleId);
        onError(getSaleConflictMessage());
        return;
      }
      onError(
        error instanceof Error && error.message
          ? error.message
          : fallback,
      );
    },
    [getSaleConflictMessage, onError, reloadSaleAfterConflict, t],
  );

  const handleWorkspaceUpdateErrorRef = useRef(
    handleWorkspaceUpdateError,
  );

  useEffect(() => {
    persistSaleWorkspaceRawRef.current = persistSaleWorkspaceRaw;
    handleWorkspaceUpdateErrorRef.current =
      handleWorkspaceUpdateError;
  }, [persistSaleWorkspaceRaw, handleWorkspaceUpdateError]);

  // Queue callbacks only read refs when async work runs, never during render.
  /* eslint-disable react-hooks/refs */
  const workspaceQueue = useMemo(
    () =>
      createSaleWorkspaceUpdateQueue({
        persist: (sale, payload) =>
          persistSaleWorkspaceRawRef.current(sale, payload),
        getLatestSale: (saleId) => latestSalesRef.current.get(saleId),
        onError: (error, fallback, saleId) =>
          handleWorkspaceUpdateErrorRef.current(error, fallback, saleId),
      }),
    [],
  );
  /* eslint-enable react-hooks/refs */

  const persistSaleWorkspace = async (
    sale: Sale,
    payload: SaleWorkspaceQueuePayload,
  ) => {
    rememberObservedSale(sale);
    return workspaceQueue.runExclusive(sale.id, async (latest) => {
      try {
        return await persistSaleWorkspaceRawRef.current(latest, payload);
      } catch (error) {
        if (isSaleConflictError(error)) {
          // Load the latest version into the card; callers show the message.
          await reloadSaleAfterConflict(sale.id);
          throw new Error(getSaleConflictMessage());
        }
        throw error;
      }
    });
  };

  const queueSaleWorkspaceUpdate = (
    sale: Sale,
    updater: SaleWorkspaceUpdater,
    fallback?: string,
  ): Promise<boolean> => {
    rememberObservedSale(sale);
    return workspaceQueue.enqueue(sale.id, updater, fallback);
  };

  const handleKanbanRankChange = async (
    updates: Array<{ saleId: string; kanbanRank: number }>,
  ) => {
    try {
      await Promise.all(
        updates.map(async ({ saleId, kanbanRank }) => {
          const sale = latestSalesRef.current.get(saleId);
          if (!sale) return;
          await persistSaleWorkspace(sale, { kanbanRank });
        }),
      );
    } catch (error) {
      handleWorkspaceUpdateError(
        error,
        t('orders.messages.errors.failedUpdateStatus'),
      );
      throw error;
    }
  };

  const updateStatus = async (sale: Sale, status: OrderStatus) => {
    try {
      if (normalizeOrderStatus(sale.status) === status) {
        setOpenStatusSaleId(null);
        return;
      }

      if (isRepairStatusChangeLockedByStock(sale, status)) {
        setWarningMessage(getStockLockedRepairStatusMessage());
        setOpenStatusSaleId(null);
        return;
      }

      const remainingPayment = getOrderRemainingPayment(sale);

      if (!isRepairOrder(sale) && status === 'returned') {
        setOpenStatusSaleId(null);
        if (
          getLineItems(sale).some((item) => item.kind === 'product')
        ) {
          await openReturnSaleModal(sale);
          return;
        }
        if (getPaidAmount(sale) > 0) {
          setWarningMessage(
            t('orders.messages.errors.refundBeforeReturned'),
          );
          return;
        }
        await persistSaleWorkspace(sale, {
          status,
          issuedById: shouldCaptureReceivedBy(sale, status)
            ? currentEmployee?.id
            : '',
          timeline: [
            appendTimelineEntry(
              buildChangedStatusTimelineMessage(
                currentEmployeeName,
                sale,
                status,
              ),
            ),
          ],
        });
        return;
      }

      if (status === 'issued' || isSalePaymentStatus(status)) {
        setOpenStatusSaleId(null);
        if (
          shouldOpenPaymentModalForStatusChange(
            status,
            remainingPayment,
          )
        ) {
          await openPaymentModal(
            sale,
            status as Extract<OrderStatus, PaymentTargetStatus>,
          );
          return;
        }

        await persistSaleWorkspace(sale, {
          status,
          issuedById: shouldCaptureReceivedBy(sale, status)
            ? currentEmployee?.id
            : '',
          timeline: [
            appendTimelineEntry(
              buildChangedStatusTimelineMessage(
                currentEmployeeName,
                sale,
                status,
              ),
            ),
          ],
        });
        return;
      }

      if (
        isClosingStatus(sale, status) &&
        hasAttachedProducts(sale) &&
        remainingPayment > 0
      ) {
        setWarningMessage(t('orders.messages.errors.shippedUnpaid'));
        setOpenStatusSaleId(null);
        return;
      }

      await persistSaleWorkspace(sale, {
        status,
        issuedById: shouldCaptureReceivedBy(sale, status)
          ? currentEmployee?.id
          : '',
        timeline: [
          appendTimelineEntry(
            buildChangedStatusTimelineMessage(
              currentEmployeeName,
              sale,
              status,
            ),
          ),
        ],
      });
      setOpenStatusSaleId(null);
    } catch (error) {
      setOpenStatusSaleId(null);
      handleWorkspaceUpdateError(error);
    }
  };

  const openSaleCard = (sale: Sale) => {
    setSelectedSaleId(sale.id);
    onSelectedSaleIdChange?.(sale.id);
    setOpenStatusSaleId(null);
    setOpenExtraLinesSaleId(null);
    window.requestAnimationFrame(() => {
      scrollDashboardMainToTop();
    });
  };

  const closeSelectedSaleCard = useCallback(() => {
    setSelectedSaleId(null);
    onSelectedSaleIdChange?.(null);
    onExternalSaleOpenHandled?.();
    setOpenStatusSaleId(null);
    setOpenExtraLinesSaleId(null);
  }, [onExternalSaleOpenHandled, onSelectedSaleIdChange]);

  useEffect(() => {
    if (!externalSelectedSaleId) return;

    setSelectedSaleId(externalSelectedSaleId);
    onSelectedSaleIdChange?.(externalSelectedSaleId);
    setOpenStatusSaleId(null);
    setOpenExtraLinesSaleId(null);
    onExternalSaleOpenHandled?.();
    window.requestAnimationFrame(() => {
      scrollDashboardMainToTop();
    });
  }, [
    externalSelectedSaleId,
    onExternalSaleOpenHandled,
    onSelectedSaleIdChange,
  ]);

  const toggleColumnVisibility = (columnKey: OrdersColumnKey) => {
    setVisibleColumns((current) => {
      const currentColumns = current[activeTab];
      const availableColumns = availableColumnsByTab[activeTab];
      const lockedColumns = lockedColumnsByTab[activeTab];

      if (
        !availableColumns.includes(columnKey) ||
        lockedColumns.includes(columnKey)
      ) {
        return current;
      }

      if (
        currentColumns.includes(columnKey) &&
        currentColumns.length === lockedColumns.length + 1
      ) {
        return current;
      }

      const nextColumns = currentColumns.includes(columnKey)
        ? currentColumns.filter((key) => key !== columnKey)
        : availableColumns.filter(
            (key) =>
              key === columnKey || currentColumns.includes(key),
          );

      return {
        ...current,
        [activeTab]: nextColumns,
      };
    });
  };

  const resetVisibleColumns = () => {
    setVisibleColumns((current) => ({
      ...current,
      [activeTab]: defaultVisibleColumns[activeTab],
    }));
    setIsColumnsMenuOpen(false);
  };

  const renderOrdersCell = (
    sale: Sale,
    columnKey: OrdersColumnKey,
  ): ReactNode => {
    const status = getStatus(sale);

    switch (columnKey) {
      case 'orderNumber': {
        const orderNumber = buildOrderNumber(sale);
        return (
          <div className='supplier-order-number-cell'>
            <button
              type='button'
              className={
                sale.isFavorite
                  ? 'supplier-order-row-star supplier-order-row-star-active'
                  : 'supplier-order-row-star'
              }
              aria-label={
                sale.isFavorite
                  ? t('orders.toolbar.unstarOrder', {
                      orderNumber,
                    })
                  : t('orders.toolbar.starOrder', {
                      orderNumber,
                    })
              }
              aria-pressed={sale.isFavorite}
              disabled={!canManageOrderFavorite(sale)}
              onClick={(event) => {
                event.stopPropagation();
                void toggleOrderFavorite(sale);
              }}
            >
              {sale.isFavorite ? '★' : '☆'}
            </button>
            <CopyableValue value={orderNumber}>
              <a
                className='order-number-button'
                href={getOrderLink(sale.id, sale.kind)}
                onClick={(event) => {
                  if (!isPlainLeftClick(event)) return;
                  event.preventDefault();
                  openSaleCard(sale);
                }}
              >
                {orderNumber}
              </a>
            </CopyableValue>
          </div>
        );
      }
      case 'manager':
        return (
          <TruncatedTextTooltip
            text={sale.manager?.name || '-'}
            className='orders-table-cell-truncate'
          />
        );
      case 'received':
        return (
          <TruncatedTextTooltip
            text={sale.issuedBy?.name || '-'}
            className='orders-table-cell-truncate'
          />
        );
      case 'status':
        return (
          <div className='order-status-menu'>
            <button
              type='button'
              className={`order-status order-status-${status}`}
              data-status-trigger-id={sale.id}
              onClick={() => {
                setOpenExtraLinesSaleId(null);
                setOpenStatusSaleId((currentId) =>
                  currentId === sale.id ? null : sale.id,
                );
              }}
            >
              {getStatusLabel(sale, status)}
            </button>
          </div>
        );
      case 'primaryItem': {
        const isRepair = isRepairOrdersTab(activeTab);
        const primarySaleItem = isRepair
          ? null
          : getSaleListPrimaryItem(sale);
        const primaryItemText = getPrimaryItemCellContent(
          sale,
          activeTab,
        );
        const primaryDeviceSerial = isRepair
          ? getPrimaryDeviceSerial(sale)
          : '';
        const saleSerialNumbers =
          getSaleListItemSerialNumbers(primarySaleItem);
        const showNameCopy = isRepair || Boolean(primarySaleItem?.name.trim());
        const extraLineCount = isRepair
          ? 0
          : getPrimaryItemExtraLineCount(sale);
        const isExtraLinesOpen = openExtraLinesSaleId === sale.id;
        const serialLabel = primaryDeviceSerial
          ? t('orders.toolbar.serialPrefix', {
              serial: primaryDeviceSerial,
            })
          : '';
        const nameButton = (
          <button
            type='button'
            className='order-device-button order-device-name-button'
            onClick={() => openSaleCard(sale)}
            title={primaryItemText}
          >
            <TruncatedTextTooltip
              text={primaryItemText}
              className='orders-table-cell-truncate'
            />
          </button>
        );
        return (
          <div className='order-device-cell'>
            {showNameCopy ? (
              <CopyableValue value={primaryItemText}>
                {nameButton}
              </CopyableValue>
            ) : (
              nameButton
            )}
            {isRepair && serialLabel ? (
              <button
                type='button'
                className='order-device-serial'
                onClick={() => openSaleCard(sale)}
                title={primaryDeviceSerial}
              >
                {serialLabel}
              </button>
            ) : null}
            {!isRepair && saleSerialNumbers.length > 0 ? (
              <small className='order-sale-serials'>
                <span>
                  {t('orders.toolbar.serialPrefix', { serial: '' })}
                </span>
                {saleSerialNumbers.map((serial, index) => (
                  <span
                    key={`${serial}-${index}`}
                    className='order-sale-serial-value'
                  >
                    <CopyableValue value={serial}>
                      <button
                        type='button'
                        className='order-device-serial'
                        onClick={() => openSaleCard(sale)}
                        aria-label={t('orders.toolbar.serialPrefix', {
                          serial,
                        })}
                        title={serial}
                      >
                        <TruncatedTextTooltip
                          text={serial}
                          className='orders-table-cell-truncate'
                        />
                      </button>
                      {index < saleSerialNumbers.length - 1 ? (
                        <span className='order-sale-serial-separator'>,</span>
                      ) : null}
                    </CopyableValue>
                    {index < saleSerialNumbers.length - 1 ? ' ' : null}
                  </span>
                ))}
              </small>
            ) : null}
            {extraLineCount > 0 ? (
              <button
                type='button'
                className='order-extra-lines'
                data-extra-lines-trigger-id={sale.id}
                aria-expanded={isExtraLinesOpen}
                aria-haspopup='listbox'
                aria-label={t('orders.toolbar.extraLinesShow')}
                onClick={(event) => {
                  event.stopPropagation();
                  setOpenStatusSaleId(null);
                  setOpenExtraLinesSaleId((currentId) =>
                    currentId === sale.id ? null : sale.id,
                  );
                }}
              >
                {t('orders.toolbar.extraLines', {
                  count: extraLineCount,
                })}
              </button>
            ) : null}
          </div>
        );
      }
      case 'price':
        return (
          <span
            className={
              hasNonCashPayment(sale) ? 'orders-money-non-cash' : ''
            }
          >
            {formatCurrency(getOrderTotal(sale, getLineItems(sale)))}
          </span>
        );
      case 'paid': {
        const remainingPayment = getRemainingPayment(
          sale,
          getPaidAmount(sale),
          getLineItems(sale),
        );
        return (
          <span
            className={
              hasNonCashPayment(sale)
                ? 'orders-money-non-cash'
                : remainingPayment > 0
                  ? 'orders-money-unpaid'
                  : ''
            }
          >
            {formatCurrency(getPaidAmount(sale))}
          </span>
        );
      }
      case 'client': {
        const clientDisplayName = getSaleClientDisplayName(sale, t);
        const isRapidSale = isRapidSaleClientLinkDisabled(sale);
        const visits =
          clientStatsMap.get(sale.client.id)?.visits ?? 0;
        const effectiveStatus = getEffectiveClientStatusLogic(
          (sale.client.status || '') as ClientStatus | '',
          visits,
        );
        return (
          <div className='orders-client-cell'>
            {isRapidSale ? (
              <CopyableValue value={clientDisplayName}>
                <span className='orders-client-rapid-sale'>
                  <TruncatedTextTooltip text={clientDisplayName} />
                </span>
              </CopyableValue>
            ) : (
              <CopyableValue value={clientDisplayName}>
                <button
                  type='button'
                  className='orders-client-link'
                  onClick={() => onOpenClientCard(sale.client.id)}
                >
                  <TruncatedTextTooltip text={clientDisplayName} />
                </button>
              </CopyableValue>
            )}
            <small>
              {!isRapidSale ? (
                <ListedPhones
                  primary={sale.client.phone}
                  matchedAdditional={
                    findFirstMatchedAdditionalPhone(
                      getSaleClientPhones(sale),
                      searchValue,
                    ) ||
                    findFirstMatchedAdditionalPhone(
                      getSaleClientPhones(sale),
                      appliedFilters.client,
                    )
                  }
                />
              ) : null}
              {!isRapidSale && effectiveStatus ? (
                <span
                  className={`client-status-badge ${getClientStatusClass(
                    effectiveStatus,
                  )}`}
                  style={{
                    backgroundColor:
                      getClientStatusColor(effectiveStatus),
                    color: 'white',
                  }}
                >
                  {t(getClientStatusLabelKey(effectiveStatus))}
                </span>
              ) : null}
            </small>
          </div>
        );
      }
      case 'term':
        if (activeTab !== 'orders') return null;
        return isUrgentRepairOrder(sale) ? (
          <span className='orders-term-urgent'>
            {t('orders.toolbar.term.urgent')}
          </span>
        ) : (
          '—'
        );
      case 'warehouse':
        return (
          <TruncatedTextTooltip
            text={getWarehouseLabel(sale)}
            className='orders-table-cell-truncate'
          />
        );
      case 'master':
        return (
          <TruncatedTextTooltip
            text={sale.master?.name || '-'}
            className='orders-table-cell-truncate'
          />
        );
      case 'createdAt':
        return (
          <TruncatedTextTooltip
            text={formatReadyDate(sale.createdAt)}
            className='orders-table-cell-truncate'
          />
        );
      case 'readyDate':
        return (
          <TruncatedTextTooltip
            text={formatReadyDate(getRepairCompletionDate(sale))}
            className='orders-table-cell-truncate'
          />
        );
      default:
        return null;
    }
  };

  const addComment = (sale: Sale, comment: string) => {
    const normalizedComment = comment.trim();
    if (!normalizedComment) return;
    queueSaleWorkspaceUpdate(sale, () => ({
      timeline: [
        appendTimelineEntry(
          normalizedComment,
          currentEmployeeName,
          'manual',
        ),
      ],
    }));
  };

  const updateDiscount = (
    sale: Sale,
    discount: { mode: 'percent' | 'amount'; value: number },
  ) => {
    if (
      !isOrderEditableStatus(sale, normalizeOrderStatus(sale.status))
    ) {
      onError(t('orders.messages.errors.statusBlocksEdit'));
      return;
    }
    const normalizedValue =
      Number.isFinite(discount.value) && discount.value > 0
        ? Math.round(discount.value * 100) / 100
        : 0;
    const currentDiscount = getDiscount(sale);
    if (
      currentDiscount.mode === discount.mode &&
      currentDiscount.value === normalizedValue
    ) {
      return;
    }

    // Optimistic UI update so the modal badge/mode flips immediately.
    setPaymentSale((current) =>
      current && current.id === sale.id
        ? {
            ...current,
            discount: {
              mode: discount.mode,
              value: normalizedValue,
            },
          }
        : current,
    );

    const nextDiscount = {
      mode: discount.mode,
      value: normalizedValue,
    } as const;
    queueSaleWorkspaceUpdate(sale, (latest) => {
      const latestDiscount = getDiscount(latest);
      if (
        latestDiscount.mode === nextDiscount.mode &&
        latestDiscount.value === nextDiscount.value
      ) {
        return null;
      }
      const lineItems = getLineItems(latest);
      const discountedTotal = Math.max(
        getOrderTotal(
          {
            ...latest,
            discount: nextDiscount,
          },
          lineItems,
        ),
        0,
      );
      const nextPaidAmount = Math.min(
        getPaidAmount(latest),
        discountedTotal,
      );
      const reopenedStatus = getReopenedSaleStatusForLineItems(
        latest,
        lineItems,
        nextPaidAmount,
        nextDiscount,
      );
      return {
        ...(reopenedStatus ? { status: reopenedStatus } : {}),
        paidAmount: nextPaidAmount,
        discount: nextDiscount,
      };
    });
  };

  const openPaymentModal = useCallback(
    async (
      sale: Sale,
      targetStatus: PaymentTargetStatus = 'issued',
    ) => {
      if (!canPaySaleItem(sale)) {
        onError(
          t('orders.messages.errors.noAcceptPaymentPermission'),
        );
        return;
      }
      const remainingPayment = getOrderRemainingPayment(sale);

      setPaymentSale(sale);
      setPaymentTargetStatus(targetStatus);
      setPaymentAmount(formatMoneyAmount(remainingPayment));
      const initialMethod = getLatestDepositPaymentMethod(sale) ?? 'cash';
      setIsPaymentModalLoading(true);

      try {
        const cashboxData = await getCashboxes();
        const isOwner = currentEmployee?.role === 'owner';
        const allowedIds = currentEmployee?.allowedCashboxIds ?? [];
        const accessibleCashboxes = isOwner
          ? cashboxData
          : cashboxData.filter((c) => allowedIds.includes(c.id));
        setCashboxes(accessibleCashboxes);
        const nonCashOptions = accessibleCashboxes.filter((c) => c.isNonCash);
        if (initialMethod === 'non-cash' && nonCashOptions.length > 0) {
          setPaymentMethod('non-cash');
          setSelectedCashboxId(nonCashOptions[0].id);
        } else {
          setPaymentMethod('cash');
          setSelectedCashboxId(
            accessibleCashboxes.find((cashbox) => cashbox.isDefault)?.id ??
              accessibleCashboxes[0]?.id ??
              '',
          );
        }
      } catch (error) {
        onError(
          error instanceof Error
            ? error.message
            : t('orders.messages.errors.failedLoadCashboxes'),
        );
        setPaymentSale(null);
      } finally {
        setIsPaymentModalLoading(false);
      }
    },
    [
      canPaySaleItem,
      currentEmployee?.allowedCashboxIds,
      currentEmployee?.role,
      getOrderRemainingPayment,
      onError,
      t,
    ],
  );

  const handlePaymentMethodChange = useCallback(
    (method: PaymentMethod) => {
      if (method === 'non-cash') {
        const nonCashOptions = cashboxes.filter((c) => c.isNonCash);
        if (nonCashOptions.length === 0) {
          onError(t('orders.messages.errors.noNonCashCashbox'));
          return;
        }
        setPaymentMethod('non-cash');
        setSelectedCashboxId(nonCashOptions[0].id);
      } else {
        setPaymentMethod('cash');
        const defaultCashbox =
          cashboxes.find((c) => c.isDefault) ?? cashboxes[0];
        if (defaultCashbox) setSelectedCashboxId(defaultCashbox.id);
      }
    },
    [cashboxes, onError, t],
  );

  useEffect(() => {
    if (!pendingPaymentSale) return;

    void (async () => {
      await openPaymentModal(pendingPaymentSale, 'issued');
      onPendingPaymentSaleHandled?.();
    })();
  }, [
    onPendingPaymentSaleHandled,
    openPaymentModal,
    pendingPaymentSale,
  ]);

  const openRefundModal = async (sale: Sale) => {
    if (!canCreateFinanceWithdraw) {
      onError(t('orders.messages.errors.noRefundPermission'));
      return;
    }
    const currentStatus = normalizeOrderStatus(sale.status);
    if (!canRefundFromStatus(sale, currentStatus)) {
      onError(t('orders.messages.errors.refundUnavailableStatuses'));
      return;
    }

    if (getPaidAmount(sale) <= 0) {
      onError(t('orders.messages.errors.noPaidForRefund'));
      return;
    }

    const paymentHistory = sale.paymentHistory ?? [];
    const lastDepositCashboxId =
      paymentHistory.find((entry) => entry.type === 'deposit')
        ?.cashboxId ?? '';

    setRefundSale(sale);
    setRefundAmount(String(getPaidAmount(sale)));
    setIsRefundModalLoading(true);

    try {
      const cashboxData = await getCashboxes();
      const isOwner = currentEmployee?.role === 'owner';
      const allowedIds = currentEmployee?.allowedCashboxIds ?? [];
      const accessibleCashboxes = isOwner
        ? cashboxData
        : cashboxData.filter((c) => allowedIds.includes(c.id));
      setCashboxes(accessibleCashboxes);
      const matchedLastDeposit = accessibleCashboxes.some(
        (c) => c.id === lastDepositCashboxId,
      )
        ? lastDepositCashboxId
        : '';
      setSelectedRefundCashboxId(
        matchedLastDeposit ||
          accessibleCashboxes.find((cashbox) => cashbox.isDefault)?.id ||
          accessibleCashboxes[0]?.id ||
          '',
      );
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedLoadCashboxes'),
      );
      setRefundSale(null);
    } finally {
      setIsRefundModalLoading(false);
    }
  };

  const openReturnLineItemModal = async (
    sale: Sale,
    item: OrderLineItem,
  ) => {
    if (item.kind !== 'product') {
      onError(t('orders.messages.errors.onlyProductsToWarehouse'));
      return;
    }
    const saleStatus = normalizeOrderStatus(sale.status);
    const normalizedSerials = Array.from(
      new Set(
        (item.serialNumbers ?? [])
          .map((serial) => String(serial ?? '').trim().toUpperCase())
          .filter(Boolean),
      ),
    );
    const hasBoundSerials = normalizedSerials.length > 0;
    const isIssuedSaleStatus =
      !isRepairOrder(sale) && saleStatus === 'issued';
    const isRepairFinalStockStatus =
      isRepairOrder(sale) &&
      stockLockedRepairStatuses.has(saleStatus as RepairStatus);
    const canReturnShippedProduct =
      (isIssuedSaleStatus || isRepairFinalStockStatus) &&
      hasBoundSerials;
    const canEditAndRemove =
      isOrderEditableStatus(sale, saleStatus) &&
      getPaidAmount(sale) <= 0 &&
      !hasBoundSerials;

    if (!canReturnShippedProduct && !canEditAndRemove) {
      onError(t('orders.messages.errors.cannotReturnFromStatus'));
      return;
    }

    if (
      (isIssuedSaleStatus || isRepairFinalStockStatus) &&
      !hasBoundSerials
    ) {
      onError(t('orders.messages.errors.bindSerialBeforeReturn'));
      return;
    }

    const saleLineItems = getLineItems(sale);
    const itemRefundableTotal = getLineItemRefundableAmount(
      sale,
      item,
      saleLineItems,
    );
    const currentPaidAmount = getPaidAmount(sale);
    const maxPaidAfterReturn = Math.max(
      getOrderTotal(sale, saleLineItems) - itemRefundableTotal,
      0,
    );
    const activeWarehouses = warehouses.filter((w) => w.isActive);
    const initialWarehouse =
      activeWarehouses[0]?.name ??
      warehouses[0]?.name ??
      t('orders.columns.serviceCenter');

    if (
      isIssuedSaleStatus &&
      hasBoundSerials &&
      currentPaidAmount > 0 &&
      currentPaidAmount > maxPaidAfterReturn
    ) {
      if (!canCreateFinanceWithdraw) {
        onError(t('orders.messages.errors.noRefundPermission'));
        return;
      }
      const initialMaxRefund = getSerialSelectionMaxRefund(
        sale,
        item,
        saleLineItems,
        normalizedSerials.length,
        currentPaidAmount,
      );
      if (initialMaxRefund <= 0) {
        setReturnSale(sale);
        setReturnLineItem(item);
        setReturnWarehouse(initialWarehouse);
        setIsReturnModalLoading(false);
        return;
      }
      const lastDepositCashboxId =
        (sale.paymentHistory ?? []).find(
          (entry) => entry.type === 'deposit',
        )?.cashboxId ?? '';

      setSerialReturnSale(sale);
      setSerialReturnLineItem(item);
      setSerialReturnSerials(normalizedSerials);
      setSerialReturnAmount(String(initialMaxRefund));
      setReturnWarehouse(initialWarehouse);
      setIsSerialReturnModalLoading(true);

      try {
        const cashboxData = await getCashboxes();
        const isOwner = currentEmployee?.role === 'owner';
        const allowedIds = currentEmployee?.allowedCashboxIds ?? [];
        const accessibleCashboxes = isOwner
          ? cashboxData
          : cashboxData.filter((c) => allowedIds.includes(c.id));
        setCashboxes(accessibleCashboxes);
        const matchedLastDeposit = accessibleCashboxes.some(
          (c) => c.id === lastDepositCashboxId,
        )
          ? lastDepositCashboxId
          : '';
        setSelectedRefundCashboxId(
          matchedLastDeposit ||
            accessibleCashboxes.find((cashbox) => cashbox.isDefault)?.id ||
            accessibleCashboxes[0]?.id ||
            '',
        );
      } catch (error) {
        onError(
          error instanceof Error
            ? error.message
            : t('orders.messages.errors.failedLoadCashboxes'),
        );
        setSerialReturnSale(null);
        setSerialReturnLineItem(null);
      } finally {
        setIsSerialReturnModalLoading(false);
      }
      return;
    }

    if (currentPaidAmount > maxPaidAfterReturn) {
      onError(
        t('orders.messages.errors.refundBeforeLineReturn', {
          amount: formatCurrency(itemRefundableTotal),
          name: item.name,
        }),
      );
      return;
    }

    setReturnSale(sale);
    setReturnLineItem(item);
    setReturnWarehouse(initialWarehouse);
    setIsReturnModalLoading(false);
  };

  const openReturnSaleModal = async (sale: Sale) => {
    if (!canCreateFinanceWithdraw) {
      onError(t('orders.messages.errors.noRefundPermission'));
      return;
    }
    const lastDepositCashboxId =
      (sale.paymentHistory ?? []).find(
        (entry) => entry.type === 'deposit',
      )?.cashboxId ?? '';
    const lineItems = getLineItems(sale);
    const productTotal = getLineItemsTotal(
      lineItems.filter((item) => item.kind === 'product'),
    );
    const paidAmount = getPaidAmount(sale);
    const goodsOnlyAmount = Math.max(0, Math.min(productTotal, paidAmount));

    if (productTotal <= 0) {
      onError(t('orders.messages.errors.noProductsToReturn'));
      return;
    }

    if (paidAmount <= 0) {
      onError(t('orders.messages.errors.cannotReturnUnpaid'));
      return;
    }

    const activeWarehouses = warehouses.filter((w) => w.isActive);
    const initialWarehouse =
      activeWarehouses[0]?.name ??
      warehouses[0]?.name ??
      t('orders.columns.serviceCenter');

    setFullReturnSale(sale);
    setReturnRefundAmount(
      String(Math.round(goodsOnlyAmount * 100) / 100),
    );
    setReturnWarehouse(initialWarehouse);
    setIsFullReturnModalLoading(true);

    try {
      const cashboxData = await getCashboxes();
      setCashboxes(cashboxData);
      setSelectedRefundCashboxId(
        lastDepositCashboxId ||
          cashboxData.find((cashbox) => cashbox.isDefault)?.id ||
          cashboxData[0]?.id ||
          '',
      );
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedLoadCashboxes'),
      );
      setFullReturnSale(null);
    } finally {
      setIsFullReturnModalLoading(false);
    }
  };

  const addLineItem = (
    sale: Sale,
    item: Omit<OrderLineItem, 'id'>,
  ): Promise<boolean> => {
    if (
      !isOrderEditableStatus(sale, normalizeOrderStatus(sale.status))
    ) {
      onError(t('orders.messages.errors.statusBlocksEdit'));
      return Promise.resolve(false);
    }
    const nextItem = {
      ...item,
      quantity:
        item.kind === 'product' &&
        (item.serialNumbers ?? []).length > 0
          ? 1
          : item.quantity,
      id: createRuntimeId(),
    };
    // Resolves false when the save failed (e.g. 409) so the add-row keeps
    // the typed values instead of silently dropping them.
    return queueSaleWorkspaceUpdate(sale, (latest) => {
      const nextLineItems = [...getLineItems(latest), nextItem];
      const reopenedStatus = getReopenedSaleStatusForLineItems(
        latest,
        nextLineItems,
      );
      return {
        ...(reopenedStatus ? { status: reopenedStatus } : {}),
        lineItems: nextLineItems,
        timeline: [
          appendTimelineEntry(
            buildAddedItemTimelineMessage(
              currentEmployeeName,
              item.kind,
              item.name,
            ),
          ),
        ],
      };
    });
  };

  const removeLineItem = (
    sale: Sale,
    itemId: string,
    itemIndex?: number,
  ): Promise<boolean> => {
    const currentItems = getLineItems(sale);
    const removedItem =
      currentItems.find((item) => item.id === itemId) ??
      (itemIndex !== undefined ? currentItems[itemIndex] : undefined);
    if (!removedItem) return Promise.resolve(false);
    const paidAmount = getPaidAmount(sale);
    if (
      !canRemoveLineItemAfterPayment(
        currentItems,
        itemId,
        itemIndex,
        paidAmount,
        getDiscount(sale),
      )
    ) {
      onError(t('orders.messages.errors.refundBeforeRemoveLine'));
      return Promise.resolve(false);
    }
    if (
      !isOrderEditableStatus(sale, normalizeOrderStatus(sale.status))
    ) {
      onError(t('orders.messages.errors.statusBlocksRemoval'));
      return Promise.resolve(false);
    }
    return queueSaleWorkspaceUpdate(sale, (latest) => {
      const latestItems = getLineItems(latest);
      const latestRemovedItem =
        latestItems.find((item) => item.id === itemId) ??
        (itemIndex !== undefined
          ? latestItems[itemIndex]
          : undefined);
      if (!latestRemovedItem) return null;
      const latestPaidAmount = getPaidAmount(latest);
      if (
        !canRemoveLineItemAfterPayment(
          latestItems,
          itemId,
          itemIndex,
          latestPaidAmount,
          getDiscount(latest),
        )
      ) {
        onError(t('orders.messages.errors.refundBeforeRemoveLine'));
        return null;
      }
      if (
        !isOrderEditableStatus(latest, normalizeOrderStatus(latest.status))
      ) {
        onError(t('orders.messages.errors.statusBlocksRemoval'));
        return null;
      }
      const nextItems = removeLineItemsById(
        latestItems,
        itemId,
        itemIndex,
      );
      if (nextItems.length === 0) {
        return {
          lineItems: [],
          paidAmount: latestPaidAmount,
        };
      }
      return {
        lineItems: nextItems,
        paidAmount: latestPaidAmount,
        timeline: [
          appendTimelineEntry(
            latestRemovedItem.kind === 'product'
              ? buildRemovedProductTimelineMessage(
                  currentEmployeeName,
                  latestRemovedItem.name,
                )
              : buildRemovedServiceTimelineMessage(
                  currentEmployeeName,
                  latestRemovedItem.name,
                ),
          ),
        ],
      };
    });
  };

  const replaceLineItem = async (
    sale: Sale,
    itemId: string,
    itemIndex: number | undefined,
    items: Array<Omit<OrderLineItem, 'id'>>,
  ): Promise<boolean> => {
    if (
      !isOrderEditableStatus(sale, normalizeOrderStatus(sale.status))
    ) {
      onError(t('orders.messages.errors.statusBlocksEdit'));
      return false;
    }
    const currentItems = getLineItems(sale);
    const replacedItem =
      currentItems.find((item) => item.id === itemId) ??
      (itemIndex !== undefined ? currentItems[itemIndex] : undefined);
    if (!replacedItem || items.length === 0) return false;

    return queueSaleWorkspaceUpdate(sale, (latest) => {
      if (
        !isOrderEditableStatus(
          latest,
          normalizeOrderStatus(latest.status),
        )
      ) {
        onError(t('orders.messages.errors.statusBlocksEdit'));
        return null;
      }
      const latestItems = getLineItems(latest);
      const latestReplacedItem =
        latestItems.find((item) => item.id === itemId) ??
        (itemIndex !== undefined
          ? latestItems[itemIndex]
          : undefined);
      if (!latestReplacedItem || items.length === 0) return null;
      const latestHasMatchingId = latestItems.some(
        (item) => item.id === itemId,
      );
      const latestNextItems = latestItems.flatMap((item, index) => {
        const shouldReplace =
          item.id === itemId ||
          (!latestHasMatchingId &&
            itemIndex !== undefined &&
            itemIndex === index);
        if (!shouldReplace) return [item];
        return items.map((nextItem) => ({
          ...nextItem,
          id: createRuntimeId(),
        }));
      });
      const reopenedStatus = getReopenedSaleStatusForLineItems(
        latest,
        latestNextItems,
      );
      return {
        ...(reopenedStatus ? { status: reopenedStatus } : {}),
        lineItems: latestNextItems,
        timeline: [
          appendTimelineEntry(
            buildBoundSerialsTimelineMessage(
              currentEmployeeName,
              latestReplacedItem.name,
            ),
          ),
        ],
      };
    });
  };

  const updateLineItem = async (
    sale: Sale,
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
        | 'costMethod'
        | 'recordedMinutes'
        | 'fixedCost'
        | 'hourlyCost'
        | 'directExpenses'
        | 'unitCostOverride'
      >
    >,
  ): Promise<boolean> => {
    const currentItem =
      getLineItems(sale).find((item) => item.id === itemId) ??
      (itemIndex !== undefined
        ? getLineItems(sale)[itemIndex]
        : undefined);
    if (
      currentItem?.kind === 'product' &&
      (currentItem.serialNumbers ?? []).length > 0 &&
      patch.quantity !== undefined &&
      patch.quantity !== 1
    ) {
      onError(t('orders.messages.errors.oneSerialPerLine'));
      return false;
    }
    if (
      !isOrderEditableStatus(sale, normalizeOrderStatus(sale.status))
    ) {
      onError(t('orders.messages.errors.statusBlocksEdit'));
      return false;
    }
    return queueSaleWorkspaceUpdate(sale, (latest) => {
      if (
        !isOrderEditableStatus(
          latest,
          normalizeOrderStatus(latest.status),
        )
      ) {
        onError(t('orders.messages.errors.statusBlocksEdit'));
        return null;
      }
      const currentItems = getLineItems(latest);
      const latestItem =
        currentItems.find((item) => item.id === itemId) ??
        (itemIndex !== undefined
          ? currentItems[itemIndex]
          : undefined);
      if (
        latestItem?.kind === 'product' &&
        (latestItem.serialNumbers ?? []).length > 0 &&
        patch.quantity !== undefined &&
        patch.quantity !== 1
      ) {
        onError(t('orders.messages.errors.oneSerialPerLine'));
        return null;
      }
      const nextItems = patchLineItemsById(
        currentItems,
        itemId,
        itemIndex,
        patch,
      );
      const reopenedStatus = getReopenedSaleStatusForLineItems(
        latest,
        nextItems,
      );
      return {
        ...(reopenedStatus ? { status: reopenedStatus } : {}),
        lineItems: nextItems,
      };
    });
  };

  const setIssuedStatus = (status: PaymentTargetStatus = 'issued') =>
    status;

  const acceptPayment = async (action: PaymentAction) => {
    if (
      !paymentSale ||
      (action !== 'issueWithoutPayment' && !selectedCashboxId)
    )
      return;
    if (
      action !== 'issueWithoutPayment' &&
      !canPaySaleItem(paymentSale)
    ) {
      onError(t('orders.messages.errors.noAcceptPaymentPermission'));
      return;
    }

    const currentPaidAmount = getPaidAmount(paymentSale);
    const currentLineItems = getLineItems(paymentSale);
    const currentPaymentRemaining = roundMoney(
      getRemainingPayment(
        paymentSale,
        currentPaidAmount,
        currentLineItems,
      ),
    );
    const normalizedAmount = parseMoney(paymentAmount);
    const nextPaymentRemaining = Math.max(
      roundMoney(
        currentPaymentRemaining -
          (action === 'issueWithoutPayment' ? 0 : normalizedAmount),
      ),
      0,
    );

    if (
      action !== 'issueWithoutPayment' &&
      (!Number.isFinite(normalizedAmount) ||
        normalizedAmount <= 0 ||
        normalizedAmount > currentPaymentRemaining)
    ) {
      onError(t('orders.messages.errors.paymentExceedsBalance'));
      return;
    }

    if (
      action === 'issueWithoutPayment' &&
      !isRepairOrder(paymentSale) &&
      paymentTargetStatus === 'issued' &&
      currentPaymentRemaining > 0
    ) {
      onError(t('orders.messages.errors.issuedRequiresPayment'));
      return;
    }

    if (
      (action === 'depositAndIssue' ||
        action === 'issueWithoutPayment') &&
      isRepairStatusChangeLockedByStock(
        paymentSale,
        paymentTargetStatus,
      )
    ) {
      onError(getStockLockedRepairStatusMessage());
      return;
    }

    if (
      (action === 'depositAndIssue' ||
        action === 'issueWithoutPayment') &&
      hasAttachedProducts(paymentSale) &&
      paymentTargetStatus !== 'paid' &&
      nextPaymentRemaining > 0
    ) {
      setWarningMessage(
        isRepairOrder(paymentSale)
          ? t('orders.payment.repairProductsNeedFullPayment')
          : t('orders.messages.errors.shippedUnpaid'),
      );
      return;
    }

    setIsPaymentSaving(true);

    try {
      const targetStatus = setIssuedStatus(paymentTargetStatus);
      const updatedSale = await acceptSalePaymentRequest(
        paymentSale.id,
        {
          cashboxId:
            action === 'issueWithoutPayment'
              ? undefined
              : selectedCashboxId,
          amount: String(normalizedAmount),
          paymentMethod,
          action,
          targetStatus,
          author: currentEmployeeName,
          expectedUpdatedAt: paymentSale.updatedAt,
          issuedById: shouldCaptureReceivedBy(
            paymentSale,
            targetStatus,
          )
            ? currentEmployee?.id
            : '',
        },
      );
      setPaymentSale(null);
      onSaleUpdate(updatedSale);
      if (action !== 'issueWithoutPayment') {
        setCashboxes(await getCashboxes());
        window.dispatchEvent(
          new CustomEvent('project-goods:finance-updated'),
        );
      }

      onSuccess(
        action === 'deposit'
          ? t('orders.messages.success.paymentAccepted')
          : paymentTargetStatus === 'paid'
            ? t('orders.messages.success.markedPaid')
            : paymentTargetStatus === 'issuedWithoutRepair'
              ? t('orders.messages.success.issuedWithoutRepair')
              : t('orders.messages.success.issued'),
      );
      if (
        action === 'depositAndIssue' ||
        action === 'issueWithoutPayment'
      ) {
        closeSelectedSaleCard();
      }
    } catch (error) {
      if (isSaleConflictError(error)) {
        // Order changed in another window: no money was booked; reload it.
        const fresh = await reloadSaleAfterConflict(paymentSale.id);
        if (fresh) {
          setPaymentSale(fresh);
        }
        onError(getSaleConflictMessage());
        return;
      }
      onError(
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedAcceptPayment'),
      );
    } finally {
      setIsPaymentSaving(false);
    }
  };

  const refundPayment = async () => {
    if (!refundSale || !selectedRefundCashboxId) return;
    if (!canCreateFinanceWithdraw) {
      onError(t('orders.messages.errors.noRefundPermission'));
      return;
    }
    const currentStatus = normalizeOrderStatus(refundSale.status);
    if (!canRefundFromStatus(refundSale, currentStatus)) {
      onError(t('orders.messages.errors.refundUnavailableStatuses'));
      return;
    }

    const currentPaidAmount = getPaidAmount(refundSale);
    const normalizedAmount = parseMoney(refundAmount);

    if (
      !Number.isFinite(normalizedAmount) ||
      normalizedAmount <= 0 ||
      normalizedAmount > currentPaidAmount
    ) {
      onError(t('orders.messages.errors.refundExceedsPaid'));
      return;
    }

    setIsRefundSaving(true);

    try {
      const updatedSale = await refundSalePaymentRequest(
        refundSale.id,
        {
          cashboxId: selectedRefundCashboxId,
          amount: String(normalizedAmount),
          author: currentEmployeeName,
          expectedUpdatedAt: refundSale.updatedAt,
          issuedById: shouldCaptureReceivedBy(
            refundSale,
            currentStatus,
          )
            ? (currentEmployee?.id ?? '')
            : '',
        },
      );
      onSaleUpdate(updatedSale);
      setCashboxes(await getCashboxes());
      window.dispatchEvent(
        new CustomEvent('project-goods:finance-updated'),
      );
      onSuccess(t('orders.messages.success.refundCompleted'));
      setRefundSale(null);
    } catch (error) {
      if (isSaleConflictError(error)) {
        const fresh = await reloadSaleAfterConflict(refundSale.id);
        if (fresh) {
          setRefundSale(fresh);
        }
        onError(getSaleConflictMessage());
        return;
      }
      onError(
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedUpdateStatus'),
      );
    } finally {
      setIsRefundSaving(false);
    }
  };

  const returnLineItemToStock = async () => {
    if (!returnSale || !returnLineItem) return;
    if (!returnWarehouse.trim()) {
      onError(t('orders.messages.errors.warehouseRequired'));
      return;
    }

    setIsReturnSaving(true);

    try {
      const updatedSale = await returnSaleLineItemToStock(
        returnSale.id,
        {
          lineItemId: returnLineItem.id,
          warehouse: returnWarehouse,
          author: currentEmployeeName,
          expectedUpdatedAt: returnSale.updatedAt,
        },
      );

      onSaleUpdate(updatedSale);
      onSuccess(t('orders.messages.success.productReturned'));
      setReturnSale(null);
      setReturnLineItem(null);
    } catch (error) {
      if (isSaleConflictError(error)) {
        await reloadSaleAfterConflict(returnSale.id);
        onError(getSaleConflictMessage());
        setReturnSale(null);
        setReturnLineItem(null);
        return;
      }
      onError(
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedReturnProduct'),
      );
    } finally {
      setIsReturnSaving(false);
    }
  };

  const toggleSerialReturnSerial = (serial: string) => {
    const normalized = String(serial ?? '').trim().toUpperCase();
    if (!normalized || !serialReturnSale || !serialReturnLineItem) return;
    setSerialReturnSerials((current) => {
      const exists = current.includes(normalized);
      if (exists && current.length <= 1) return current;
      const next = exists
        ? current.filter((item) => item !== normalized)
        : [...current, normalized];
      const saleLineItems = getLineItems(serialReturnSale);
      const paidAmount = getPaidAmount(serialReturnSale);
      const previousMax = getSerialSelectionMaxRefund(
        serialReturnSale,
        serialReturnLineItem,
        saleLineItems,
        current.length,
        paidAmount,
      );
      const nextMax = getSerialSelectionMaxRefund(
        serialReturnSale,
        serialReturnLineItem,
        saleLineItems,
        next.length,
        paidAmount,
      );
      const parsedCurrent = parseMoney(serialReturnAmount);
      if (
        Number.isFinite(parsedCurrent) &&
        Math.abs(parsedCurrent - previousMax) < 0.005
      ) {
        setSerialReturnAmount(String(nextMax));
      }
      return next;
    });
  };

  const returnLineItemBySerials = async () => {
    if (!serialReturnSale || !serialReturnLineItem || !selectedRefundCashboxId) {
      return;
    }
    if (!canCreateFinanceWithdraw) {
      onError(t('orders.messages.errors.noRefundPermission'));
      return;
    }
    if (!returnWarehouse.trim()) {
      onError(t('orders.messages.errors.warehouseRequired'));
      return;
    }

    const saleLineItems = getLineItems(serialReturnSale);
    const paidAmount = getPaidAmount(serialReturnSale);
    const maxRefund = getSerialSelectionMaxRefund(
      serialReturnSale,
      serialReturnLineItem,
      saleLineItems,
      serialReturnSerials.length,
      paidAmount,
    );
    const refundAmountValue = parseMoney(serialReturnAmount);
    if (
      serialReturnSerials.length === 0 ||
      !Number.isFinite(refundAmountValue) ||
      refundAmountValue <= 0 ||
      refundAmountValue > maxRefund
    ) {
      onError(t('orders.messages.errors.invalidReturnRefund'));
      return;
    }

    setIsSerialReturnSaving(true);

    try {
      const updatedSale = await returnSaleLineItemBySerials(
        serialReturnSale.id,
        {
          lineItemId: serialReturnLineItem.id,
          serialNumbers: serialReturnSerials,
          cashboxId: selectedRefundCashboxId,
          refundAmount: String(refundAmountValue),
          warehouse: returnWarehouse,
          author: currentEmployeeName,
          expectedUpdatedAt: serialReturnSale.updatedAt,
        },
      );
      rememberPersistedSale(updatedSale);
      onSaleUpdate(updatedSale);
      setCashboxes(await getCashboxes());
      window.dispatchEvent(
        new CustomEvent('project-goods:finance-updated'),
      );
      onSuccess(t('orders.messages.success.productReturned'));
      setSerialReturnSale(null);
      setSerialReturnLineItem(null);
    } catch (error) {
      if (isSaleConflictError(error)) {
        await reloadSaleAfterConflict(serialReturnSale.id);
        onError(getSaleConflictMessage());
        setSerialReturnSale(null);
        setSerialReturnLineItem(null);
        return;
      }
      onError(
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedReturnProduct'),
      );
    } finally {
      setIsSerialReturnSaving(false);
    }
  };

  const returnFullSaleToStock = async () => {
    if (!fullReturnSale || !selectedRefundCashboxId) return;
    if (!canCreateFinanceWithdraw) {
      onError(t('orders.messages.errors.noRefundPermission'));
      return;
    }

    const refundAmountValue = parseMoney(returnRefundAmount);
    const paidAmount = getPaidAmount(fullReturnSale);

    if (
      !Number.isFinite(refundAmountValue) ||
      refundAmountValue <= 0 ||
      refundAmountValue > paidAmount ||
      !returnWarehouse.trim()
    ) {
      onError(t('orders.messages.errors.invalidReturnRefund'));
      return;
    }

    setIsFullReturnSaving(true);

    try {
      const updatedSale = await returnSaleRequest(fullReturnSale.id, {
        cashboxId: selectedRefundCashboxId,
        refundAmount: String(refundAmountValue),
        warehouse: returnWarehouse,
        author: currentEmployeeName,
        expectedUpdatedAt: fullReturnSale.updatedAt,
      });
      onSaleUpdate(updatedSale);
      setCashboxes(await getCashboxes());
      window.dispatchEvent(
        new CustomEvent('project-goods:finance-updated'),
      );
      onSuccess(t('orders.messages.success.saleReturned'));
      setFullReturnSale(null);
    } catch (error) {
      if (isSaleConflictError(error)) {
        await reloadSaleAfterConflict(fullReturnSale.id);
        onError(getSaleConflictMessage());
        setFullReturnSale(null);
        return;
      }
      onError(
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedReturnSale'),
      );
    } finally {
      setIsFullReturnSaving(false);
    }
  };

  const saveOrderMainInfo = async (
    sale: Sale,
    payload: {
      deviceName: string;
      serialNumber: string;
      masterId: string;
      status: OrderStatus;
    },
  ) => {
    try {
      if (isRepairStatusChangeLockedByStock(sale, payload.status)) {
        const message = getStockLockedRepairStatusMessage();
        onError(message);
        throw new Error(message);
      }
      const lineItems = getLineItems(sale);
      const remainingPayment = getRemainingPayment(
        sale,
        getPaidAmount(sale),
        lineItems,
      );
      if (
        shouldOpenPaymentModalForStatusChange(
          payload.status,
          remainingPayment,
        )
      ) {
        const currentStatus = normalizeOrderStatus(sale.status);
        const deviceChanged =
          payload.deviceName.trim() !==
            getPrimaryDeviceName(sale).trim() ||
          payload.serialNumber.trim().toUpperCase() !==
            getPrimaryDeviceSerial(sale).trim().toUpperCase() ||
          payload.masterId !== (sale.master?.id ?? '');
        let latest = sale;
        if (deviceChanged) {
          latest = await persistSaleWorkspace(sale, {
            status: currentStatus,
            masterId: payload.masterId,
            deviceName: payload.deviceName,
            serialNumber: payload.serialNumber,
            timeline: [
              appendTimelineEntry(
                buildUpdatedMainInfoTimelineMessage(
                  currentEmployeeName,
                ),
              ),
            ],
          });
          onSuccess(t('orders.messages.success.mainInfoUpdated'));
        }
        await openPaymentModal(
          latest,
          payload.status as PaymentTargetStatus,
        );
        return;
      }
      if (
        !isRepairOrder(sale) &&
        payload.status === 'returned' &&
        hasSaleReturnObligations(sale, lineItems)
      ) {
        if (lineItems.some((item) => item.kind === 'product')) {
          await openReturnSaleModal(sale);
        } else {
          const message = t(
            'orders.messages.errors.refundBeforeReturned',
          );
          onError(message);
          throw new Error(message);
        }
        return;
      }

      const timeline = [
        appendTimelineEntry(
          buildUpdatedMainInfoTimelineMessage(currentEmployeeName),
        ),
      ];
      const shouldAssignIssuedBy = shouldCaptureReceivedBy(
        sale,
        payload.status,
      );
      await persistSaleWorkspace(sale, {
        status: payload.status,
        masterId: payload.masterId,
        deviceName: payload.deviceName,
        serialNumber: payload.serialNumber,
        issuedById:
          shouldAssignIssuedBy && currentEmployee?.id
            ? currentEmployee.id
            : '',
        timeline,
      });

      onSuccess(t('orders.messages.success.mainInfoUpdated'));
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedSaveMainInfo');
      onError(message);
      throw error instanceof Error ? error : new Error(message);
    }
  };

  const saveOrderKit = async (sale: Sale, kit: string[], change: SaleKitChange) => {
    const previousKit = getSaleKit(sale);
    const nextKit = normalizeSaleKit(kit);
    if (areSaleKitsEqual(previousKit, nextKit) || change.items.length === 0) {
      return;
    }
    try {
      const timeline = [
        appendTimelineEntry(
          buildKitChangeTimelineMessage(currentEmployeeName, change),
        ),
      ];
      await persistSaleWorkspace(sale, { kit: nextKit, timeline });
      onSuccess(t('orders.messages.success.kitUpdated'));
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : t('orders.messages.errors.failedSaveKit');
      onError(message);
      throw error instanceof Error ? error : new Error(message);
    }
  };

  const saveOrderUserNote = async (sale: Sale, userNote: string) => {
    try {
      const normalizedUserNote = userNote.trim();
      const currentUserNote = (sale.userNote ?? '').trim();
      if (normalizedUserNote === currentUserNote) {
        return;
      }

      const timeline = [
        appendTimelineEntry(
          buildUpdatedUserNoteTimelineMessage(currentEmployeeName),
        ),
      ];
      await persistSaleWorkspace(sale, {
        userNote: normalizedUserNote,
        timeline,
      });
      onSuccess(t('orders.messages.success.userNoteUpdated'));
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : t('orders.messages.errors.failedSaveUserNote');
      onError(message);
      throw error instanceof Error ? error : new Error(message);
    }
  };

  return (
    <section className='orders-page'>
      {selectedSaleId && !selectedSale ? (
        <div>
          {saleDetailQuery.isError ? (
            <p className='inline-error' role='alert'>
              {t('errors.failedLoadSales')}
            </p>
          ) : (
            <OrderDetailCardSkeleton />
          )}
        </div>
      ) : null}
      {selectedSale ? (
        <div>
          <OrderDetailCard
            sale={selectedSale}
            sales={sales}
            supplierOrders={supplierOrders}
            employees={employees}
            currentEmployee={currentEmployee}
            status={selectedSaleStatus}
            statusOptions={selectedSaleStatusOptions}
            comments={selectedSale.timeline ?? []}
            lineItems={getLineItems(selectedSale)}
            products={products}
            printForms={labelPrintForms}
            clientDevices={clientDevices}
            catalogProducts={catalogProducts}
            paidAmount={getPaidAmount(selectedSale)}
            isReadOnly={
              !canEditOpenedSaleWorkspace ||
              (!isRepairOrder(selectedSale) &&
                !isOrderEditableStatus(
                  selectedSale,
                  normalizeOrderStatus(selectedSale.status),
                ))
            }
            canAddComment={canChatInOrders}
            canAcceptPayment={canPaySaleItem(selectedSale)}
            canRefundPayment={canCreateFinanceWithdraw}
            canCreateOrders={canCreateOrders}
            canManageOrders={hasAnyEmployeePermission(
              currentEmployee,
              ['orders.manage', 'inventory.manage'],
            )}
            canManageSupplierOrders={hasEmployeePermission(
              currentEmployee,
              'supplierOrders.manage',
            )}
            canPaySupplierOrders={hasEmployeePermission(
              currentEmployee,
              'finance.supplierOrders.pay',
            )}
            canIssueSupplierOrdersWithoutPayment={hasEmployeePermission(
              currentEmployee,
              'finance.supplierOrders.issueWithoutPayment',
            )}
            onCreateOrder={() =>
              onCreateOrder(
                isRepairOrder(selectedSale) ? 'orders' : 'sales',
              )
            }
            createOrderHref={getCreateOrderHref(
              isRepairOrder(selectedSale) ? 'orders' : 'sales',
            )}
            onClose={closeSelectedSaleCard}
            onAddComment={(comment) =>
              addComment(selectedSale, comment)
            }
            onAddLineItem={(item) => addLineItem(selectedSale, item)}
            onReplaceLineItem={(itemId, itemIndex, nextItems) =>
              replaceLineItem(
                selectedSale,
                itemId,
                itemIndex,
                nextItems,
              )
            }
            onRemoveLineItem={(itemId, itemIndex) =>
              removeLineItem(selectedSale, itemId, itemIndex)
            }
            onUpdateLineItem={(itemId, itemIndex, patch) =>
              updateLineItem(selectedSale, itemId, itemIndex, patch)
            }
            onReturnLineItem={(item) =>
              openReturnLineItemModal(selectedSale, item)
            }
            onOpenRelatedSale={openSaleCard}
            onAcceptPayment={() =>
              openPaymentModal(selectedSale, 'issued')
            }
            onOpenPrint={() =>
              openPrintDialog(
                selectedSale,
                getLineItems(selectedSale),
                getPaidAmount(selectedSale),
              )
            }
            onRefundPayment={() => openRefundModal(selectedSale)}
            onDiscountChange={(discount) =>
              updateDiscount(selectedSale, discount)
            }
            onOpenClientCard={() =>
              onOpenClientCard(selectedSale.client.id)
            }
            onSupplierOrderCreated={refreshSupplierOrders}
            onCreateClientDevice={onCreateClientDevice}
            onUpdateClientDevice={onUpdateClientDevice}
            onDeleteClientDevice={onDeleteClientDevice}
            onUpdateProductModel={onUpdateProductModel}
            onError={onError}
            onSuccess={onSuccess}
            onSaveMainInfo={(payload) =>
              saveOrderMainInfo(selectedSale, payload)
            }
            onSaveUserNote={(userNote) =>
              saveOrderUserNote(selectedSale, userNote)
            }
            onChangeKit={(kit, change) => saveOrderKit(selectedSale, kit, change)}
          />
        </div>
      ) : null}

      <OrdersWorkspaceListHeader
        activeTab={activeTab}
        visibleTabs={visibleTabs}
        permittedTabs={permittedTabs}
        searchValue={searchValue}
        createOrderHref={createOrderHref}
        canCreateOrders={canCreateOrders}
        filteredOrdersCount={visibleOrdersCount}
        currentPage={currentPage}
        currentPageSize={currentPageSize}
        activeFiltersCount={activeFiltersCount}
        isFilterPanelOpen={isFilterPanelOpen}
        isColumnsMenuOpen={isColumnsMenuOpen}
        favoritesOnly={appliedFilters.favoritesOnly}
        visibleColumnKeys={visibleColumnKeys}
        columnsMenuRef={columnsMenuRef}
        onActiveTabChange={onActiveTabChange}
        onToggleTabVisibility={onToggleTabVisibility}
        onSearchChange={onSearchChange}
        onCreateOrder={onCreateOrder}
        onPageChange={(page) =>
          setPageByTab((current) => ({
            ...current,
            [activeTab]: page,
          }))
        }
        onToggleFilterPanel={toggleFilterPanel}
        onToggleColumnsMenu={() =>
          setIsColumnsMenuOpen((current) => !current)
        }
        onToggleColumnVisibility={toggleColumnVisibility}
        onResetColumns={resetVisibleColumns}
        onToggleFavoritesOnly={toggleFavoritesOnly}
        onOpenSingleMatch={
          searchValue.trim() &&
          visibleOrdersCount === 1 &&
          filteredOrders[0]
            ? () => openSaleCard(filteredOrders[0])
            : undefined
        }
      />

      <OrdersWorkspaceFilterPanel
        isFilterPanelOpen={isFilterPanelOpen}
        isStatusFilterOpen={isStatusFilterOpen}
        isSaveFilterDrawerOpen={isSaveFilterDrawerOpen}
        onClose={() => setIsFilterPanelOpen(false)}
        canManageSavedFilters={canManageSavedFilters}
        visibleSavedFilters={visibleSavedFilters}
        employeeSavedFilters={employeeSavedFilters}
        draftFilters={draftFilters}
        statusOptionsForActiveTab={statusOptionsForActiveTab}
        assigneeOptions={assigneeOptions}
        newFilterName={newFilterName}
        newFilterIcon={newFilterIcon}
        statusFilterRef={statusFilterRef}
        variant={
          activeTab === 'kanban'
            ? 'kanban'
            : activeTab === 'sales'
              ? 'sales'
              : 'full'
        }
        setDraftFilters={setDraftFilters}
        setIsStatusFilterOpen={setIsStatusFilterOpen}
        setIsSaveFilterDrawerOpen={handleSetIsSaveFilterDrawerOpen}
        setNewFilterName={setNewFilterName}
        setNewFilterIcon={setNewFilterIcon}
        onToggleStatusFilter={toggleStatusFilter}
        onToggleAllStatuses={toggleAllStatuses}
        onApplyFilters={applyFilters}
        onResetFilters={resetFilters}
        onSaveCurrentFilter={saveCurrentFilter}
        onApplySavedFilter={applySavedFilter}
        onRemoveSavedFilter={removeSavedFilter}
      />

      <OrdersActiveFilterChips
        filters={
          activeTab === 'kanban'
            ? toKanbanFilters(appliedFilters)
            : appliedFilters
        }
        assigneeLabelById={assigneeLabelById}
        assigneeFieldLabel={
          activeTab === 'kanban'
            ? t('orders.filters.master')
            : activeTab === 'sales'
              ? t('orders.filters.manager')
              : undefined
        }
        onChangeFilters={applyFiltersPatch}
        onClearAll={resetFilters}
      />

      {activeTab === 'kanban' ? (
        <RepairKanbanBoard
          sales={filteredOrders}
          employees={employees}
          canUpdateStatus={canUpdateKanbanBoard}
          canUpdateMaster={canUpdateKanbanBoard}
          onStatusChange={updateStatus}
          onMasterChange={async (sale, masterId) => {
            try {
              await persistSaleWorkspace(sale, {
                masterId,
                timeline: [
                  appendTimelineEntry(
                    buildUpdatedMainInfoTimelineMessage(
                      currentEmployeeName,
                    ),
                  ),
                ],
              });
            } catch (error) {
              handleWorkspaceUpdateError(error);
            }
          }}
          onOpenSale={openSaleCard}
          onRankChange={handleKanbanRankChange}
        />
      ) : (
        <OrdersWorkspaceTableSection
          activeTab={activeTab}
          isLoading={
            isLoading ||
            (usesServerList &&
              salesPageQuery.isLoading &&
              !salesPageQuery.data)
          }
          filteredOrders={filteredOrders}
          paginatedOrders={paginatedOrders}
          visibleColumnKeys={visibleColumnKeys}
          tableMinWidth={tableMinWidth}
          currentPage={currentPage}
          currentPageSize={currentPageSize}
          ordersTableWrapRef={ordersTableWrapRef}
          openStatusSale={openStatusSale}
          statusMenuPosition={statusMenuPosition}
          statusMenuOptionsRef={statusMenuOptionsRef}
          openExtraLinesSale={openExtraLinesSale}
          extraLinesMenuPosition={extraLinesMenuPosition}
          extraLinesMenuRef={extraLinesMenuRef}
          getStatus={getStatus}
          renderOrdersCell={renderOrdersCell}
          totalItems={visibleOrdersCount}
          selectedSaleId={selectedSaleId}
          onPageChange={(page) =>
            setPageByTab((current) => ({
              ...current,
              [activeTab]: page,
            }))
          }
          onPageSizeChange={(newPageSize) => {
            if (activeTab === 'sales') {
              setSalesPageSize(newPageSize);
            } else if (activeTab === 'orders') {
              setOrdersPageSize(newPageSize);
            }
            setPageByTab((current) => ({
              ...current,
              [activeTab]: 1,
            }));
          }}
          onUpdateStatus={updateStatus}
          onOpenSale={openSaleCard}
          canAssignStatus={canAssignOrderStatus}
        />
      )}

      <OrdersWorkspaceModals
        printForms={printForms}
        printCompanySettings={{ ...printCompanySettings, warehouseSettings: warehouseSettingsQuery.data, products }}
        paymentSale={paymentSale}
        paymentTargetStatus={paymentTargetStatus}
        paymentCashboxes={paymentModalCashboxes}
        refundCashboxes={cashboxes}
        selectedCashboxId={selectedCashboxId}
        paymentMethod={paymentMethod}
        paymentAmount={paymentAmount}
        isPaymentModalLoading={isPaymentModalLoading}
        isPaymentSaving={isPaymentSaving}
        refundSale={refundSale}
        selectedRefundCashboxId={selectedRefundCashboxId}
        refundAmount={refundAmount}
        isRefundModalLoading={isRefundModalLoading}
        isRefundSaving={isRefundSaving}
        returnSale={returnSale}
        returnLineItem={returnLineItem}
        returnWarehouse={returnWarehouse}
        warehouses={warehouses}
        isReturnModalLoading={isReturnModalLoading}
        isReturnSaving={isReturnSaving}
        serialReturnSale={serialReturnSale}
        serialReturnLineItem={serialReturnLineItem}
        serialReturnSerials={serialReturnSerials}
        serialReturnAmount={serialReturnAmount}
        isSerialReturnModalLoading={isSerialReturnModalLoading}
        isSerialReturnSaving={isSerialReturnSaving}
        fullReturnSale={fullReturnSale}
        returnRefundAmount={returnRefundAmount}
        isFullReturnModalLoading={isFullReturnModalLoading}
        isFullReturnSaving={isFullReturnSaving}
        printRequest={printRequest}
        warningMessage={warningMessage}
        getLineItems={getLineItems}
        getPaidAmount={getPaidAmount}
        onPaymentSaleClose={() => setPaymentSale(null)}
        onRefundSaleClose={() => setRefundSale(null)}
        onReturnClose={() => {
          setReturnSale(null);
          setReturnLineItem(null);
        }}
        onSerialReturnClose={() => {
          setSerialReturnSale(null);
          setSerialReturnLineItem(null);
        }}
        onFullReturnClose={() => setFullReturnSale(null)}
        onPrintRequestClose={() => setPrintRequest(null)}
        onWarningClose={() => setWarningMessage(null)}
        onCashboxChange={setSelectedCashboxId}
        onPaymentMethodChange={handlePaymentMethodChange}
        onPaymentAmountChange={setPaymentAmount}
        onRefundCashboxChange={setSelectedRefundCashboxId}
        onRefundAmountChange={setRefundAmount}
        onReturnWarehouseChange={setReturnWarehouse}
        onToggleSerialReturnSerial={toggleSerialReturnSerial}
        onSerialReturnAmountChange={setSerialReturnAmount}
        onReturnRefundAmountChange={setReturnRefundAmount}
        onOpenPrint={openPrintDialog}
        onDiscountChange={(discount) => {
          if (!paymentSale) return;
          updateDiscount(paymentSale, discount);
        }}
        onAcceptPayment={acceptPayment}
        onRefundPayment={refundPayment}
        onReturnLineItemToStock={returnLineItemToStock}
        onReturnLineItemBySerials={returnLineItemBySerials}
        onReturnFullSaleToStock={returnFullSaleToStock}
      />
    </section>
  );
};
