import type React from 'react';
import {
  getDashboardHref,
  getWarehouseTabFromUrl,
  isPlainLeftClick,
} from '../../../../shared/config/routing';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useStoredPageSize } from '../../../../shared/lib/page-size-preference';
import type { CatalogProduct } from '../../../../entities/catalog-product';
import type { Product } from '../../../../entities/product';
import { printSerialNumbers } from '../orders/workspace/orders-workspace-shared';
import {
  normalizeDecimalInput,
  parseDecimal,
} from '../../../../shared/lib/decimal';
import { formatCurrency } from '../../../../shared/lib/format';
import { PaginationPanel } from '../../../../shared/ui/PaginationPanel';
import { Modal } from '../../../../shared/ui/Modal';
import { Button } from '../../../../shared/ui/Button';
import {
  useCancelSupplierOrderItemMutation,
  useCancelSupplierOrderMutation,
  useCreateSupplierOrderMutation,
  useSupplierOrdersQuery,
  useTakeOnChargeSupplierOrderMutation,
  useUpdateSupplierOrderFavoriteMutation,
  useUpdateSupplierOrderMutation,
} from '../../../../entities/supplier-order';
import {
  SupplierOrderModal,
  type SupplierOrderModalSubmitPayload,
} from '../orders/modals/SupplierOrderModal';
import type { Supplier } from '../../../../entities/supplier';
import type {
  SupplierOrder,
  SupplierOrderFormValues,
} from '../../../../entities/supplier-order';
import {
  useUpdateWarehouseSettingsMutation,
  useWarehouseSettingsQuery,
} from '../../../../entities/warehouse-settings';
import {
  createSavedFilter as createSavedFilterRequest,
  deleteSavedFilter as deleteSavedFilterRequest,
  listSavedFilters,
} from '../../../../entities/saved-filter';
import {
  buildSupplierOrderItemNumber,
  getSupplierOrderDisplayNumber,
  mergeSupplierOrderItemUpdate,
} from '../../model/supplier-order-utils';
import {
  buildSalesByProductId,
  buildStockSaleLinksByProductId,
  buildSupplierOrdersByProductId,
  buildProductWarehouseMetaById,
  defaultStockStatusFilters,
  filterStockProducts,
  groupStockProductsByModel,
  getStockModelGroupId,
  isDefaultStockStatusFilter,
  matchesStockStatusChips,
  mergeSalesWithStockOrderLinks,
  normalizeStockStatusFilters,
  stockStatusChipOptions,
  toggleAllStockStatusFilters,
  toggleStockStatusFilter,
  type StockStatusChip,
} from '../../model/stock-balance';
import {
  useStockOrderLinksQuery,
  type StockOrderLink,
} from '../../../../entities/sale';
import {
  classifyTransferProducts,
  getActiveBatchProducts,
  getSerialPreview,
  partitionDeleteProducts,
  type WarehouseBatchMode,
} from '../../model/warehouse-batch-actions';
import { buildLocationUsageByWarehouse } from '../../model/warehouse-information';
import { ProductModelModal } from '../orders/modals/ProductModelModal';
import { ModalShell } from './WarehouseModalShell';
import { WarehouseSettings } from './WarehouseSettingsSection';
import {
  ServiceCenterModal,
  WarehouseEditModal,
} from './WarehouseSettingsModals';
import { WarehouseInformationPanel } from './WarehouseInformationPanel';
import { StockTable, ReceiptsTable } from './WarehouseTables';
import { TransferWorkspace } from './WarehouseTransferWorkspace';
import { WarehouseToolbar } from './WarehouseToolbar';
import {
  resolveStatusSelectionWithLegacyFallback,
  toggleAllStatuses,
  toggleSingleStatus,
} from '../../model/status-selection';
import {
  availableWarehouseColumns,
  defaultWarehouseVisibleColumns,
  emptySupplierOrders,
  filterReceiptRows,
  getReceiptGroupTotals,
  groupReceiptRowsByOrder,
  initialAdministrators,
  getWarehouseFiltersStorageKey,
  getWarehouseSeedPageSize,
  initialServiceCenters,
  initialWarehouseFilters,
  initialWarehouses,
  lockedWarehouseColumns,
  normalizeProductName,
  readStoredWarehouseFilters,
  receiptStatusFilterOptions,
  savedWarehouseFiltersStorageKey,
  tabs,
  toServiceCenterForm,
  toWarehouseForm,
  transferPageSize,
  warehouseColumnsStorageKey,
  warehouseFilterIconOptions,
  type Administrator,
  type ReceiptRow,
  type ReceiptsColumnKey,
  type SavedWarehouseFilter,
  type ServiceCenter,
  type ServiceCenterFormState,
  type SettingsTab,
  type StockColumnKey,
  type TransferFormState,
  type TransferHistoryRow,
  type WarehouseColumnVisibility,
  type WarehouseColumnsTab,
  type ReceiptStatus,
  type ReceiptsViewMode,
  type StockViewMode,
  type WarehouseFilters,
  type WarehouseFormState,
  type WarehouseItem,
  type WarehousePanelProps,
  type WarehouseSearchMode,
  type WarehouseTab,
} from '../../model/warehouse-panel';
export const WarehousePanel: React.FC<WarehousePanelProps> = ({
  printForms,
  products,
  sales,
  catalogProducts,
  employees,
  canViewSupplierOrders,
  canManageSupplierOrders,
  isLoading,
  isProductSaving,
  onProductChange,
  onProductSubmit,
  onProductEdit,
  onProductDelete,
  onProductsDelete,
  onDeleteProducts,
  onProductTransfer,
  onProductsTransfer,
  onTransferProducts,
  suppliers,
  onCreateSupplier,
  onUpdateSupplier,
  onUpdateCatalogProduct,
  onUpdateProductModel,
  currentEmployeeId,
  currentEmployeeName,
  onSuccess,
  onError,
  onOpenSaleCard,
  syncedWarehouseTab = null,
  onNavigateWarehouseTab,
}) => {
  const { t, i18n } = useTranslation();
  const supplierOrdersQuery = useSupplierOrdersQuery(
    canViewSupplierOrders,
  );
  const warehouseSettingsQuery = useWarehouseSettingsQuery();
  const createSupplierOrderMutation =
    useCreateSupplierOrderMutation();
  const updateSupplierOrderMutation =
    useUpdateSupplierOrderMutation();
  const updateSupplierOrderFavoriteMutation =
    useUpdateSupplierOrderFavoriteMutation();
  const cancelSupplierOrderMutation =
    useCancelSupplierOrderMutation();
  const cancelSupplierOrderItemMutation =
    useCancelSupplierOrderItemMutation();
  const takeOnChargeSupplierOrderMutation =
    useTakeOnChargeSupplierOrderMutation();
  const updateWarehouseSettingsMutation =
    useUpdateWarehouseSettingsMutation();
  const supplierOrders =
    supplierOrdersQuery.data ?? emptySupplierOrders;
  const isWarehouseSettingsSaving =
    updateWarehouseSettingsMutation.isPending;
  const normalizeWarehouseFilters = (
    filters?: Partial<WarehouseFilters> & {
      status?: ReceiptStatus | '';
    },
  ): WarehouseFilters => {
    const resolvedStatuses =
      filters && ('statuses' in filters || 'status' in filters)
        ? resolveStatusSelectionWithLegacyFallback({
            statuses: filters.statuses,
            statusSelectionExplicit: filters.statusSelectionExplicit,
            allOptions: receiptStatusFilterOptions,
            legacySingleStatus: filters.status,
          }).statuses
        : [...receiptStatusFilterOptions];
    const resolvedStockStatuses =
      filters && 'stockStatuses' in filters
        ? normalizeStockStatusFilters(filters.stockStatuses)
        : [...defaultStockStatusFilters];

    return {
      ...initialWarehouseFilters,
      ...(filters ?? {}),
      statuses: resolvedStatuses,
      stockStatuses: resolvedStockStatuses,
      favoritesOnly: filters?.favoritesOnly === true,
      statusSelectionExplicit: true,
    };
  };
  const [
    selectedProductModelContext,
    setSelectedProductModelContext,
  ] = useState<{ name: string; printProduct: Product | null } | null>(
    null,
  );
  const [selectedStockProductIds, setSelectedStockProductIds] =
    useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<WarehouseTab>(() => {
    const urlTab = syncedWarehouseTab ?? getWarehouseTabFromUrl();
    if (urlTab) return urlTab;
    const parsed = readStoredWarehouseFilters(currentEmployeeId);
    return parsed.activeTab === 'stock' ||
      parsed.activeTab === 'receipts' ||
      parsed.activeTab === 'transfers' ||
      parsed.activeTab === 'information' ||
      parsed.activeTab === 'settings'
      ? parsed.activeTab
      : 'stock';
  });

  useEffect(() => {
    if (syncedWarehouseTab) {
      setActiveTab(syncedWarehouseTab);
    }
  }, [syncedWarehouseTab]);

  const handleTabChange = (nextTab: WarehouseTab) => {
    const previousTab = activeTab;
    setActiveTab(nextTab);
    onNavigateWarehouseTab?.(nextTab, { previousTab });
  };
  const [query, setQuery] = useState(() => {
    const parsed = readStoredWarehouseFilters(currentEmployeeId);
    return parsed.query ?? '';
  });
  const [searchMode, setSearchMode] = useState<WarehouseSearchMode>(
    () => {
      const parsed = readStoredWarehouseFilters(currentEmployeeId);
      return parsed.searchMode === 'serial' ||
        parsed.searchMode === 'name' ||
        parsed.searchMode === 'article' ||
        parsed.searchMode === 'supplier' ||
        parsed.searchMode === 'warehouse'
        ? parsed.searchMode
        : 'serial';
    },
  );
  const [stockView, setStockView] = useState<StockViewMode>(() => {
    const parsed = readStoredWarehouseFilters(currentEmployeeId);
    return parsed.stockView === 'units' ||
      parsed.stockView === 'models'
      ? parsed.stockView
      : 'models';
  });
  const [receiptsView, setReceiptsView] = useState<ReceiptsViewMode>(
    () => {
      const parsed = readStoredWarehouseFilters(currentEmployeeId);
      return parsed.receiptsView === 'orders' ||
        parsed.receiptsView === 'lines'
        ? parsed.receiptsView
        : 'orders';
    },
  );
  const [currentPage, setCurrentPage] = useState(() => {
    const parsed = readStoredWarehouseFilters(currentEmployeeId);
    return Number.isFinite(parsed.currentPage) &&
      (parsed.currentPage ?? 0) > 0
      ? Math.floor(parsed.currentPage as number)
      : 1;
  });
  const [pageSize, setPageSize] = useStoredPageSize('warehouse', () =>
    getWarehouseSeedPageSize(currentEmployeeId),
  );
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [isReceiptStatusFilterOpen, setIsReceiptStatusFilterOpen] =
    useState(false);
  const [isStockStatusFilterOpen, setIsStockStatusFilterOpen] =
    useState(false);
  const [isColumnsMenuOpen, setIsColumnsMenuOpen] = useState(false);
  const [isSaveFilterDrawerOpen, setIsSaveFilterDrawerOpen] =
    useState(false);
  const saveFilterDrawerSessionRef = useRef(0);
  const [visibleColumns, setVisibleColumns] =
    useState<WarehouseColumnVisibility>(() => {
      try {
        const parsed = JSON.parse(
          window.localStorage.getItem(warehouseColumnsStorageKey) ??
            '{}',
        ) as Partial<WarehouseColumnVisibility>;
        const normalizeStock = Array.isArray(parsed.stock)
          ? availableWarehouseColumns.stock.filter((columnKey) =>
              parsed.stock?.includes(columnKey),
            )
          : defaultWarehouseVisibleColumns.stock;
        const normalizeReceipts = Array.isArray(parsed.receipts)
          ? availableWarehouseColumns.receipts.filter((columnKey) =>
              parsed.receipts?.includes(columnKey),
            )
          : defaultWarehouseVisibleColumns.receipts;
        return {
          stock:
            normalizeStock.length > 0
              ? normalizeStock
              : defaultWarehouseVisibleColumns.stock,
          receipts:
            normalizeReceipts.length > 0
              ? normalizeReceipts
              : defaultWarehouseVisibleColumns.receipts,
        };
      } catch {
        return defaultWarehouseVisibleColumns;
      }
    });
  const [draftFilters, setDraftFilters] = useState<WarehouseFilters>(
    () => {
      const parsed = readStoredWarehouseFilters(currentEmployeeId);
      const statuses = parsed.receiptStatuses ?? parsed.statuses;
      const resolved = resolveStatusSelectionWithLegacyFallback({
        statuses,
        statusSelectionExplicit: parsed.statusSelectionExplicit,
        allOptions: receiptStatusFilterOptions,
        legacySingleStatus: parsed.receiptStatus,
      });
      return normalizeWarehouseFilters({
        ...parsed,
        statuses: resolved.statuses,
        stockStatuses:
          'stockStatuses' in parsed
            ? normalizeStockStatusFilters(parsed.stockStatuses)
            : [...defaultStockStatusFilters],
        favoritesOnly: parsed.favoritesOnly === true,
        statusSelectionExplicit: resolved.statusSelectionExplicit,
      });
    },
  );
  const [appliedFilters, setAppliedFilters] =
    useState<WarehouseFilters>(draftFilters);
  const [savedFilters, setSavedFilters] = useState<
    SavedWarehouseFilter[]
  >([]);
  const [newFilterName, setNewFilterName] = useState('');
  const [newFilterIcon, setNewFilterIcon] = useState(
    warehouseFilterIconOptions[0],
  );
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(() => {
    const parsed = readStoredWarehouseFilters(currentEmployeeId);
    return parsed.settingsTab === 'service-centers' ||
      parsed.settingsTab === 'warehouses' ||
      parsed.settingsTab === 'administrators'
      ? parsed.settingsTab
      : 'service-centers';
  });

  useEffect(() => {
    const parsed = readStoredWarehouseFilters(currentEmployeeId);
    const statuses = parsed.receiptStatuses ?? parsed.statuses;
    const resolved = resolveStatusSelectionWithLegacyFallback({
      statuses,
      statusSelectionExplicit: parsed.statusSelectionExplicit,
      allOptions: receiptStatusFilterOptions,
      legacySingleStatus: parsed.receiptStatus,
    });
    const stockStatuses =
      'stockStatuses' in parsed
        ? normalizeStockStatusFilters(parsed.stockStatuses)
        : [...defaultStockStatusFilters];
    const favoritesOnly = parsed.favoritesOnly === true;
    setDraftFilters((current) => ({
      ...current,
      statuses: resolved.statuses,
      stockStatuses,
      statusSelectionExplicit: resolved.statusSelectionExplicit,
      favoritesOnly,
    }));
    setAppliedFilters((current) => ({
      ...current,
      statuses: resolved.statuses,
      stockStatuses,
      statusSelectionExplicit: resolved.statusSelectionExplicit,
      favoritesOnly,
    }));
  }, [currentEmployeeId]);
  const [serviceCenters, setServiceCenters] =
    useState<ServiceCenter[]>(initialServiceCenters) || [];
  const [warehouses, setWarehouses] =
    useState<WarehouseItem[]>(initialWarehouses);
  const [administrators, setAdministrators] = useState<
    Administrator[]
  >(initialAdministrators);
  const [serviceCenterModalId, setServiceCenterModalId] = useState<
    string | null
  >(null);
  const [serviceCenterForm, setServiceCenterForm] =
    useState<ServiceCenterFormState>(toServiceCenterForm());
  const [warehouseModalId, setWarehouseModalId] = useState<
    string | null
  >(null);
  const [warehouseForm, setWarehouseForm] =
    useState<WarehouseFormState>(toWarehouseForm());
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isSupplierOrderModalOpen, setIsSupplierOrderModalOpen] =
    useState(false);
  const [editingSupplierOrder, setEditingSupplierOrder] =
    useState<SupplierOrder | null>(null);
  const [editingSupplierOrderSource, setEditingSupplierOrderSource] =
    useState<SupplierOrder | null>(null);
  const [
    editingSupplierOrderItemIndex,
    setEditingSupplierOrderItemIndex,
  ] = useState<number | null>(null);
  const columnsMenuRef = useRef<HTMLDivElement | null>(null);
  const receiptStatusFilterRef = useRef<HTMLDivElement | null>(null);
  const stockStatusFilterRef = useRef<HTMLDivElement | null>(null);
  const didInitPaginationRef = useRef(false);
  const [selectedSupplierForEdit, setSelectedSupplierForEdit] =
    useState<Supplier | null>(null);
  const [
    selectedCatalogProductForEdit,
    setSelectedCatalogProductForEdit,
  ] = useState<CatalogProduct | null>(null);
  const [supplierEditForm, setSupplierEditForm] = useState({
    name: '',
    phone: '',
    note: '',
    isActive: true,
  });
  const [productEditForm, setProductEditForm] = useState({
    name: '',
    note: '',
    isActive: true,
  });
  const [isSupplierSaving, setIsSupplierSaving] = useState(false);
  const [isProductSavingInline, setIsProductSavingInline] =
    useState(false);
  const [receiptForm, setReceiptForm] = useState({
    supplierId: '',
    productName: '',
    price: '0',
    quantity: '1',
    note: '',
  });
  const [manualReceiptRows, setManualReceiptRows] = useState<
    ReceiptRow[]
  >([]);
  const [transferForm, setTransferForm] = useState<TransferFormState>(
    {
      productId: '',
      toWarehouseId: '',
      toLocationId: '',
      note: '',
    },
  );
  const [transferHistory, setTransferHistory] = useState<
    TransferHistoryRow[]
  >([]);
  const [transferBatch, setTransferBatch] =
    useState<WarehouseBatchMode | null>(null);
  const [deleteConfirmState, setDeleteConfirmState] = useState<{
    isOpen: boolean;
    modelName: string;
    deletable: Product[];
    blocked: Product[];
  } | null>(null);
  const persistWarehouseSettings = async (payload?: {
    serviceCenters?: ServiceCenter[];
    warehouses?: WarehouseItem[];
    administrators?: Administrator[];
    successMessage?: string;
  }) => {
    const nextServiceCenters =
      payload?.serviceCenters ?? serviceCenters;
    const nextWarehouses = payload?.warehouses ?? warehouses;
    const nextAdministrators =
      payload?.administrators ?? administrators;

    try {
      const saved = await updateWarehouseSettingsMutation.mutateAsync(
        {
          serviceCenters: nextServiceCenters,
          warehouses: nextWarehouses,
          administrators: nextAdministrators,
        },
      );
      setServiceCenters(saved.serviceCenters);
      setWarehouses(saved.warehouses);
      setAdministrators(saved.administrators);
      if (payload?.successMessage) {
        onSuccess(payload.successMessage);
      }
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : i18n.t('warehouse.messages.errors.failedSaveSettings'),
      );
    }
  };

  const buildReceiptRows = useCallback(
    (orders: SupplierOrder[]): ReceiptRow[] => {
      return orders.flatMap((order) =>
        order.items.map((item) => ({
          id: `${order.id}-${item.itemIndex}`,
          supplierOrderId: order.id,
          supplierOrderItemIndex: item.itemIndex,
          catalogProductId: item.catalogProductId,
          supplierOrderIsFavorite: order.isFavorite,
          orderBaseNumber: getSupplierOrderDisplayNumber(order),
          number: buildSupplierOrderItemNumber(order, item.itemIndex),
          productName: item.productName,
          quantity: item.quantity,
          price: item.price,
          amount: item.price * item.quantity,
          paid: order.paid,
          supplierName: order.supplierName || 'Supplier',
          createdAt: order.createdAt,
          acceptedBy: order.createdBy || t('common.administrator'),
          approvedBy:
            (item.receiptStatus ?? 'new') === 'new'
              ? '-'
              : order.createdBy || t('common.administrator'),
          acceptedAt: order.updatedAt,
          status:
            item.receiptStatus === 'cancelled' ||
            order.status === 'cancelled' ||
            order.status === 'unavailable' ||
            order.paymentStatus === 'cancelled'
              ? 'cancelled'
              : (item.receiptStatus ?? 'new'),
          orderStatus: order.status,
          paymentStatus: order.paymentStatus,
          note: order.note || '',
        })),
      );
    },
    [t],
  );

  const receiptHistory = useMemo(
    () => [
      ...buildReceiptRows(supplierOrders).map((row) => ({
        ...row,
        id: `so-${row.id}`,
      })),
      ...manualReceiptRows,
    ],
    [buildReceiptRows, manualReceiptRows, supplierOrders],
  );

  const refreshSupplierOrders = useCallback(async () => {
    if (!canViewSupplierOrders) return;
    await supplierOrdersQuery.refetch();
  }, [canViewSupplierOrders, supplierOrdersQuery]);

  const openSupplierOrderById = useCallback(
    (supplierOrderId: string, itemIndex?: number | null) => {
      const matchedOrder = supplierOrders.find(
        (order) => order.id === supplierOrderId,
      );
      if (!matchedOrder) return;
      if (itemIndex === undefined || itemIndex === null) {
        setEditingSupplierOrder(matchedOrder);
        setEditingSupplierOrderSource(matchedOrder);
        setEditingSupplierOrderItemIndex(null);
        setIsSupplierOrderModalOpen(true);
        return;
      }
      const matchedItem = matchedOrder.items.find(
        (item) => item.itemIndex === itemIndex,
      );
      if (!matchedItem) return;
      setEditingSupplierOrder({
        ...matchedOrder,
        receiptStatus: matchedItem.receiptStatus ?? 'new',
        number: buildSupplierOrderItemNumber(
          matchedOrder,
          matchedItem.itemIndex,
        ),
        items: [matchedItem],
      });
      setEditingSupplierOrderSource(matchedOrder);
      setEditingSupplierOrderItemIndex(matchedItem.itemIndex);
      setIsSupplierOrderModalOpen(true);
    },
    [supplierOrders],
  );

  const syncCatalogRenameToSupplierOrders = async (
    catalogProductId: string,
    nextName: string,
  ) => {
    if (!canManageSupplierOrders) return;
    const nextNormalized = normalizeProductName(nextName);
    if (!catalogProductId || !nextNormalized) return;

    const ordersToUpdate = supplierOrders.filter((order) =>
      order.items.some(
        (item) => item.catalogProductId === catalogProductId,
      ),
    );
    if (ordersToUpdate.length === 0) return;

    await Promise.all(
      ordersToUpdate.map((order) =>
        updateSupplierOrderMutation.mutateAsync({
          supplierOrderId: order.id,
          payload: {
            orderBaseId: order.orderBaseId,
            supplierId: order.supplierId,
            deliveryDate: order.deliveryDate,
            supplyType: order.supplyType,
            number: order.number,
            note: order.note,
            createdBy: order.createdBy,
            status: order.status,
            paymentStatus: order.paymentStatus,
            items: order.items.map((item) =>
              item.catalogProductId === catalogProductId
                ? { ...item, productName: nextName }
                : item,
            ),
          },
        }),
      ),
    );
  };
  const syncSupplierOrderRenameToCatalog = async (
    catalogProductId: string | undefined,
    nextName: string,
  ) => {
    const nextNormalized = normalizeProductName(nextName);
    if (!catalogProductId || !nextNormalized) return;

    const catalogProduct = catalogProducts.find(
      (item) => item.id === catalogProductId,
    );
    if (!catalogProduct) return;
    if (normalizeProductName(catalogProduct.name) === nextNormalized)
      return;

    await onUpdateCatalogProduct(catalogProduct.id, {
      name: nextName,
      note: catalogProduct.note,
      isActive: catalogProduct.isActive,
    });
  };

  useEffect(() => {
    const refreshOnFinanceUpdate = () => {
      void refreshSupplierOrders().catch(() => undefined);
    };
    window.addEventListener(
      'project-goods:finance-updated',
      refreshOnFinanceUpdate,
    );
    return () => {
      window.removeEventListener(
        'project-goods:finance-updated',
        refreshOnFinanceUpdate,
      );
    };
  }, [refreshSupplierOrders]);
  useEffect(() => {
    if (!warehouseSettingsQuery.data) return;
    setServiceCenters(warehouseSettingsQuery.data.serviceCenters);
    setWarehouses(warehouseSettingsQuery.data.warehouses);
    setAdministrators(warehouseSettingsQuery.data.administrators);
  }, [setServiceCenters, warehouseSettingsQuery.data]);
  useEffect(() => {
    if (!warehouseSettingsQuery.error) return;
    onError(
      warehouseSettingsQuery.error instanceof Error
        ? warehouseSettingsQuery.error.message
        : i18n.t('warehouse.messages.errors.failedLoadSettings'),
    );
  }, [i18n, onError, warehouseSettingsQuery.error]);
  useEffect(() => {
    if (!selectedSupplierForEdit) return;
    setSupplierEditForm({
      name: selectedSupplierForEdit.name,
      phone: selectedSupplierForEdit.phone,
      note: selectedSupplierForEdit.note,
      isActive: selectedSupplierForEdit.isActive,
    });
  }, [selectedSupplierForEdit]);
  useEffect(() => {
    if (!selectedCatalogProductForEdit) return;
    setProductEditForm({
      name: selectedCatalogProductForEdit.name,
      note: selectedCatalogProductForEdit.note,
      isActive: selectedCatalogProductForEdit.isActive,
    });
  }, [selectedCatalogProductForEdit]);
  const activeEmployees = useMemo(
    () => employees.filter((employee) => employee.isActive),
    [employees],
  );
  const buyerOptions = useMemo(
    () =>
      Array.from(
        new Set(
          employees
            .map((employee) => employee.name.trim())
            .filter(Boolean),
        ),
      ).sort((a, b) => a.localeCompare(b)),
    [employees],
  );
  const supplierOptions = useMemo(
    () =>
      Array.from(
        new Set(
          suppliers
            .filter((supplier) => supplier.isActive)
            .map((supplier) => supplier.name.trim())
            .filter(Boolean),
        ),
      ).sort((a, b) => a.localeCompare(b)),
    [suppliers],
  );
  const buyersByProductName = useMemo(() => {
    return receiptHistory.reduce<Record<string, string[]>>(
      (acc, receipt) => {
        const key = receipt.productName.trim().toLowerCase();
        if (!key) return acc;
        const current = acc[key] ?? [];
        if (!current.includes(receipt.acceptedBy)) {
          acc[key] = [...current, receipt.acceptedBy];
        }
        return acc;
      },
      {},
    );
  }, [receiptHistory]);
  const warehouseOptions = useMemo(
    () =>
      warehouses.map((warehouse) => ({
        id: warehouse.id,
        name: warehouse.name,
      })),
    [warehouses],
  );
  const locationOptionsByWarehouseId = useMemo(
    () =>
      warehouses.reduce<
        Record<string, Array<{ id: string; name: string }>>
      >((acc, warehouse) => {
        acc[warehouse.id] = warehouse.locations.map((location) => ({
          id: location.id,
          name: location.name,
        }));
        return acc;
      }, {}),
    [warehouses],
  );
  const takeOnChargeWarehouseOptions = useMemo(
    () =>
      warehouses
        .filter((warehouse) => warehouse.isActive)
        .map((warehouse) => ({
          id: warehouse.id,
          name: warehouse.name,
          locations: warehouse.locations.map((location) => ({
            id: location.id,
            name: location.name,
          })),
        })),
    [warehouses],
  );
  const availableLocationOptions = useMemo(() => {
    const selectedWarehouse = warehouseOptions.find(
      (option) => option.name === draftFilters.warehouse,
    );
    if (selectedWarehouse) {
      return locationOptionsByWarehouseId[selectedWarehouse.id] ?? [];
    }
    return Array.from(
      new Map(
        warehouseOptions.flatMap((warehouse) =>
          (locationOptionsByWarehouseId[warehouse.id] ?? []).map(
            (location) => [location.name, location] as const,
          ),
        ),
      ).values(),
    );
  }, [
    draftFilters.warehouse,
    locationOptionsByWarehouseId,
    warehouseOptions,
  ]);
  const productWarehouseMetaById = useMemo(
    () => buildProductWarehouseMetaById(products, warehouses),
    [products, warehouses],
  );
  const filteredReceipts = useMemo(() => {
    return filterReceiptRows({
      receipts: receiptHistory,
      query,
      filters: appliedFilters,
    });
  }, [appliedFilters, query, receiptHistory]);
  const stockLinkRequest = useMemo(() => {
    const productIds: string[] = [];
    const serials: string[] = [];
    const unitKeys: string[] = [];
    products.forEach((product) => {
      if (product.quantity <= 0) return;
      productIds.push(product.id);
      const serial = product.serialNumber.trim();
      if (serial) serials.push(serial);
      unitKeys.push(`${product.id}\u0000${serial}`);
    });
    return {
      productIds,
      serials,
      unitKeys,
      requestKey: [...unitKeys].sort().join('\u0001'),
    };
  }, [products]);
  const needsStockLinks = activeTab === 'stock' || activeTab === 'transfers';
  const stockOrderLinksQuery = useStockOrderLinksQuery(
    stockLinkRequest.productIds,
    stockLinkRequest.serials,
    !isLoading && needsStockLinks,
  );
  const [lastProvenStockFrame, setLastProvenStockFrame] = useState<{
    requestKey: string;
    provenUnitKeys: ReadonlySet<string>;
    links: StockOrderLink[];
  } | null>(null);

  useEffect(() => {
    if (isLoading || !needsStockLinks) return;
    if (
      stockLinkRequest.productIds.length === 0 &&
      stockLinkRequest.serials.length === 0
    ) {
      setLastProvenStockFrame((current) => {
        if (
          current &&
          current.requestKey === stockLinkRequest.requestKey &&
          current.links.length === 0
        ) {
          return current;
        }
        return {
          requestKey: stockLinkRequest.requestKey,
          provenUnitKeys: new Set(),
          links: [],
        };
      });
      return;
    }
    const nextLinks = stockOrderLinksQuery.data?.links;
    if (nextLinks !== undefined) {
      setLastProvenStockFrame((current) => {
        if (
          current &&
          current.requestKey === stockLinkRequest.requestKey &&
          current.links === nextLinks
        ) {
          return current;
        }
        return {
          requestKey: stockLinkRequest.requestKey,
          provenUnitKeys: new Set(stockLinkRequest.unitKeys),
          links: nextLinks,
        };
      });
    }
  }, [
    isLoading,
    needsStockLinks,
    stockLinkRequest,
    stockOrderLinksQuery.data,
  ]);

  const hasStockLinkCandidates =
    stockLinkRequest.productIds.length > 0 ||
    stockLinkRequest.serials.length > 0;
  const isStockColdPending =
    isLoading ||
    (needsStockLinks &&
      hasStockLinkCandidates &&
      stockOrderLinksQuery.data === undefined &&
      !stockOrderLinksQuery.isError &&
      lastProvenStockFrame === null);

  const effectiveStockLinks = useMemo(() => {
    if (stockOrderLinksQuery.data !== undefined) {
      return stockOrderLinksQuery.data.links;
    }
    return lastProvenStockFrame?.links ?? [];
  }, [lastProvenStockFrame, stockOrderLinksQuery.data]);

  const stockCandidateProducts = useMemo(() => {
    if (isLoading) return [];
    if (!hasStockLinkCandidates) return products;
    if (stockOrderLinksQuery.data !== undefined) {
      return products;
    }
    if (lastProvenStockFrame !== null) {
      return products.filter((product) =>
        lastProvenStockFrame.provenUnitKeys.has(
          `${product.id}\u0000${product.serialNumber.trim()}`,
        ),
      );
    }
    return stockOrderLinksQuery.isError ? products : [];
  }, [
    hasStockLinkCandidates,
    isLoading,
    lastProvenStockFrame,
    products,
    stockOrderLinksQuery.data,
    stockOrderLinksQuery.isError,
  ]);

  const salesForStock = useMemo(
    () => mergeSalesWithStockOrderLinks(sales, effectiveStockLinks),
    [effectiveStockLinks, sales],
  );
  const salesByProductId = useMemo(
    () => buildSalesByProductId(products, salesForStock),
    [products, salesForStock],
  );
  const supplierOrdersByProductId = useMemo(() => {
    return buildSupplierOrdersByProductId({
      products,
      supplierOrders,
    });
  }, [products, supplierOrders]);
  const onHandProducts = useMemo(() => {
    const saleLinksByProductId = buildStockSaleLinksByProductId(
      stockCandidateProducts,
      salesForStock,
    );
    return stockCandidateProducts.filter(
      (product) =>
        product.quantity > 0 &&
        matchesStockStatusChips(
          saleLinksByProductId.get(product.id) ?? [],
          defaultStockStatusFilters,
        ),
    );
  }, [salesForStock, stockCandidateProducts]);
  const movableProductIdSet = useMemo(
    () => new Set(onHandProducts.map((product) => product.id)),
    [onHandProducts],
  );
  const transferFilteredProducts = useMemo(
    () =>
      filterStockProducts({
        products: stockCandidateProducts,
        sales: salesForStock,
        query,
        searchMode,
        filters: appliedFilters,
        stockStatuses: defaultStockStatusFilters,
        productWarehouseMetaById,
        supplierOrdersByProductId,
        buyersByProductName,
      }),
    [
      appliedFilters,
      buyersByProductName,
      productWarehouseMetaById,
      query,
      salesForStock,
      searchMode,
      stockCandidateProducts,
      supplierOrdersByProductId,
    ],
  );
  const filteredProducts = useMemo(
    () =>
      filterStockProducts({
        products: stockCandidateProducts,
        sales: salesForStock,
        query,
        searchMode,
        filters: appliedFilters,
        stockStatuses: appliedFilters.stockStatuses,
        productWarehouseMetaById,
        supplierOrdersByProductId,
        buyersByProductName,
      }),
    [
      appliedFilters,
      buyersByProductName,
      productWarehouseMetaById,
      query,
      salesForStock,
      searchMode,
      stockCandidateProducts,
      supplierOrdersByProductId,
    ],
  );
  const stockModelGroups = useMemo(
    () => groupStockProductsByModel(filteredProducts),
    [filteredProducts],
  );
  const receiptOrderGroups = useMemo(
    () => groupReceiptRowsByOrder(filteredReceipts),
    [filteredReceipts],
  );
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [currentPage, filteredProducts, pageSize]);
  const paginatedStockGroups = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return stockModelGroups.slice(start, start + pageSize);
  }, [currentPage, pageSize, stockModelGroups]);
  const paginatedReceiptGroups = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return receiptOrderGroups.slice(start, start + pageSize);
  }, [currentPage, pageSize, receiptOrderGroups]);
  const selectedStockProducts = useMemo(
    () =>
      products.filter((product) =>
        selectedStockProductIds.includes(product.id),
      ),
    [products, selectedStockProductIds],
  );
  const selectedStockProductsWithSerials = useMemo(
    () =>
      selectedStockProducts.filter((product) =>
        product.serialNumber.trim(),
      ),
    [selectedStockProducts],
  );
  const printSelectedStockSerials = useCallback(() => {
    if (selectedStockProductsWithSerials.length === 0) return;

    void printSerialNumbers(
      selectedStockProductsWithSerials.map((product) => ({
        name: product.name,
        article: product.article,
        serialNumber: product.serialNumber,
      })),
      printForms,
      i18n.t('warehouse.print.serialNumbersTitle'),
    ).then((result) => {
      if (result === 'settings-loading') {
        onError(i18n.t('warehouse.print.settingsLoading'));
      }
    });
  }, [i18n, onError, printForms, selectedStockProductsWithSerials]);

  useEffect(() => {
    setSelectedStockProductIds((current) => {
      const next = current.filter((productId) =>
        products.some((product) => product.id === productId),
      );
      return next.length === current.length ? current : next;
    });
  }, [products]);
  const paginatedTransferProducts = useMemo(() => {
    const start = (currentPage - 1) * transferPageSize;
    return transferFilteredProducts.slice(start, start + transferPageSize);
  }, [currentPage, transferFilteredProducts]);
  const activeTransferProduct = useMemo(
    () =>
      transferFilteredProducts.find(
        (product) => product.id === transferForm.productId,
      ) ?? null,
    [transferFilteredProducts, transferForm.productId],
  );
  const batchResolution = useMemo(
    () =>
      getActiveBatchProducts(
        transferBatch,
        onHandProducts,
        transferFilteredProducts,
        selectedStockProductIds,
      ),
    [
      transferBatch,
      onHandProducts,
      transferFilteredProducts,
      selectedStockProductIds,
    ],
  );

  useEffect(() => {
    if (
      transferBatch &&
      batchResolution.totalBatchUnitsCount === 0 &&
      !batchResolution.isMerelyHidden
    ) {
      setTransferBatch(null);
      setTransferForm({
        productId: '',
        toWarehouseId: '',
        toLocationId: '',
        note: '',
      });
    }
  }, [
    transferBatch,
    batchResolution.totalBatchUnitsCount,
    batchResolution.isMerelyHidden,
  ]);
  const transferLocationOptions = useMemo(
    () =>
      locationOptionsByWarehouseId[transferForm.toWarehouseId] ?? [],
    [locationOptionsByWarehouseId, transferForm.toWarehouseId],
  );
  const employeeSavedFilters = useMemo(
    () =>
      savedFilters.filter(
        (savedFilter) =>
          savedFilter.employeeId === currentEmployeeId &&
          savedFilter.tab === activeTab,
      ),
    [activeTab, currentEmployeeId, savedFilters],
  );
  const activeColumnsTab: WarehouseColumnsTab | null =
    activeTab === 'stock' || activeTab === 'receipts'
      ? activeTab
      : null;
  const visibleColumnKeys =
    activeColumnsTab === 'stock'
      ? visibleColumns.stock
      : activeColumnsTab === 'receipts'
        ? visibleColumns.receipts
        : [];
  const visibleColumnKeySet = new Set<string>(
    visibleColumnKeys as string[],
  );
  const searchPlaceholder =
    activeTab === 'receipts'
      ? t('warehouse.search.receipts')
      : t(`warehouse.search.${searchMode}`);
  const receiptStatusBadgeCount =
    activeTab === 'receipts'
      ? appliedFilters.statuses.length === receiptStatusFilterOptions.length
        ? 0
        : 1
      : 0;
  const stockStatusBadgeCount =
    activeTab === 'stock'
      ? isDefaultStockStatusFilter(appliedFilters.stockStatuses)
        ? 0
        : 1
      : 0;
  const activeFilterCount =
    receiptStatusBadgeCount +
    stockStatusBadgeCount +
    (appliedFilters.favoritesOnly ? 1 : 0) +
    [
      appliedFilters.name,
      appliedFilters.serial,
      appliedFilters.article,
      appliedFilters.warehouse,
      appliedFilters.supplier,
      appliedFilters.buyer,
      appliedFilters.location,
    ].filter((value) => value.trim()).length;
  const stockPurchaseValue = useMemo(
    () =>
      filteredProducts.reduce(
        (sum, product) => sum + product.price,
        0,
      ),
    [filteredProducts],
  );
  const receiptsUnpaidValue = useMemo(
    () =>
      receiptOrderGroups.reduce((sum, group) => {
        return sum + getReceiptGroupTotals(group.receipts).unpaid;
      }, 0),
    [receiptOrderGroups],
  );
  const stockSummaryText =
    (activeTab === 'stock' || activeTab === 'transfers') && isStockColdPending
      ? t('warehouse.summary.checkingStock')
      : activeTab === 'stock'
        ? t('warehouse.summary.unitsModelsValue', {
            units: filteredProducts.length,
            models: stockModelGroups.length,
            value: formatCurrency(stockPurchaseValue),
          })
        : activeTab === 'transfers'
          ? t('warehouse.summary.movableRows', {
              count: transferFilteredProducts.length,
            })
          : t('warehouse.summary.linesOrdersUnpaid', {
              lines: filteredReceipts.length,
              orders: receiptOrderGroups.length,
              unpaid: formatCurrency(receiptsUnpaidValue),
            });
  const paginatedReceipts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredReceipts.slice(start, start + pageSize);
  }, [currentPage, filteredReceipts, pageSize]);

  const warehousesByServiceCenter = useMemo(
    () =>
      warehouses.reduce<Record<string, number>>((acc, warehouse) => {
        acc[warehouse.serviceCenterId] =
          (acc[warehouse.serviceCenterId] ?? 0) + 1;
        return acc;
      }, {}),
    [warehouses],
  );
  const activeWarehousesByServiceCenter = useMemo(
    () =>
      warehouses.reduce<Record<string, number>>((acc, warehouse) => {
        if (!warehouse.isActive) return acc;
        acc[warehouse.serviceCenterId] =
          (acc[warehouse.serviceCenterId] ?? 0) + 1;
        return acc;
      }, {}),
    [warehouses],
  );
  const warehouseProductCounts = useMemo(
    () =>
      products.reduce<Record<string, number>>((acc, product) => {
        const warehouseId = product.warehouseId?.trim();
        if (!warehouseId) return acc;
        acc[warehouseId] = (acc[warehouseId] ?? 0) + 1;
        return acc;
      }, {}),
    [products],
  );
  const locationUsageByWarehouse = useMemo(
    () => buildLocationUsageByWarehouse(products),
    [products],
  );

  useEffect(() => {
    if (
      isLoading ||
      ((activeTab === 'stock' || activeTab === 'transfers') &&
        isStockColdPending)
    ) {
      return;
    }
    const totalItems =
      activeTab === 'receipts'
        ? receiptsView === 'orders'
          ? receiptOrderGroups.length
          : filteredReceipts.length
        : activeTab === 'transfers'
          ? transferFilteredProducts.length
          : activeTab === 'stock' && stockView === 'models'
            ? stockModelGroups.length
            : filteredProducts.length;
    const activePageSize =
      activeTab === 'transfers' ? transferPageSize : pageSize;
    const pageCount = Math.max(
      1,
      Math.ceil(totalItems / activePageSize),
    );
    if (currentPage > pageCount) setCurrentPage(pageCount);
  }, [
    activeTab,
    currentPage,
    filteredProducts.length,
    filteredReceipts.length,
    isLoading,
    isStockColdPending,
    pageSize,
    receiptOrderGroups.length,
    receiptsView,
    stockModelGroups.length,
    stockView,
    transferFilteredProducts.length,
  ]);

  useEffect(() => {
    if (!didInitPaginationRef.current) {
      didInitPaginationRef.current = true;
      return;
    }
    setCurrentPage(1);
  }, [activeTab, searchMode]);
  useEffect(() => {
    window.localStorage.setItem(
      warehouseColumnsStorageKey,
      JSON.stringify(visibleColumns),
    );
  }, [visibleColumns]);
  useEffect(() => {
    if (!isColumnsMenuOpen) return;
    const handleDocumentClick = (event: MouseEvent) => {
      if (
        columnsMenuRef.current &&
        !columnsMenuRef.current.contains(event.target as Node)
      ) {
        setIsColumnsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleDocumentClick);
    return () =>
      document.removeEventListener('mousedown', handleDocumentClick);
  }, [isColumnsMenuOpen]);
  useEffect(() => {
    if (!isFilterPanelOpen && !isSaveFilterDrawerOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isSaveFilterDrawerOpen) {
          setIsSaveFilterDrawerOpen(false);
          return;
        }
        if (isReceiptStatusFilterOpen) {
          setIsReceiptStatusFilterOpen(false);
          return;
        }
        if (isStockStatusFilterOpen) {
          setIsStockStatusFilterOpen(false);
          return;
        }
        setIsFilterPanelOpen(false);
      }
    };

    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [
    isFilterPanelOpen,
    isSaveFilterDrawerOpen,
    isReceiptStatusFilterOpen,
    isStockStatusFilterOpen,
  ]);

  useEffect(() => {
    if (!isFilterPanelOpen) {
      setIsReceiptStatusFilterOpen(false);
      setIsStockStatusFilterOpen(false);
    }
  }, [isFilterPanelOpen]);
  useEffect(() => {
    if (!isReceiptStatusFilterOpen) return;
    const handleDocumentClick = (event: MouseEvent) => {
      if (
        receiptStatusFilterRef.current &&
        !receiptStatusFilterRef.current.contains(event.target as Node)
      ) {
        setIsReceiptStatusFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleDocumentClick);
    return () =>
      document.removeEventListener('mousedown', handleDocumentClick);
  }, [isReceiptStatusFilterOpen]);
  useEffect(() => {
    if (!isStockStatusFilterOpen) return;
    const handleDocumentClick = (event: MouseEvent) => {
      if (
        stockStatusFilterRef.current &&
        !stockStatusFilterRef.current.contains(event.target as Node)
      ) {
        setIsStockStatusFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleDocumentClick);
    return () =>
      document.removeEventListener('mousedown', handleDocumentClick);
  }, [isStockStatusFilterOpen]);
  useEffect(() => {
    if (!draftFilters.warehouse || !draftFilters.location) return;
    const hasLocation = availableLocationOptions.some(
      (location) => location.name === draftFilters.location,
    );
    if (hasLocation) return;
    setDraftFilters((current) => ({ ...current, location: '' }));
  }, [
    availableLocationOptions,
    draftFilters.location,
    draftFilters.warehouse,
  ]);
  useEffect(() => {
    if (!currentEmployeeId) {
      setSavedFilters([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const remote =
          await listSavedFilters<WarehouseFilters>('warehouse');
        if (remote.length === 0) {
          try {
            const legacy = (
              JSON.parse(
                window.localStorage.getItem(
                  savedWarehouseFiltersStorageKey,
                ) ?? '[]',
              ) as SavedWarehouseFilter[]
            ).filter(
              (item) =>
                item?.employeeId === currentEmployeeId ||
                (!item?.employeeId &&
                  item?.employeeName === currentEmployeeName),
            );
            const migrated: SavedWarehouseFilter[] = [];
            for (const item of legacy) {
              try {
                const created = await createSavedFilterRequest({
                  scope: 'warehouse',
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
                  tab: created.tab as WarehouseTab,
                  filters: created.filters,
                  createdAt: created.createdAt,
                });
              } catch {
                // skip
              }
            }
            if (migrated.length > 0) {
              try {
                window.localStorage.removeItem(
                  savedWarehouseFiltersStorageKey,
                );
              } catch {
                // ignore
              }
              if (!cancelled) {
                setSavedFilters(migrated);
              }
              return;
            }
          } catch {
            // ignore legacy parse
          }
        }
        if (!cancelled) {
          setSavedFilters(
            remote.map((item) => ({
              id: item.id,
              employeeId: item.employeeId,
              name: item.name,
              icon: item.icon,
              tab: item.tab as WarehouseTab,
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
              : t('warehouse.messages.errors.loadFailed', {
                  defaultValue: 'Failed to load saved filters.',
                }),
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentEmployeeId, currentEmployeeName, onError, t]);

  useEffect(() => {
    const storageKey = getWarehouseFiltersStorageKey(currentEmployeeId);
    const receiptStatus =
      appliedFilters.statuses.length === 1
        ? appliedFilters.statuses[0]
        : appliedFilters.statuses.length === 0
          ? 'all'
          : appliedFilters.statuses;

    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          activeTab,
          query,
          searchMode,
          settingsTab,
          currentPage,
          stockView,
          receiptsView,
          receiptStatus,
          receiptStatuses: appliedFilters.statuses,
          statuses: appliedFilters.statuses,
          stockStatuses: appliedFilters.stockStatuses,
          favoritesOnly: appliedFilters.favoritesOnly,
          statusSelectionExplicit: true,
        }),
      );
    } catch {
      // Ignore localStorage write errors.
    }
  }, [
    activeTab,
    appliedFilters.favoritesOnly,
    appliedFilters.statuses,
    appliedFilters.stockStatuses,
    currentEmployeeId,
    currentPage,
    query,
    receiptsView,
    searchMode,
    settingsTab,
    stockView,
  ]);

  useEffect(() => {
    setAdministrators((current) => {
      const currentByEmployee = current.reduce<
        Record<string, Administrator>
      >((acc, administrator) => {
        acc[administrator.employeeId] = administrator;
        return acc;
      }, {});
      const firstActiveWarehouse =
        warehouses.find((warehouse) => warehouse.isActive) ?? null;
      return activeEmployees.map(
        (employee) =>
          currentByEmployee[employee.id] ?? {
            employeeId: employee.id,
            warehouseIds: firstActiveWarehouse
              ? [firstActiveWarehouse.id]
              : [],
            defaultWarehouseId: firstActiveWarehouse?.id ?? '',
            defaultLocationId:
              firstActiveWarehouse?.locations[0]?.id ?? '',
          },
      );
    });
  }, [activeEmployees, warehouses]);

  const saveServiceCenter = () => {
    const normalizedName = serviceCenterForm.name.trim();
    if (!normalizedName) return;
    const nextServiceCenters =
      serviceCenterModalId === 'new'
        ? [
            ...serviceCenters,
            {
              id: `sc-${Date.now()}`,
              name: normalizedName,
              color: serviceCenterForm.color,
              address: serviceCenterForm.address.trim(),
              phone: serviceCenterForm.phone.trim(),
            },
          ]
        : serviceCenters.map((x) =>
            x.id === serviceCenterModalId
              ? {
                  ...x,
                  name: normalizedName,
                  color: serviceCenterForm.color,
                  address: serviceCenterForm.address.trim(),
                  phone: serviceCenterForm.phone.trim(),
                }
              : x,
          );
    setServiceCenters(nextServiceCenters);
    setServiceCenterModalId(null);
    void persistWarehouseSettings({
      serviceCenters: nextServiceCenters,
      successMessage: i18n.t(
        'warehouse.messages.success.serviceCenterSaved',
      ),
    });
  };

  const normalizeAdministratorsForWarehouses = (
    currentAdministrators: Administrator[],
    nextWarehouses: WarehouseItem[],
  ) => {
    const warehouseById = new Map(
      nextWarehouses.map((warehouse) => [warehouse.id, warehouse]),
    );
    return currentAdministrators.map((administrator) => {
      const warehouseIds = administrator.warehouseIds.filter(
        (warehouseId) => warehouseById.has(warehouseId),
      );
      const activeWarehouseIds = warehouseIds.filter(
        (warehouseId) => warehouseById.get(warehouseId)?.isActive,
      );
      const defaultWarehouse = warehouseById.get(
        administrator.defaultWarehouseId,
      );
      const hasValidDefaultWarehouse =
        defaultWarehouse?.isActive &&
        warehouseIds.includes(administrator.defaultWarehouseId);
      const hasValidDefaultLocation =
        hasValidDefaultWarehouse &&
        defaultWarehouse.locations.some(
          (location) =>
            location.id === administrator.defaultLocationId,
        );

      if (hasValidDefaultWarehouse && hasValidDefaultLocation) {
        return { ...administrator, warehouseIds };
      }

      const fallbackWarehouseId = activeWarehouseIds[0] ?? '';
      const fallbackWarehouse = warehouseById.get(
        fallbackWarehouseId,
      );
      return {
        ...administrator,
        warehouseIds,
        defaultWarehouseId: fallbackWarehouseId,
        defaultLocationId: fallbackWarehouse?.locations[0]?.id ?? '',
      };
    });
  };

  const saveWarehouse = () => {
    const normalizedName = warehouseForm.name.trim();
    const normalizedLocations = warehouseForm.locations
      .map((location, index) => ({
        id: location.id || `l-${Date.now()}-${index}`,
        name: location.name.trim(),
      }))
      .filter((location) => location.name);
    const uniqueLocationNames = new Set(
      normalizedLocations.map((location) =>
        location.name.toLowerCase(),
      ),
    );
    if (
      !normalizedName ||
      !warehouseForm.serviceCenterId ||
      normalizedLocations.length === 0 ||
      uniqueLocationNames.size !== normalizedLocations.length
    )
      return;
    const locations = normalizedLocations;
    const nextWarehouses =
      warehouseModalId === 'new'
        ? [
            ...warehouses,
            {
              id: `w-${Date.now()}`,
              name: normalizedName,
              isActive: warehouseForm.isActive,
              serviceCenterId: warehouseForm.serviceCenterId,
              receiptAddress: warehouseForm.receiptAddress.trim(),
              receiptPhone: warehouseForm.receiptPhone.trim(),
              locations,
            },
          ]
        : warehouses.map((x) =>
            x.id === warehouseModalId
              ? {
                  ...x,
                  name: normalizedName,
                  isActive: warehouseForm.isActive,
                  serviceCenterId: warehouseForm.serviceCenterId,
                  receiptAddress: warehouseForm.receiptAddress.trim(),
                  receiptPhone: warehouseForm.receiptPhone.trim(),
                  locations,
                }
              : x,
          );
    const nextAdministrators = normalizeAdministratorsForWarehouses(
      administrators,
      nextWarehouses,
    );
    setWarehouses(nextWarehouses);
    setAdministrators(nextAdministrators);
    setWarehouseModalId(null);
    void persistWarehouseSettings({
      warehouses: nextWarehouses,
      administrators: nextAdministrators,
      successMessage: i18n.t(
        'warehouse.messages.success.warehouseSaved',
      ),
    });
  };
  const createReceipt = () => {
    if (!receiptForm.supplierId || !receiptForm.productName.trim())
      return;
    const supplier = suppliers.find(
      (item) => item.id === receiptForm.supplierId,
    );
    const quantity = Number(receiptForm.quantity) || 0;
    const price = parseDecimal(receiptForm.price) || 0;
    if (quantity <= 0 || price < 0) return;

    const amount = quantity * price;
    const now = new Date().toISOString();
    setManualReceiptRows((current) => [
      {
        id: `manual-${Date.now()}`,
        number: `R-${23000 + current.length + 1}`,
        productName: receiptForm.productName.trim(),
        quantity,
        price,
        amount,
        paid: amount,
        supplierName: supplier?.name || 'Supplier',
        createdAt: now,
        acceptedBy: t('common.administrator'),
        approvedBy: '-',
        acceptedAt: now,
        status: 'new',
        orderStatus: 'request',
        paymentStatus: 'pending',
        note: receiptForm.note.trim() || 'L',
      },
      ...current,
    ]);

    onProductChange('name', receiptForm.productName.trim());
    onProductChange('article', '');
    onProductChange(
      'serialNumber',
      `REC-${Date.now().toString().slice(-6)}`,
    );
    onProductChange('price', String(price));
    onProductChange('quantity', String(quantity));
    onProductChange(
      'purchasePlace',
      supplier?.name || i18n.t('common.supplier'),
    );
    onProductChange('purchaseDate', now.slice(0, 10));
    onProductChange('note', receiptForm.note.trim());
    onProductSubmit();

    setReceiptForm({
      supplierId: '',
      productName: '',
      price: '0',
      quantity: '1',
      note: '',
    });
    setIsReceiptModalOpen(false);
  };
  const applyFilters = () => {
    setAppliedFilters({
      ...draftFilters,
      name: draftFilters.name.trim(),
      serial: draftFilters.serial.trim(),
      article: draftFilters.article.trim(),
      warehouse: draftFilters.warehouse.trim(),
      supplier: draftFilters.supplier.trim(),
      buyer: draftFilters.buyer.trim(),
      favoritesOnly: draftFilters.favoritesOnly,
    });
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
  };
  const resetFilters = () => {
    setDraftFilters(initialWarehouseFilters);
    setAppliedFilters(initialWarehouseFilters);
    setCurrentPage(1);
  };
  const toggleReceiptFavoritesOnly = () => {
    const nextFilters = {
      ...appliedFilters,
      favoritesOnly: !appliedFilters.favoritesOnly,
    };
    setDraftFilters(nextFilters);
    setAppliedFilters(nextFilters);
    setCurrentPage(1);
  };
  const toggleReceiptStatusChip = (status: ReceiptStatus) => {
    const nextStatuses = toggleSingleStatus(appliedFilters.statuses, status);
    const nextFilters: WarehouseFilters = {
      ...appliedFilters,
      statuses: nextStatuses,
      statusSelectionExplicit: true,
    };
    setDraftFilters((current) => ({
      ...current,
      statuses: nextStatuses,
      statusSelectionExplicit: true,
    }));
    setAppliedFilters(nextFilters);
    setCurrentPage(1);
  };
  const toggleAllReceiptStatusChips = () => {
    const nextStatuses = toggleAllStatuses(
      appliedFilters.statuses,
      receiptStatusFilterOptions,
    );
    const nextFilters: WarehouseFilters = {
      ...appliedFilters,
      statuses: nextStatuses,
      statusSelectionExplicit: true,
    };
    setDraftFilters((current) => ({
      ...current,
      statuses: nextStatuses,
      statusSelectionExplicit: true,
    }));
    setAppliedFilters(nextFilters);
    setCurrentPage(1);
  };
  const toggleStockStatusChip = (status: StockStatusChip) => {
    const nextStockStatuses = toggleStockStatusFilter(
      appliedFilters.stockStatuses,
      status,
    );
    setDraftFilters((current) => ({
      ...current,
      stockStatuses: nextStockStatuses,
    }));
    setAppliedFilters((current) => ({
      ...current,
      stockStatuses: nextStockStatuses,
    }));
    setCurrentPage(1);
  };
  const toggleAllStockStatusChips = () => {
    const nextStockStatuses = toggleAllStockStatusFilters(
      appliedFilters.stockStatuses,
    );
    setDraftFilters((current) => ({
      ...current,
      stockStatuses: nextStockStatuses,
    }));
    setAppliedFilters((current) => ({
      ...current,
      stockStatuses: nextStockStatuses,
    }));
    setCurrentPage(1);
  };
  const changeStockView = (view: StockViewMode) => {
    setStockView(view);
    setCurrentPage(1);
  };
  const changeReceiptsView = (view: ReceiptsViewMode) => {
    setReceiptsView(view);
    setCurrentPage(1);
  };
  const toggleGroupSelection = (productIds: string[]) => {
    setSelectedStockProductIds((current) => {
      const allSelected = productIds.every((productId) =>
        current.includes(productId),
      );
      if (allSelected) {
        return current.filter(
          (productId) => !productIds.includes(productId),
        );
      }
      return Array.from(new Set([...current, ...productIds]));
    });
  };
  const toggleReceiptFavorite = async (receipt: ReceiptRow) => {
    if (!receipt.supplierOrderId) return;
    if (!canManageSupplierOrders) {
      onError(
        i18n.t(
          'orders.supplierOrders.messages.errors.noManagePermission',
        ),
      );
      return;
    }

    try {
      await updateSupplierOrderFavoriteMutation.mutateAsync({
        supplierOrderId: receipt.supplierOrderId,
        payload: {
          isFavorite: receipt.supplierOrderIsFavorite !== true,
        },
      });
      await refreshSupplierOrders();
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : i18n.t(
              'orders.supplierOrders.messages.errors.failedUpdateStar',
            ),
      );
    }
  };
  const saveCurrentFilter = () => {
    const filterName = newFilterName.trim();
    if (!filterName || !currentEmployeeId) return;
    const saveSession = saveFilterDrawerSessionRef.current;
    const filters: WarehouseFilters = {
      ...draftFilters,
      name: draftFilters.name.trim(),
      serial: draftFilters.serial.trim(),
      article: draftFilters.article.trim(),
      warehouse: draftFilters.warehouse.trim(),
      supplier: draftFilters.supplier.trim(),
      buyer: draftFilters.buyer.trim(),
      statuses: draftFilters.statuses,
      stockStatuses: draftFilters.stockStatuses,
      favoritesOnly: draftFilters.favoritesOnly,
      statusSelectionExplicit: true,
    };
    void (async () => {
      try {
        const created = await createSavedFilterRequest({
          scope: 'warehouse',
          tab: activeTab,
          name: filterName,
          icon: newFilterIcon,
          filters,
        });
        setSavedFilters((current) => [
          {
            id: created.id,
            employeeId: created.employeeId,
            name: created.name,
            icon: created.icon,
            tab: created.tab as WarehouseTab,
            filters: created.filters,
            createdAt: created.createdAt,
          },
          ...current,
        ]);
        if (saveFilterDrawerSessionRef.current === saveSession) {
          setIsSaveFilterDrawerOpen(false);
          setNewFilterName('');
          setNewFilterIcon(warehouseFilterIconOptions[0]);
        }
        onSuccess(
          t('warehouse.messages.success.filterSaved', {
            defaultValue: 'Filter saved.',
          }),
        );
      } catch (error) {
        onError(
          error instanceof Error
            ? error.message
            : t('warehouse.messages.errors.saveFailed', {
                defaultValue: 'Failed to save filter.',
              }),
        );
      }
    })();
  };
  const applySavedFilter = (savedFilter: SavedWarehouseFilter) => {
    const nextFilters = normalizeWarehouseFilters(
      savedFilter.filters,
    );
    setDraftFilters(nextFilters);
    setAppliedFilters(nextFilters);
    setCurrentPage(1);
    setIsSaveFilterDrawerOpen(false);
    setIsFilterPanelOpen(false);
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
            : t('warehouse.messages.errors.saveFailed', {
                defaultValue: 'Failed to delete filter.',
              }),
        );
      }
    })();
  };
  const toggleReceiptStatusFilter = (status: ReceiptStatus) => {
    setDraftFilters((current) => ({
      ...current,
      statuses: toggleSingleStatus(current.statuses, status),
      statusSelectionExplicit: true,
    }));
  };
  const toggleAllReceiptStatuses = () => {
    setDraftFilters((current) => ({
      ...current,
      statuses: toggleAllStatuses(
        current.statuses,
        receiptStatusFilterOptions,
      ),
      statusSelectionExplicit: true,
    }));
  };
  const toggleColumnVisibility = (
    columnKey: StockColumnKey | ReceiptsColumnKey,
  ) => {
    if (!activeColumnsTab) return;
    const availableColumns =
      availableWarehouseColumns[activeColumnsTab];
    const lockedColumns = lockedWarehouseColumns[activeColumnsTab];
    if (
      !availableColumns.includes(columnKey as never) ||
      lockedColumns.includes(columnKey as never)
    ) {
      return;
    }
    setVisibleColumns((current) => {
      const currentColumns = current[activeColumnsTab];
      const currentColumnsSet = new Set<string>(
        currentColumns as string[],
      );
      if (
        currentColumnsSet.has(columnKey) &&
        currentColumns.length <= 1
      ) {
        return current;
      }
      const nextColumns = currentColumnsSet.has(columnKey)
        ? currentColumns.filter((key) => key !== columnKey)
        : availableColumns.filter(
            (key) => key === columnKey || currentColumnsSet.has(key),
          );
      return {
        ...current,
        [activeColumnsTab]: nextColumns,
      };
    });
  };
  const submitTransfer = async () => {
    if (!activeTransferProduct) return;
    const targetWarehouse = warehouses.find(
      (warehouse) => warehouse.id === transferForm.toWarehouseId,
    );
    const targetLocation = targetWarehouse?.locations.find(
      (location) => location.id === transferForm.toLocationId,
    );
    const sourceMeta =
      productWarehouseMetaById[activeTransferProduct.id];

    if (!targetWarehouse || !targetLocation) {
      onError(i18n.t('warehouse.messages.errors.selectTarget'));
      return;
    }
    if (!targetWarehouse.isActive) {
      onError(i18n.t('warehouse.messages.errors.inactiveWarehouse'));
      return;
    }

    if (
      sourceMeta?.warehouseId === targetWarehouse.id &&
      sourceMeta?.locationId === targetLocation.id
    ) {
      onError(i18n.t('warehouse.messages.errors.alreadyInLocation'));
      return;
    }

    const wasTransferred = await onProductTransfer(
      activeTransferProduct,
      {
        warehouseId: targetWarehouse.id,
        locationId: targetLocation.id,
        note: transferForm.note.trim(),
      },
    );

    if (!wasTransferred) return;

    setTransferHistory((current) => [
      {
        id: `transfer-${Date.now()}`,
        productName: activeTransferProduct.name,
        serialNumber: activeTransferProduct.serialNumber,
        fromWarehouseName: sourceMeta?.warehouseName ?? '-',
        fromLocationName: sourceMeta?.locationName ?? '-',
        toWarehouseName: targetWarehouse.name,
        toLocationName: targetLocation.name,
        note: transferForm.note.trim(),
        createdAt: new Date().toISOString(),
        createdBy: currentEmployeeName || t('common.administrator'),
      },
      ...current,
    ]);
    setTransferForm((current) => ({
      ...current,
      productId: '',
      note: '',
    }));
    onSuccess(
      i18n.t('warehouse.messages.success.productTransferred'),
    );
  };

  const submitBatchTransfer = async () => {
    const targetWarehouse = warehouses.find(
      (warehouse) => warehouse.id === transferForm.toWarehouseId,
    );
    const targetLocation = targetWarehouse?.locations.find(
      (location) => location.id === transferForm.toLocationId,
    );
    if (!targetWarehouse || !targetLocation) {
      onError(i18n.t('warehouse.messages.errors.selectTarget'));
      return;
    }
    if (!targetWarehouse.isActive) {
      onError(i18n.t('warehouse.messages.errors.inactiveWarehouse'));
      return;
    }

    const { movers } = classifyTransferProducts(
      batchResolution.activeProducts,
      productWarehouseMetaById,
      targetWarehouse.id,
      targetLocation.id,
    );
    if (movers.length === 0) return;

    const transferHandler = onProductsTransfer ?? onTransferProducts;
    if (!transferHandler) return;

    const { moved, failed } = await transferHandler(movers, {
      warehouseId: targetWarehouse.id,
      locationId: targetLocation.id,
      note: transferForm.note.trim(),
    });

    if (moved.length > 0) {
      const newHistoryRows: TransferHistoryRow[] = moved.map((p) => {
        const sourceMeta = productWarehouseMetaById[p.id];
        return {
          id: `transfer-${p.id}-${Date.now()}`,
          productName: p.name,
          serialNumber: p.serialNumber,
          fromWarehouseName: sourceMeta?.warehouseName ?? '-',
          fromLocationName: sourceMeta?.locationName ?? '-',
          toWarehouseName: targetWarehouse.name,
          toLocationName: targetLocation.name,
          note: transferForm.note.trim(),
          createdAt: new Date().toISOString(),
          createdBy: currentEmployeeName || t('common.administrator'),
        };
      });
      setTransferHistory((current) => [...newHistoryRows, ...current]);

      const movedIds = new Set(moved.map((p) => p.id));
      setSelectedStockProductIds((current) =>
        current.filter((id) => !movedIds.has(id)),
      );
    }

    if (failed.length > 0) {
      const failedSerials = failed
        .map((p) => p.serialNumber?.trim() || p.id)
        .join(', ');
      onError(
        i18n.t('warehouse.transfer.summaryPartialError', {
          failedSerials,
          movedCount: moved.length,
        }),
      );
    } else if (moved.length > 0) {
      onSuccess(
        i18n.t('warehouse.transfer.summarySuccess', {
          count: moved.length,
        }),
      );
    }

    if (transferBatch?.type === 'unit' && moved.length > 0) {
      setTransferBatch(null);
      setTransferForm({
        productId: '',
        toWarehouseId: '',
        toLocationId: '',
        note: '',
      });
    }
  };

  const handleStockDelete = (productOrProducts: Product | Product[]) => {
    if (!Array.isArray(productOrProducts)) {
      onProductDelete(productOrProducts);
      return;
    }
    const { deletable, blocked } = partitionDeleteProducts(
      productOrProducts,
      salesByProductId,
    );
    if (deletable.length === 0) {
      const blockedSerials = blocked
        .map((p) => p.serialNumber?.trim() || p.id)
        .join(', ');
      onError(
        i18n.t('warehouse.messages.errors.allBlockedSalesHistory', {
          serials: blockedSerials,
        }),
      );
      return;
    }
    setDeleteConfirmState({
      isOpen: true,
      modelName: productOrProducts[0]?.name ?? '',
      deletable,
      blocked,
    });
  };

  const confirmBatchDelete = async () => {
    if (!deleteConfirmState) return;
    const { deletable } = deleteConfirmState;
    const deleteHandler = onProductsDelete ?? onDeleteProducts;
    if (!deleteHandler) return;

    try {
      const { deleted, failed } = await deleteHandler(deletable);
      const deletedIds = new Set(deleted.map((p) => p.id));
      setSelectedStockProductIds((current) =>
        current.filter((id) => !deletedIds.has(id)),
      );

      if (failed.length > 0) {
        const failedSerials = failed
          .map((p) => p.serialNumber?.trim() || p.id)
          .join(', ');
        onError(
          i18n.t('warehouse.messages.errors.batchDeleteFailed', {
            failedSerials,
            deletedCount: deleted.length,
          }),
        );
      } else if (deleted.length > 0) {
        onSuccess(
          i18n.t('warehouse.messages.success.batchDeleted', {
            count: deleted.length,
          }),
        );
      }
    } finally {
      setDeleteConfirmState(null);
    }
  };

  const handleStockTransfer = (productOrProducts: Product | Product[]) => {
    if (!Array.isArray(productOrProducts)) {
      if (!movableProductIdSet.has(productOrProducts.id)) return;
      setTransferBatch({ type: 'unit', productId: productOrProducts.id });
      setTransferForm({
        productId: productOrProducts.id,
        toWarehouseId: '',
        toLocationId: '',
        note: '',
      });
      handleTabChange('transfers');
      return;
    }

    const movableProducts = productOrProducts.filter((product) =>
      movableProductIdSet.has(product.id),
    );
    if (movableProducts.length === 0) return;
    const groupId = getStockModelGroupId(movableProducts[0]);
    const isSameGroup =
      transferBatch?.type === 'group' && transferBatch.groupId === groupId;

    setTransferBatch({ type: 'group', groupId });
    handleTabChange('transfers');

    if (!isSameGroup) {
      setTransferForm({
        productId: '',
        toWarehouseId: '',
        toLocationId: '',
        note: '',
      });
    }
  };

  const handleRemoveBatchItem = (product: Product) => {
    if (transferBatch?.type === 'unit') {
      setTransferBatch(null);
      setTransferForm({
        productId: '',
        toWarehouseId: '',
        toLocationId: '',
        note: '',
      });
      return;
    }
    setSelectedStockProductIds((current) =>
      current.filter((id) => id !== product.id),
    );
  };

  return (
    <section className='orders-page warehouse-panel'>
      <div
        className='orders-tabs'
        role='tablist'
        aria-label={t('warehouse.tabs.ariaLabel')}
      >
        {tabs.map((tab) => (
          <a
            key={tab.key}
            href={getDashboardHref('warehouse', { warehouseTab: tab.key })}
            role='tab'
            aria-selected={tab.key === activeTab}
            className={
              tab.key === activeTab
                ? 'orders-tab orders-tab-active'
                : 'orders-tab'
            }
            onClick={(event) => {
              if (!isPlainLeftClick(event)) return;
              event.preventDefault();
              handleTabChange(tab.key);
            }}
          >
            <span>{t(tab.labelKey)}</span>
            {tab.badge ? <strong className='warehouse-tab-badge'>{tab.badge}</strong> : null}
          </a>
        ))}
      </div>

      {activeTab !== 'settings' && activeTab !== 'information' ? (
        <WarehouseToolbar
          activeTab={activeTab}
          stockSummaryText={stockSummaryText}
          headerActions={
            activeTab === 'receipts' && canManageSupplierOrders ? (
              <button
                type='button'
                className='orders-create-button'
                onClick={() => {
                  setEditingSupplierOrder(null);
                  setIsSupplierOrderModalOpen(true);
                }}
              >
                {t('warehouse.receipts.createOrder')}
              </button>
            ) : null
          }
          selectedProductCount={selectedStockProductIds.length}
          selectedSerialCount={
            selectedStockProductsWithSerials.length
          }
          activeColumnsTab={activeColumnsTab}
          columnsMenuRef={columnsMenuRef}
          isColumnsMenuOpen={isColumnsMenuOpen}
          visibleColumnKeySet={visibleColumnKeySet}
          activeFilterCount={activeFilterCount}
          favoritesOnly={appliedFilters.favoritesOnly}
          query={query}
          searchMode={searchMode}
          searchPlaceholder={searchPlaceholder}
          stockView={stockView}
          receiptsView={receiptsView}
          appliedReceiptStatuses={appliedFilters.statuses}
          showReceiptStatusChips={!isFilterPanelOpen}
          appliedStockStatuses={appliedFilters.stockStatuses}
          showStockStatusChips={!isFilterPanelOpen}
          onPrintSelectedSerials={printSelectedStockSerials}
          onClearSelection={() => setSelectedStockProductIds([])}
          onToggleColumnsMenu={() =>
            setIsColumnsMenuOpen((current) => !current)
          }
          onToggleColumnVisibility={toggleColumnVisibility}
          onToggleFilters={() =>
            setIsFilterPanelOpen((current) => !current)
          }
          onToggleFavoritesOnly={toggleReceiptFavoritesOnly}
          onStockViewChange={changeStockView}
          onReceiptsViewChange={changeReceiptsView}
          onToggleReceiptStatus={toggleReceiptStatusChip}
          onToggleAllReceiptStatuses={toggleAllReceiptStatusChips}
          onToggleStockStatus={toggleStockStatusChip}
          onToggleAllStockStatuses={toggleAllStockStatusChips}
          setQuery={setQuery}
          setSearchMode={setSearchMode}
          setCurrentPage={setCurrentPage}
        />
      ) : null}
      {activeTab !== 'settings' && activeTab !== 'information' ? (
        <section
          className={
            isFilterPanelOpen
              ? 'orders-filter-panel orders-filter-panel-open'
              : 'orders-filter-panel'
          }
        >
          <button
            type='button'
            className='orders-filter-panel-close'
            aria-label={t('orders.filters.closePanel')}
            onClick={() => setIsFilterPanelOpen(false)}
          >
            &times;
          </button>
          <div className='orders-filter-saved-row'>
            <strong>{t('orders.filters.savedLabel')}</strong>
            <div className='orders-filter-saved-list'>
              {employeeSavedFilters.length > 0 ? (
                employeeSavedFilters.map((savedFilter) => (
                  <div
                    key={savedFilter.id}
                    className='orders-filter-saved-item'
                  >
                    <button
                      type='button'
                      className='orders-filter-saved-button'
                      onClick={() => applySavedFilter(savedFilter)}
                    >
                      {`${savedFilter.icon} ${savedFilter.name}`}
                    </button>
                    <button
                      type='button'
                      className='orders-filter-delete-button'
                      onClick={() =>
                        removeSavedFilter(savedFilter.id)
                      }
                      aria-label={t('orders.filters.deleteFilter', {
                        name: savedFilter.name,
                      })}
                    >
                      x
                    </button>
                  </div>
                ))
              ) : (
                <small>{t('orders.filters.noSaved')}</small>
              )}
            </div>
            <button
              type='button'
              className='toolbar-square-button'
              aria-label={t('orders.filters.saveFilter')}
              onClick={() => {
                saveFilterDrawerSessionRef.current += 1;
                setIsSaveFilterDrawerOpen(true);
              }}
            >
              +
            </button>
          </div>
          <div className='orders-filter-grid'>
            <label className='orders-filter-field'>
              <span>{t('warehouse.filters.byName')}</span>
              <input
                type='text'
                value={draftFilters.name}
                onChange={(event) =>
                  setDraftFilters((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder={t(
                  'warehouse.filters.productNamePlaceholder',
                )}
              />
            </label>
            {activeTab === 'stock' ? (
              <label className='orders-filter-field'>
                <span>{t('warehouse.filters.bySerial')}</span>
                <input
                  type='text'
                  value={draftFilters.serial}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      serial: event.target.value,
                    }))
                  }
                  placeholder={t(
                    'warehouse.filters.serialPlaceholder',
                  )}
                />
              </label>
            ) : null}
            {activeTab === 'stock' ? (
              <label className='orders-filter-field'>
                <span>{t('warehouse.filters.byArticle')}</span>
                <input
                  type='text'
                  value={draftFilters.article}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      article: event.target.value,
                    }))
                  }
                  placeholder={t(
                    'warehouse.filters.articlePlaceholder',
                  )}
                />
              </label>
            ) : null}
            {activeTab === 'stock' ? (
              <label className='orders-filter-field'>
                <span>{t('orders.filters.warehouse')}</span>
                <select
                  value={draftFilters.warehouse}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      warehouse: event.target.value,
                    }))
                  }
                >
                  <option value=''>{t('orders.filters.all')}</option>
                  {warehouseOptions.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.name}>
                      {warehouse.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className='orders-filter-field'>
              <span>{t('common.supplier')}</span>
              <input
                list='warehouse-supplier-options'
                type='text'
                value={draftFilters.supplier}
                onChange={(event) =>
                  setDraftFilters((current) => ({
                    ...current,
                    supplier: event.target.value,
                  }))
                }
                placeholder={t(
                  'warehouse.filters.supplierPlaceholder',
                )}
              />
              <datalist id='warehouse-supplier-options'>
                {supplierOptions.map((supplierName) => (
                  <option key={supplierName} value={supplierName} />
                ))}
              </datalist>
            </label>
            <label className='orders-filter-field'>
              <span>{t('warehouse.filters.buyer')}</span>
              <select
                value={draftFilters.buyer}
                onChange={(event) =>
                  setDraftFilters((current) => ({
                    ...current,
                    buyer: event.target.value,
                  }))
                }
              >
                <option value=''>{t('orders.filters.all')}</option>
                {buyerOptions.map((buyer) => (
                  <option key={buyer} value={buyer}>
                    {buyer}
                  </option>
                ))}
              </select>
            </label>
            {activeTab === 'stock' ? (
              <label className='orders-filter-field'>
                <span>{t('warehouse.filters.location')}</span>
                <select
                  value={draftFilters.location}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      location: event.target.value,
                    }))
                  }
                >
                  <option value=''>{t('orders.filters.all')}</option>
                  {availableLocationOptions.map((location) => (
                    <option key={location.id} value={location.name}>
                      {location.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {activeTab === 'stock' ? (
              <div
                className='orders-filter-field orders-filter-status-field'
                ref={stockStatusFilterRef}
              >
                <span>{t('warehouse.filters.status')}</span>
                <button
                  type='button'
                  className='orders-filter-status-toggle'
                  aria-expanded={isStockStatusFilterOpen}
                  onClick={() =>
                    setIsStockStatusFilterOpen((current) => !current)
                  }
                >
                  {appliedFilters.stockStatuses.includes('all')
                    ? t('orders.filters.all')
                    : appliedFilters.stockStatuses.length === 0
                      ? t('orders.filters.none')
                      : t('orders.filters.selectedCount', {
                          count: stockStatusChipOptions.filter((status) =>
                            appliedFilters.stockStatuses.includes(status),
                          ).length,
                        })}
                </button>
                {isStockStatusFilterOpen ? (
                  <div className='orders-filter-status-menu'>
                    <label className='orders-filter-status-all'>
                      <input
                        type='checkbox'
                        checked={appliedFilters.stockStatuses.includes('all')}
                        onChange={toggleAllStockStatusChips}
                      />
                      <strong>{t('warehouse.toolbar.statusAll')}</strong>
                    </label>
                    {stockStatusChipOptions.map((status) => (
                      <label key={status}>
                        <input
                          type='checkbox'
                          checked={appliedFilters.stockStatuses.includes(
                            status,
                          )}
                          onChange={() => toggleStockStatusChip(status)}
                        />
                        <span>{t(`warehouse.stockStatus.${status}`)}</span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            {activeTab === 'receipts' ? (
              <div
                className='orders-filter-field orders-filter-status-field'
                ref={receiptStatusFilterRef}
              >
                <span>{t('warehouse.filters.status')}</span>
                <button
                  type='button'
                  className='orders-filter-status-toggle'
                  aria-expanded={isReceiptStatusFilterOpen}
                  onClick={() =>
                    setIsReceiptStatusFilterOpen(
                      (current) => !current,
                    )
                  }
                >
                  {draftFilters.statuses.length ===
                  receiptStatusFilterOptions.length
                    ? t('orders.filters.all')
                    : draftFilters.statuses.length === 0
                      ? t('orders.filters.none')
                      : t('orders.filters.selectedCount', {
                          count: draftFilters.statuses.length,
                        })}
                </button>
                {isReceiptStatusFilterOpen ? (
                  <div className='orders-filter-status-menu'>
                    <label className='orders-filter-status-all'>
                      <input
                        type='checkbox'
                        checked={
                          draftFilters.statuses.length ===
                          receiptStatusFilterOptions.length
                        }
                        onChange={toggleAllReceiptStatuses}
                      />
                      <strong>{t('orders.filters.all')}</strong>
                    </label>
                    {receiptStatusFilterOptions.map((status) => (
                      <label key={status}>
                        <input
                          type='checkbox'
                          checked={draftFilters.statuses.includes(
                            status,
                          )}
                          onChange={() =>
                            toggleReceiptStatusFilter(status)
                          }
                        />
                        <span>
                          {t(
                            `warehouse.tables.receipts.status.${status}`,
                          )}
                        </span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            {activeTab === 'receipts' ? (
              <label className='orders-filter-field warehouse-favorites-filter'>
                <span>{t('warehouse.filters.starredOnly')}</span>
                <input
                  type='checkbox'
                  checked={draftFilters.favoritesOnly}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      favoritesOnly: event.target.checked,
                    }))
                  }
                />
              </label>
            ) : null}
          </div>
          <div className='orders-filter-actions'>
            <button
              type='button'
              className='toolbar-filter-button orders-filter-apply'
              onClick={applyFilters}
            >
              {t('orders.filters.apply')}
            </button>
            <button
              type='button'
              className='toolbar-filter-button'
              onClick={resetFilters}
            >
              {t('orders.filters.clear')}
            </button>
          </div>
        </section>
      ) : null}
      {isSaveFilterDrawerOpen ? (
        <div
          className='orders-filter-drawer-backdrop'
          onClick={() => setIsSaveFilterDrawerOpen(false)}
        >
          <aside
            className='orders-filter-drawer'
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <h3>{t('orders.filters.drawer.title')}</h3>
              <button
                type='button'
                aria-label={t('orders.filters.drawer.close')}
                onClick={() => setIsSaveFilterDrawerOpen(false)}
              >
                x
              </button>
            </header>
            <label className='orders-filter-field'>
              <span>{t('orders.filters.drawer.filterName')}</span>
              <input
                type='text'
                value={newFilterName}
                onChange={(event) =>
                  setNewFilterName(event.target.value)
                }
                placeholder={t(
                  'orders.filters.drawer.filterNamePlaceholder',
                )}
              />
            </label>
            <div className='orders-filter-icons'>
              <span>{t('orders.filters.drawer.chooseIcon')}</span>
              <div className='orders-filter-icons-grid'>
                {warehouseFilterIconOptions.map((icon) => (
                  <button
                    key={icon}
                    type='button'
                    className={
                      icon === newFilterIcon
                        ? 'orders-filter-icon-button orders-filter-icon-button-active'
                        : 'orders-filter-icon-button'
                    }
                    onClick={() => setNewFilterIcon(icon)}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </div>
            <div className='orders-filter-drawer-list'>
              <span>{t('orders.filters.drawer.yourSaved')}</span>
              {employeeSavedFilters.length > 0 ? (
                employeeSavedFilters.map((savedFilter) => (
                  <div
                    key={savedFilter.id}
                    className='orders-filter-drawer-item'
                  >
                    <button
                      type='button'
                      onClick={() => applySavedFilter(savedFilter)}
                    >
                      {`${savedFilter.icon} ${savedFilter.name}`}
                    </button>
                    <button
                      type='button'
                      className='orders-filter-delete-button'
                      onClick={() =>
                        removeSavedFilter(savedFilter.id)
                      }
                      aria-label={t('orders.filters.deleteFilter', {
                        name: savedFilter.name,
                      })}
                    >
                      x
                    </button>
                  </div>
                ))
              ) : (
                <small>
                  {t('orders.filters.drawer.noFiltersYet')}
                </small>
              )}
            </div>
            <footer>
              <button
                type='button'
                className='toolbar-filter-button orders-filter-apply'
                onClick={saveCurrentFilter}
              >
                {t('common.save')}
              </button>
              <button
                type='button'
                className='toolbar-filter-button'
                onClick={() => setIsSaveFilterDrawerOpen(false)}
              >
                {t('common.cancel')}
              </button>
            </footer>
          </aside>
        </div>
      ) : null}

      {activeTab === 'settings' ? (
        <WarehouseSettings
          tab={settingsTab}
          onTabChange={setSettingsTab}
          employees={activeEmployees}
          serviceCenters={serviceCenters}
          warehouses={warehouses}
          administrators={administrators}
          warehousesByServiceCenter={warehousesByServiceCenter}
          activeWarehousesByServiceCenter={
            activeWarehousesByServiceCenter
          }
          warehouseProductCounts={warehouseProductCounts}
          onCreateServiceCenter={() => {
            setServiceCenterModalId('new');
            setServiceCenterForm(toServiceCenterForm());
          }}
          onEditServiceCenter={(serviceCenter) => {
            setServiceCenterModalId(serviceCenter.id);
            setServiceCenterForm(toServiceCenterForm(serviceCenter));
          }}
          onCreateWarehouse={() => {
            setWarehouseModalId('new');
            setWarehouseForm(toWarehouseForm());
          }}
          onEditWarehouse={(warehouse) => {
            setWarehouseModalId(warehouse.id);
            setWarehouseForm(toWarehouseForm(warehouse));
          }}
          onAdministratorChange={setAdministrators}
          onSaveAdministrators={() =>
            void persistWarehouseSettings({
              administrators: normalizeAdministratorsForWarehouses(
                administrators,
                warehouses,
              ),
              successMessage: i18n.t(
                'warehouse.messages.success.administratorSaved',
              ),
            })
          }
          isSaving={isWarehouseSettingsSaving}
        />
      ) : activeTab === 'information' ? (
        <WarehouseInformationPanel
          products={products}
          sales={sales}
          warehouses={warehouses}
          supplierOrders={supplierOrders}
          currentEmployeeId={currentEmployeeId}
        />
      ) : activeTab === 'stock' ? (
        <>
          <StockTable
            products={
              stockView === 'models'
                ? paginatedStockGroups.flatMap(
                    (group) => group.products,
                  )
                : paginatedProducts
            }
            groups={
              stockView === 'models'
                ? paginatedStockGroups
                : undefined
            }
            view={stockView}
            isLoading={isLoading || isStockColdPending}
            visibleColumns={visibleColumns.stock}
            selectedProductIds={selectedStockProductIds}
            movableProductIds={movableProductIdSet}
            warehouses={warehouses}
            serviceCenters={serviceCenters}
            salesByProductId={salesByProductId}
            supplierOrdersByProductId={supplierOrdersByProductId}
            productWarehouseMetaById={productWarehouseMetaById}
            onToggleProductSelection={(productId) =>
              setSelectedStockProductIds((current) =>
                current.includes(productId)
                  ? current.filter((id) => id !== productId)
                  : [...current, productId],
              )
            }
            onTogglePageSelection={() => {
              const pageIds =
                stockView === 'models'
                  ? paginatedStockGroups.flatMap((group) =>
                      group.products.map((product) => product.id),
                    )
                  : paginatedProducts.map((product) => product.id);
              const isPageSelected = pageIds.every((productId) =>
                selectedStockProductIds.includes(productId),
              );
              setSelectedStockProductIds((current) =>
                isPageSelected
                  ? current.filter(
                      (productId) => !pageIds.includes(productId),
                    )
                  : Array.from(new Set([...current, ...pageIds])),
              );
            }}
            onToggleGroupSelection={toggleGroupSelection}
            onEdit={onProductEdit}
            onOpenModel={(product) =>
              setSelectedProductModelContext({
                name: product.name,
                printProduct: null,
              })
            }
            onOpenSerial={(product) =>
              setSelectedProductModelContext({
                name: product.name,
                printProduct: product,
              })
            }
            onDelete={handleStockDelete}
            onDeleteGroup={handleStockDelete}
            onTransfer={handleStockTransfer}
            onTransferGroup={handleStockTransfer}
            onOpenSaleCard={onOpenSaleCard}
            onOpenSupplierOrder={openSupplierOrderById}
          />
          {!(isLoading || isStockColdPending) ? (
            <PaginationPanel
              totalItems={
                stockView === 'models'
                  ? stockModelGroups.length
                  : filteredProducts.length
              }
              page={currentPage}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(nextPageSize) => {
                setPageSize(nextPageSize);
                setCurrentPage(1);
              }}
            />
          ) : null}
          {selectedProductModelContext ? (
            <ProductModelModal
              name={selectedProductModelContext.name}
              products={products}
              sales={salesForStock}
              stockStatuses={appliedFilters.stockStatuses}
              onOpenSaleCard={onOpenSaleCard}
              supplierOrders={supplierOrders}
              warehouses={warehouses}
              printForms={printForms}
              printProduct={selectedProductModelContext.printProduct}
              isSaving={isProductSaving}
              onClose={() => setSelectedProductModelContext(null)}
              onSave={onUpdateProductModel}
              onOpenSupplierOrder={openSupplierOrderById}
            />
          ) : null}
        </>
      ) : activeTab === 'receipts' ? (
        <>
          <ReceiptsTable
            receipts={
              receiptsView === 'orders'
                ? paginatedReceiptGroups.flatMap(
                    (group) => group.receipts,
                  )
                : paginatedReceipts
            }
            groups={
              receiptsView === 'orders'
                ? paginatedReceiptGroups
                : undefined
            }
            view={receiptsView}
            visibleColumns={visibleColumns.receipts}
            canManageSupplierOrders={canManageSupplierOrders}
            onToggleFavorite={(receipt) =>
              void toggleReceiptFavorite(receipt)
            }
            onOpenOrder={(receipt) => {
              if (!receipt.supplierOrderId) return;
              if (receipt.supplierOrderItemIndex === undefined)
                return;
              openSupplierOrderById(
                receipt.supplierOrderId,
                receipt.supplierOrderItemIndex,
              );
            }}
            onOpenGroupOrder={(groupId) => {
              openSupplierOrderById(groupId, null);
            }}
            onOpenProduct={(receipt) => {
              const matchedProduct = receipt.catalogProductId
                ? catalogProducts.find(
                    (product) =>
                      product.id === receipt.catalogProductId,
                  )
                : catalogProducts.find(
                    (product) =>
                      product.name.trim().toLowerCase() ===
                      receipt.productName.trim().toLowerCase(),
                  );
              if (!matchedProduct) {
                onError(
                  i18n.t(
                    'orders.supplierOrders.messages.errors.productNotFound',
                  ),
                );
                return;
              }
              setSelectedCatalogProductForEdit(matchedProduct);
            }}
            onOpenSupplier={(receipt) => {
              const supplierIdFromOrder = receipt.supplierOrderId
                ? supplierOrders.find(
                    (order) => order.id === receipt.supplierOrderId,
                  )?.supplierId
                : undefined;
              const matchedSupplier =
                suppliers.find(
                  (supplier) =>
                    supplier.name.trim().toLowerCase() ===
                    receipt.supplierName.trim().toLowerCase(),
                ) ??
                suppliers.find(
                  (supplier) => supplier.id === supplierIdFromOrder,
                );
              if (!matchedSupplier) {
                onError(
                  i18n.t(
                    'orders.supplierOrders.messages.errors.supplierNotFound',
                  ),
                );
                return;
              }
              setSelectedSupplierForEdit(matchedSupplier);
            }}
          />
          <PaginationPanel
            totalItems={
              receiptsView === 'orders'
                ? receiptOrderGroups.length
                : filteredReceipts.length
            }
            page={currentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(nextPageSize) => {
              setPageSize(nextPageSize);
              setCurrentPage(1);
            }}
          />
        </>
      ) : activeTab === 'transfers' ? (
        <TransferWorkspace
          products={isStockColdPending ? [] : paginatedTransferProducts}
          selectableProducts={
            isStockColdPending ? [] : transferFilteredProducts
          }
          warehouses={warehouses.filter(
            (warehouse) => warehouse.isActive,
          )}
          productWarehouseMetaById={productWarehouseMetaById}
          form={transferForm}
          selectedProduct={activeTransferProduct}
          targetLocations={transferLocationOptions}
          history={transferHistory}
          isSaving={isProductSaving}
          isCheckingStock={isStockColdPending}
          onFormChange={setTransferForm}
          onSubmit={transferBatch ? submitBatchTransfer : submitTransfer}
          batchMode={transferBatch}
          batchProducts={batchResolution.activeProducts}
          onRemoveBatchItem={handleRemoveBatchItem}
        />
      ) : (
        <p className='empty-state'>{t('warehouse.emptySection')}</p>
      )}
      <ServiceCenterModal
        modalId={serviceCenterModalId}
        form={serviceCenterForm}
        onFormChange={setServiceCenterForm}
        onClose={() => setServiceCenterModalId(null)}
        onSubmit={saveServiceCenter}
      />

      <WarehouseEditModal
        modalId={warehouseModalId}
        form={warehouseForm}
        serviceCenters={serviceCenters}
        locationUsage={
          warehouseModalId && warehouseModalId !== 'new'
            ? (locationUsageByWarehouse[warehouseModalId] ?? {})
            : {}
        }
        onFormChange={setWarehouseForm}
        onClose={() => setWarehouseModalId(null)}
        onSubmit={saveWarehouse}
      />
      {deleteConfirmState?.isOpen ? (
        <Modal
          isOpen
          title={t('warehouse.modals.deleteGroup.title')}
          onClose={() => setDeleteConfirmState(null)}
          closeLabel={t('common.close')}
          className='warehouse-settings-modal'
          bodyClassName='warehouse-settings-modal-body'
          footerClassName='warehouse-settings-modal-footer'
          showDefaultFooter
          cancelLabel={t('common.cancel')}
          submitLabel={t('warehouse.modals.deleteGroup.delete')}
          onSubmit={confirmBatchDelete}
          canSubmit={!isProductSaving}
        >
          <div className='warehouse-delete-group-confirm'>
            <p>
              {t('warehouse.modals.deleteGroup.confirmQuestion', {
                count: deleteConfirmState.deletable.length,
                name: deleteConfirmState.modelName,
              })}
            </p>
            {(() => {
              const { visibleSerials, remainderCount } = getSerialPreview(
                deleteConfirmState.deletable,
                10,
              );
              return (
                <div className='warehouse-delete-group-serials'>
                  <strong>
                    {t('warehouse.transfer.stockTable.columns.serial')}:
                  </strong>{' '}
                  <span>
                    {visibleSerials.join(', ')}
                    {remainderCount > 0 ? (
                      <>
                        {' '}
                        <em>
                          {t('warehouse.modals.deleteGroup.andMore', {
                            count: remainderCount,
                          })}
                        </em>
                      </>
                    ) : null}
                  </span>
                </div>
              );
            })()}
            {deleteConfirmState.blocked.length > 0 ? (
              <p className='warehouse-transfer-hint warehouse-transfer-hint-warn'>
                {t('warehouse.modals.deleteGroup.blockedNotice')}{' '}
                {deleteConfirmState.blocked
                  .map((p) => p.serialNumber?.trim() || p.id)
                  .join(', ')}
              </p>
            ) : null}
          </div>
        </Modal>
      ) : null}
      {isReceiptModalOpen ? (
        <ModalShell
          title={t('warehouse.modals.createReceiptOrder')}
          onClose={() => setIsReceiptModalOpen(false)}
          onSubmit={createReceipt}
          submitLabel={
            isProductSaving ? '...' : t('warehouse.modals.create')
          }
          canSubmit={Boolean(
            receiptForm.supplierId &&
            receiptForm.productName.trim() &&
            Number(receiptForm.quantity) > 0,
          )}
        >
          <div className='warehouse-receipt-modal-grid'>
            <label className='field'>
              <span>{t('warehouse.modals.supplierRequired')}</span>
              <select
                value={receiptForm.supplierId}
                onChange={(event) =>
                  setReceiptForm((current) => ({
                    ...current,
                    supplierId: event.target.value,
                  }))
                }
              >
                <option value=''>
                  {t('warehouse.modals.supplierPlaceholder')}
                </option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>
            </label>
            <label className='field'>
              <span>{t('warehouse.modals.productRequired')}</span>
              <input
                value={receiptForm.productName}
                onChange={(event) =>
                  setReceiptForm((current) => ({
                    ...current,
                    productName: event.target.value,
                  }))
                }
                placeholder={t(
                  'warehouse.modals.productNamePlaceholder',
                )}
              />
            </label>
            <label className='field'>
              <span>{t('warehouse.modals.priceUah')}</span>
              <input
                type='text'
                inputMode='decimal'
                value={receiptForm.price}
                onChange={(event) =>
                  setReceiptForm((current) => ({
                    ...current,
                    price: normalizeDecimalInput(event.target.value),
                  }))
                }
              />
            </label>
            <label className='field'>
              <span>{t('warehouse.modals.quantityRequired')}</span>
              <input
                type='number'
                min='1'
                value={receiptForm.quantity}
                onChange={(event) =>
                  setReceiptForm((current) => ({
                    ...current,
                    quantity: event.target.value,
                  }))
                }
              />
            </label>
            <label className='field field-wide'>
              <span>{t('warehouse.modals.note')}</span>
              <textarea
                rows={3}
                value={receiptForm.note}
                onChange={(event) =>
                  setReceiptForm((current) => ({
                    ...current,
                    note: event.target.value,
                  }))
                }
              />
            </label>
          </div>
        </ModalShell>
      ) : null}

      <SupplierOrderModal
        isOpen={isSupplierOrderModalOpen}
        printForms={printForms}
        suppliers={suppliers}
        editingOrder={editingSupplierOrder}
        forceReadOnly={!canManageSupplierOrders}
        onClose={() => {
          setIsSupplierOrderModalOpen(false);
          setEditingSupplierOrder(null);
          setEditingSupplierOrderSource(null);
          setEditingSupplierOrderItemIndex(null);
        }}
        onCreateSupplier={onCreateSupplier}
        onSuccess={onSuccess}
        onError={onError}
        onTakeOnCharge={async ({
          autoGenerateSerialNumbers,
          serialNumbers,
          autoGenerateArticles,
          articleBase,
          groupArticles,
          groupAutoGenerateArticles,
          warehouseId,
          locationId,
        }) => {
          if (!canManageSupplierOrders) return;
          if (!editingSupplierOrder) return;
          const orderId =
            editingSupplierOrderSource?.id ?? editingSupplierOrder.id;
          const result =
            await takeOnChargeSupplierOrderMutation.mutateAsync({
              supplierOrderId: orderId,
              payload: {
                autoGenerateSerialNumbers,
                serialNumbers,
                autoGenerateArticles,
                articleBase: articleBase.trim().toUpperCase(),
                groupArticles,
                groupAutoGenerateArticles,
                itemIndex:
                  editingSupplierOrderItemIndex === null
                    ? undefined
                    : editingSupplierOrderItemIndex,
                warehouseId,
                locationId,
              },
            });
          onSuccess(i18n.t('orders.messages.success.takenOnCharge'));
          window.dispatchEvent(
            new Event('project-goods:finance-updated'),
          );
          window.dispatchEvent(
            new Event('project-goods:products-updated'),
          );
          await refreshSupplierOrders();
          return result;
        }}
        onCancelOrder={async () => {
          if (!canManageSupplierOrders) return;
          if (!editingSupplierOrder) return;
          const orderId =
            editingSupplierOrderSource?.id ?? editingSupplierOrder.id;
          await cancelSupplierOrderMutation.mutateAsync(orderId);
          onSuccess(i18n.t('orders.messages.success.orderCancelled'));
          await refreshSupplierOrders();
        }}
        onCancelItem={async (reason) => {
          if (!canManageSupplierOrders) return;
          if (!editingSupplierOrder) return;
          const itemIndex =
            editingSupplierOrderItemIndex ??
            (editingSupplierOrder.items.length === 1
              ? (editingSupplierOrder.items[0]?.itemIndex ?? 0)
              : null);
          if (itemIndex === null) return;
          const orderId =
            editingSupplierOrderSource?.id ?? editingSupplierOrder.id;
          await cancelSupplierOrderItemMutation.mutateAsync({
            supplierOrderId: orderId,
            payload: {
              itemIndex,
              reason,
            },
          });
          onSuccess(
            i18n.t('orders.supplier.messages.success.itemCancelled'),
          );
          await refreshSupplierOrders();
        }}
        isItemScopedView={
          editingSupplierOrderItemIndex !== null &&
          (editingSupplierOrderSource?.items.length ??
            editingSupplierOrder?.items.length ??
            0) > 1
        }
        onSubmit={async (
          payload: SupplierOrderModalSubmitPayload,
        ) => {
          if (!canManageSupplierOrders) {
            onError(
              i18n.t(
                'orders.supplierOrders.messages.errors.noManagePermission',
              ),
            );
            return;
          }
          try {
            if (editingSupplierOrder) {
              const sourceOrder =
                editingSupplierOrderSource ?? editingSupplierOrder;
              await Promise.all(
                payload.items.map((item) => {
                  const previousItem =
                    editingSupplierOrderItemIndex === null
                      ? sourceOrder.items.find(
                          (currentItem) =>
                            currentItem.itemIndex === item.itemIndex,
                        )
                      : sourceOrder.items.find(
                          (currentItem) =>
                            currentItem.itemIndex ===
                            editingSupplierOrderItemIndex,
                        );
                  if (!previousItem) return Promise.resolve();
                  return syncSupplierOrderRenameToCatalog(
                    previousItem.catalogProductId,
                    item.productName.trim(),
                  );
                }),
              );
            }
            const supplierOrderPayload: SupplierOrderFormValues = {
              supplierId: payload.supplierId,
              deliveryDate: payload.deliveryDate,
              supplyType: payload.supplyType,
              number: payload.number,
              note: payload.note,
              createdBy:
                currentEmployeeName || t('common.administrator'),
              status: editingSupplierOrder
                ? editingSupplierOrder.status
                : 'approved',
              paymentStatus: editingSupplierOrder?.paymentStatus,
              items: payload.items,
            };
            if (editingSupplierOrder) {
              const orderSource =
                editingSupplierOrderSource ?? editingSupplierOrder;
              const mergedItems =
                editingSupplierOrderItemIndex === null
                  ? payload.items
                  : mergeSupplierOrderItemUpdate({
                      sourceOrder: orderSource,
                      selectedItemIndex:
                        editingSupplierOrderItemIndex,
                      updatedItem: payload.items[0],
                    });
              await updateSupplierOrderMutation.mutateAsync({
                supplierOrderId: orderSource.id,
                payload: {
                  ...supplierOrderPayload,
                  number: orderSource.number,
                  orderBaseId: orderSource.orderBaseId,
                  items: mergedItems,
                },
              });
              onSuccess(
                i18n.t(
                  'warehouse.messages.success.receiptOrderUpdated',
                ),
              );
            } else {
              await createSupplierOrderMutation.mutateAsync({
                ...supplierOrderPayload,
                orderBaseId: `SO-${Date.now()}`,
              });
              onSuccess(
                i18n.t(
                  'warehouse.messages.success.receiptOrderCreated',
                ),
              );
            }
            setIsSupplierOrderModalOpen(false);
            setEditingSupplierOrder(null);
            setEditingSupplierOrderSource(null);
            setEditingSupplierOrderItemIndex(null);
            await refreshSupplierOrders();
          } catch (error) {
            onError(
              error instanceof Error
                ? error.message
                : i18n.t(
                    'warehouse.messages.errors.failedCreateReceiptOrder',
                  ),
            );
          }
        }}
        warehouseOptions={takeOnChargeWarehouseOptions}
      />

      {selectedSupplierForEdit ? (
        <Modal
          isOpen
          title={t('warehouse.modals.supplierTitle')}
          onClose={() => setSelectedSupplierForEdit(null)}
          closeLabel={t('common.close')}
          closeOnBackdrop={!isSupplierSaving}
          closeOnEscape={!isSupplierSaving}
          footer={
            <footer className='catalog-edit-footer'>
              <Button
                variant='primary'
                disabled={
                  isSupplierSaving ||
                  supplierEditForm.name.trim().length < 2 ||
                  supplierEditForm.phone.trim().length < 3
                }
                onClick={async () => {
                  if (!selectedSupplierForEdit) return;
                  setIsSupplierSaving(true);
                  const ok = await onUpdateSupplier(
                    selectedSupplierForEdit.id,
                    {
                      name: supplierEditForm.name.trim(),
                      phone: supplierEditForm.phone.trim(),
                      note: supplierEditForm.note.trim(),
                      supplierOrder:
                        selectedSupplierForEdit.supplierOrder,
                      isActive: supplierEditForm.isActive,
                    },
                  );
                  setIsSupplierSaving(false);
                  if (!ok) return;
                  onSuccess(
                    i18n.t(
                      'orders.supplierOrders.messages.success.supplierUpdated',
                    ),
                  );
                  await refreshSupplierOrders();
                  setSelectedSupplierForEdit(null);
                }}
              >
                {isSupplierSaving
                  ? t('warehouse.modals.saving')
                  : t('common.save')}
              </Button>
            </footer>
          }
        >
          <label className='field'>
            <span>{t('common.name')}</span>
            <input
              value={supplierEditForm.name}
              onChange={(event) =>
                setSupplierEditForm((current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
            />
          </label>
          <label className='field'>
            <span>{t('warehouse.modals.phone')}</span>
            <input
              value={supplierEditForm.phone}
              onChange={(event) =>
                setSupplierEditForm((current) => ({
                  ...current,
                  phone: event.target.value,
                }))
              }
            />
          </label>
          <label className='field field-wide'>
            <span>{t('warehouse.modals.note')}</span>
            <textarea
              rows={3}
              value={supplierEditForm.note}
              onChange={(event) =>
                setSupplierEditForm((current) => ({
                  ...current,
                  note: event.target.value,
                }))
              }
            />
          </label>
        </Modal>
      ) : null}

      {selectedCatalogProductForEdit ? (
        <Modal
          isOpen
          title={t('warehouse.modals.productTitle')}
          onClose={() => setSelectedCatalogProductForEdit(null)}
          closeLabel={t('common.close')}
          closeOnBackdrop={!isProductSavingInline}
          closeOnEscape={!isProductSavingInline}
          footer={
            <footer className='catalog-edit-footer'>
              <Button
                variant='primary'
                disabled={
                  isProductSavingInline ||
                  productEditForm.name.trim().length < 2
                }
                onClick={async () => {
                  if (!selectedCatalogProductForEdit) return;
                  const catalogProductId =
                    selectedCatalogProductForEdit.id;
                  const nextName = productEditForm.name.trim();
                  setIsProductSavingInline(true);
                  const ok = await onUpdateCatalogProduct(
                    selectedCatalogProductForEdit.id,
                    {
                      name: nextName,
                      note: productEditForm.note.trim(),
                      isActive: productEditForm.isActive,
                    },
                  );
                  setIsProductSavingInline(false);
                  if (!ok) return;
                  await syncCatalogRenameToSupplierOrders(
                    catalogProductId,
                    nextName,
                  );
                  onSuccess(
                    i18n.t(
                      'orders.supplierOrders.messages.success.productUpdated',
                    ),
                  );
                  setSelectedCatalogProductForEdit(null);
                }}
              >
                {isProductSavingInline
                  ? t('warehouse.modals.saving')
                  : t('common.save')}
              </Button>
            </footer>
          }
        >
          <label className='field'>
            <span>{t('warehouse.modals.productName')}</span>
            <input
              value={productEditForm.name}
              onChange={(event) =>
                setProductEditForm((current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
            />
          </label>
          <label className='field field-wide'>
            <span>{t('warehouse.modals.note')}</span>
            <textarea
              rows={3}
              value={productEditForm.note}
              onChange={(event) =>
                setProductEditForm((current) => ({
                  ...current,
                  note: event.target.value,
                }))
              }
            />
          </label>
        </Modal>
      ) : null}
    </section>
  );
};
